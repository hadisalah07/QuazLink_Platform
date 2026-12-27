import https from 'https';
import http from 'http';

export interface GeoLocation {
  country: string;
  city: string;
  countryCode: string;
  flag: string;
  ip: string;
}

export interface IpIntel {
  ip: string;
  country: string;
  city: string;
  countryCode: string;
  flag: string;
  isp: string | null;
  org: string | null;
  isProxy: boolean;
  isHosting: boolean;
  isTor: boolean;
  isTorOrProxy: boolean;
  networkLabel: string | null;
}

// Convert 2-letter ISO country code (e.g. 'EG', 'SA') into emoji flag (e.g. 🇪🇬, 🇸🇦)
export function getCountryFlag(code?: string | null): string {
  if (!code || code.length !== 2) return '🌐';
  const upper = code.toUpperCase();
  if (upper === 'LO') return '💻';
  try {
    const codePoints = [...upper].map((c) => 127397 + c.charCodeAt(0));
    return String.fromCodePoint(...codePoints);
  } catch {
    return '🌐';
  }
}

// Country code to friendly name fallback map
const COMMON_COUNTRY_NAMES: Record<string, string> = {
  EG: 'Egypt',
  SA: 'Saudi Arabia',
  AE: 'United Arab Emirates',
  KW: 'Kuwait',
  QA: 'Qatar',
  OM: 'Oman',
  BH: 'Bahrain',
  JO: 'Jordan',
  IQ: 'Iraq',
  US: 'United States',
  GB: 'United Kingdom',
  DE: 'Germany',
  FR: 'France',
  TR: 'Turkey',
  CA: 'Canada',
  AU: 'Australia',
};

// In-memory caches to prevent repeated external network lookups
const geoCache = new Map<string, GeoLocation>();
const intelCache = new Map<string, { data: IpIntel; expiresAt: number }>();
const INTEL_CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours

// Well-known Tor exit ranges / ASNs & proxy keywords
const KNOWN_TOR_PREFIXES = [
  '185.220.100.',
  '185.220.101.',
  '185.220.102.',
  '185.220.103.',
  '192.42.116.',
  '199.249.230.',
  '171.25.193.',
  '109.70.100.',
  '23.129.64.',
  '192.160.102.',
];

const TOR_KEYWORDS = ['tor exit', 'tor-exit', 'zwiebelfreunde', 'artikel 10', 'applied privacy', 'emerald onion', 'quintex', 'foren'];
const VPN_KEYWORDS = ['vpn', 'nordvpn', 'expressvpn', 'mullvad', 'proton', 'surfshark', 'cyberghost', 'windscribe', 'private internet access', 'cloudflare warp'];

export function isKnownTorOrVpn(ip: string, countryCode?: string | null, isp?: string | null, org?: string | null, proxyFlag?: boolean): { isTor: boolean; isTorOrProxy: boolean } {
  const clean = (ip || '').trim();
  const cc = (countryCode || '').toUpperCase();
  const haystack = `${isp || ''} ${org || ''}`.toLowerCase();

  const isTor =
    cc === 'T1' ||
    KNOWN_TOR_PREFIXES.some((p) => clean.startsWith(p)) ||
    TOR_KEYWORDS.some((kw) => haystack.includes(kw));

  const isVpnKeyword = VPN_KEYWORDS.some((kw) => haystack.includes(kw));
  const isTorOrProxy = isTor || Boolean(proxyFlag) || isVpnKeyword;

  return { isTor, isTorOrProxy };
}

function formatFriendlyIsp(isp?: string | null, org?: string | null): string | null {
  const raw = (isp || org || '').trim();
  if (!raw) return null;
  const lower = raw.toLowerCase();
  if (lower.includes('te data') || lower.includes('telecom egypt')) return 'WE (Telecom Egypt)';
  if (lower.includes('vodafone egypt')) return 'Vodafone Egypt';
  if (lower.includes('orange egypt') || lower.includes('linkdotnet') || lower.includes('mobinil')) return 'Orange Egypt';
  if (lower.includes('etisalat misr') || lower.includes('etisalat egypt')) return 'e& / Etisalat Egypt';
  return raw;
}

function isPrivateIp(ip: string): boolean {
  if (!ip) return true;
  const clean = ip.replace(/^.*:/, '').trim(); // Remove IPv6 prefix if present
  if (
    clean === '127.0.0.1' ||
    clean === 'localhost' ||
    clean === '::1' ||
    clean === '' ||
    clean.startsWith('10.') ||
    clean.startsWith('192.168.') ||
    clean.startsWith('172.16.') ||
    clean.startsWith('172.17.') ||
    clean.startsWith('172.18.') ||
    clean.startsWith('172.19.') ||
    clean.startsWith('172.20.') ||
    clean.startsWith('172.21.') ||
    clean.startsWith('172.22.') ||
    clean.startsWith('172.23.') ||
    clean.startsWith('172.24.') ||
    clean.startsWith('172.25.') ||
    clean.startsWith('172.26.') ||
    clean.startsWith('172.27.') ||
    clean.startsWith('172.28.') ||
    clean.startsWith('172.29.') ||
    clean.startsWith('172.30.') ||
    clean.startsWith('172.31.')
  ) {
    return true;
  }
  return false;
}

export function extractClientIp(req: any): string {
  const cfIp = req.headers?.['cf-connecting-ip'];
  if (typeof cfIp === 'string' && cfIp.trim()) {
    return cfIp.trim();
  }
  const forwarded = req.headers?.['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded) {
    return forwarded.split(',')[0].trim();
  }
  if (Array.isArray(forwarded) && forwarded.length > 0) {
    return forwarded[0].trim();
  }
  return (
    req.headers?.['x-real-ip'] ||
    req.socket?.remoteAddress ||
    req.connection?.remoteAddress ||
    '127.0.0.1'
  );
}

/**
 * Resolves geolocation details for an IP address.
 * Leverages Cloudflare edge headers if present, local private IP detection,
 * and an external fast GeoIP lookup with in-memory caching.
 */
export async function resolveGeoLocation(
  ip: string,
  reqHeaders?: Record<string, string | string[] | undefined>
): Promise<GeoLocation> {
  const cleanIp = ip ? ip.trim() : '127.0.0.1';

  // 1. Check if Cloudflare or CDN already provided geo headers
  if (reqHeaders) {
    const cfCountry = reqHeaders['cf-ipcountry'];
    const cfCity = reqHeaders['cf-ipcity'];
    if (typeof cfCountry === 'string' && cfCountry && cfCountry !== 'XX') {
      const code = cfCountry.toUpperCase();
      const country = COMMON_COUNTRY_NAMES[code] || code;
      const city = typeof cfCity === 'string' ? decodeURIComponent(cfCity) : 'City Node';
      const loc: GeoLocation = {
        country,
        city,
        countryCode: code,
        flag: getCountryFlag(code),
        ip: cleanIp,
      };
      geoCache.set(cleanIp, loc);
      return loc;
    }
  }

  // 2. Check in-memory cache
  if (geoCache.has(cleanIp)) {
    return geoCache.get(cleanIp)!;
  }

  // 3. Handle Localhost & Private Subnets
  if (isPrivateIp(cleanIp)) {
    const localLoc: GeoLocation = {
      country: 'Local Network',
      city: 'Local Workstation',
      countryCode: 'LO',
      flag: '💻',
      ip: cleanIp,
    };
    geoCache.set(cleanIp, localLoc);
    return localLoc;
  }

  // 4. Resolve via fast IP-API (free, high-throughput, no key needed)
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      const fallback: GeoLocation = {
        country: 'Global Network',
        city: 'Cloud Node',
        countryCode: 'UN',
        flag: '🌍',
        ip: cleanIp,
      };
      resolve(fallback);
    }, 2500);

    const url = `http://ip-api.com/json/${cleanIp}?fields=status,country,countryCode,city`;
    http
      .get(url, (res) => {
        let data = '';
        res.on('data', (chunk) => (data += chunk));
        res.on('end', () => {
          clearTimeout(timer);
          try {
            const parsed = JSON.parse(data);
            if (parsed.status === 'success' && parsed.countryCode) {
              const loc: GeoLocation = {
                country: parsed.country || 'Global Node',
                city: parsed.city || 'Regional Center',
                countryCode: parsed.countryCode.toUpperCase(),
                flag: getCountryFlag(parsed.countryCode),
                ip: cleanIp,
              };
              geoCache.set(cleanIp, loc);
              return resolve(loc);
            }
          } catch {}

          const fallback: GeoLocation = {
            country: 'Global Network',
            city: 'Cloud Node',
            countryCode: 'UN',
            flag: '🌍',
            ip: cleanIp,
          };
          resolve(fallback);
        });
      })
      .on('error', () => {
        clearTimeout(timer);
        const fallback: GeoLocation = {
          country: 'Global Network',
          city: 'Cloud Node',
          countryCode: 'UN',
          flag: '🌍',
          ip: cleanIp,
        };
        resolve(fallback);
      });
  });
}

/**
 * Resolves full network intelligence (Country, City, ISP/Carrier, Tor/VPN/Proxy flags)
 * for an IP address. Cached in memory for 6 hours and bounded by a 2.5s timeout.
 */
export async function resolveIpIntel(
  ip?: string | null,
  fallbackGeo?: { country?: string | null; city?: string | null; countryCode?: string | null }
): Promise<IpIntel | null> {
  const cleanIp = (ip || '').replace(/^::ffff:/i, '').trim();
  if (!cleanIp) return null;

  const cached = intelCache.get(cleanIp);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }

  if (isPrivateIp(cleanIp)) {
    const localIntel: IpIntel = {
      ip: cleanIp,
      country: 'Local Network',
      city: 'Local Workstation',
      countryCode: 'LO',
      flag: '💻',
      isp: 'Local LAN',
      org: null,
      isProxy: false,
      isHosting: false,
      isTor: false,
      isTorOrProxy: false,
      networkLabel: 'Local LAN',
    };
    intelCache.set(cleanIp, { data: localIntel, expiresAt: Date.now() + INTEL_CACHE_TTL_MS });
    return localIntel;
  }

  const buildFallback = (): IpIntel => {
    const cc = (fallbackGeo?.countryCode || 'UN').toUpperCase();
    const { isTor, isTorOrProxy } = isKnownTorOrVpn(cleanIp, cc, null, null, false);
    return {
      ip: cleanIp,
      country: fallbackGeo?.country || COMMON_COUNTRY_NAMES[cc] || (isTor ? 'Tor Network' : 'Unknown'),
      city: fallbackGeo?.city || '',
      countryCode: cc,
      flag: isTor ? '🧅' : getCountryFlag(cc),
      isp: isTor ? 'Tor Exit Node' : null,
      org: null,
      isProxy: isTor,
      isHosting: false,
      isTor,
      isTorOrProxy,
      networkLabel: isTor ? 'Tor Exit Node' : null,
    };
  };

  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      resolve(buildFallback());
    }, 2500);

    const url = `http://ip-api.com/json/${encodeURIComponent(cleanIp)}?fields=status,country,countryCode,city,isp,org,proxy,hosting`;
    http
      .get(url, (res) => {
        let data = '';
        res.on('data', (chunk) => (data += chunk));
        res.on('end', () => {
          clearTimeout(timer);
          try {
            const parsed = JSON.parse(data);
            if (parsed.status === 'success' && parsed.countryCode) {
              const cc = String(parsed.countryCode).toUpperCase();
              const ispRaw = typeof parsed.isp === 'string' ? parsed.isp.trim() : null;
              const orgRaw = typeof parsed.org === 'string' ? parsed.org.trim() : null;
              const isProxy = Boolean(parsed.proxy);
              const isHosting = Boolean(parsed.hosting);
              const { isTor, isTorOrProxy } = isKnownTorOrVpn(
                cleanIp,
                fallbackGeo?.countryCode || cc,
                ispRaw,
                orgRaw,
                isProxy
              );
              const friendlyIsp = formatFriendlyIsp(ispRaw, orgRaw);
              const intel: IpIntel = {
                ip: cleanIp,
                country: parsed.country || fallbackGeo?.country || COMMON_COUNTRY_NAMES[cc] || cc,
                city: parsed.city || fallbackGeo?.city || '',
                countryCode: cc,
                flag: getCountryFlag(cc),
                isp: friendlyIsp,
                org: orgRaw,
                isProxy,
                isHosting,
                isTor,
                isTorOrProxy: isTorOrProxy || isHosting,
                networkLabel: friendlyIsp || orgRaw || null,
              };
              intelCache.set(cleanIp, { data: intel, expiresAt: Date.now() + INTEL_CACHE_TTL_MS });
              return resolve(intel);
            }
          } catch {}

          resolve(buildFallback());
        });
      })
      .on('error', () => {
        clearTimeout(timer);
        resolve(buildFallback());
      });
  });
}
