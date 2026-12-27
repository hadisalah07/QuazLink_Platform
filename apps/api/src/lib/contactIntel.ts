import prisma from '../prisma';
import { getCountryFlag, resolveIpIntel, type IpIntel } from './geoip';

export interface MatchedPosTerminalIntel {
  id: string;
  hardwareId: string;
  mentionedHardwareId: string | null;
  hwidChanged: boolean;
  businessName: string | null;
  hostname: string | null;
  username: string | null;
  appVersion: string | null;
  licenseType: string | null;
  launchCount: number;
  ipAddress: string | null;
  country: string | null;
  city: string | null;
  countryCode: string | null;
  flag: string;
  isp: string | null;
  firstSeenAt: string;
  lastSeenAt: string;
  matchReason: 'hwid_exact' | 'hwid_trial_key' | 'same_ip';
}

export interface MatchedRunnerDeviceIntel {
  id: string;
  name: string;
  status: string;
  platform: string;
  appVersion: string | null;
  ipAddress: string | null;
  country: string | null;
  city: string | null;
  countryCode: string | null;
  flag: string;
  isp: string | null;
  lastHeartbeat: string | null;
}

export interface ContactAdminIntel {
  webNetwork: IpIntel | null;
  mentionedHwids: string[];
  matchedPosTerminals: MatchedPosTerminalIntel[];
  matchedRunnerDevices: MatchedRunnerDeviceIntel[];
  accountInfo: {
    userId: string;
    accountEmail: string;
    emailMismatch: boolean;
    lastLoginIp: string | null;
    lastLoginNetwork: IpIntel | null;
    createdAt: string;
    totalTickets: number;
  } | null;
  /** Best real (non-Tor/non-proxy) IP discovered across POS terminals, Runner devices, or Web/Login */
  realIpSummary: {
    ip: string;
    country: string;
    city: string;
    flag: string;
    isp: string | null;
    source: 'pos_app' | 'desktop_runner' | 'account_login' | 'web_direct';
    deviceLabel: string | null;
  } | null;
}

const HWID_REGEX = /QL-HW-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}/gi;

export function extractMentionedHwids(subject?: string | null, message?: string | null): string[] {
  const combined = `${subject || ''} ${message || ''}`;
  const matches = combined.match(HWID_REGEX) || [];
  const seen = new Set<string>();
  for (const m of matches) {
    seen.add(m.toUpperCase());
  }
  return Array.from(seen);
}

/**
 * Extracts embedded hardwareId ("hw") from a QLPOS-* base64 license key payload if present.
 */
function extractHwFromLicenseKey(licenseKey?: string | null): string | null {
  if (!licenseKey || !licenseKey.includes('-')) return null;
  try {
    const parts = licenseKey.split('-');
    // Format: QLPOS-TRIAL-<base64>-<sig> or QLPOS-LIFE-<base64>-<sig>
    if (parts.length < 4) return null;
    const payloadB64 = parts.slice(2, parts.length - 1).join('-');
    const jsonStr = Buffer.from(payloadB64, 'base64').toString('utf8');
    const parsed = JSON.parse(jsonStr);
    if (typeof parsed?.hw === 'string' && parsed.hw.trim()) {
      return parsed.hw.trim().toUpperCase();
    }
  } catch {}
  return null;
}

export interface ContactRecordForIntel {
  id: string;
  userId?: string | null;
  email: string;
  subject: string;
  message: string;
  ipAddress?: string | null;
  country?: string | null;
  city?: string | null;
  countryCode?: string | null;
}

/**
 * Computes Admin-Only identity, network, and real-device intelligence for a batch of contact tickets.
 * NEVER expose this data on customer/public endpoints!
 */
export async function buildContactAdminIntelBatch(
  contacts: ContactRecordForIntel[]
): Promise<Map<string, ContactAdminIntel>> {
  const result = new Map<string, ContactAdminIntel>();
  if (!contacts.length) return result;

  // 1. Collect all userIds, emails, HWIDs, and IPs across the batch
  const userIds = Array.from(new Set(contacts.map((c) => c.userId).filter((id): id is string => Boolean(id))));
  const allMentionedHwidsMap = new Map<string, string[]>();
  const allMentionedHwids = new Set<string>();

  for (const c of contacts) {
    const hwids = extractMentionedHwids(c.subject, c.message);
    allMentionedHwidsMap.set(c.id, hwids);
    hwids.forEach((h) => allMentionedHwids.add(h));
  }

  // 2. Batch-fetch Users, Runner Devices, Ticket counts, and POS Terminals in parallel
  const [users, devices, ticketCounts, allPosTerminals] = await Promise.all([
    userIds.length
      ? prisma.user.findMany({
          where: { id: { in: userIds } },
          select: {
            id: true,
            email: true,
            lastLoginIp: true,
            country: true,
            city: true,
            countryCode: true,
            createdAt: true,
          },
        })
      : Promise.resolve([]),
    userIds.length
      ? prisma.device.findMany({
          where: { userId: { in: userIds } },
          select: {
            id: true,
            userId: true,
            name: true,
            status: true,
            platform: true,
            appVersion: true,
            ipAddress: true,
            country: true,
            city: true,
            countryCode: true,
            lastHeartbeat: true,
          },
          orderBy: { lastHeartbeat: 'desc' },
        })
      : Promise.resolve([]),
    userIds.length
      ? prisma.contactMessage.groupBy({
          by: ['userId'],
          where: { userId: { in: userIds } },
          _count: { id: true },
        })
      : Promise.resolve([]),
    // Fetch recent POS terminals (small table) so we can match exact HWID, embedded trial key HWID, OR IP
    prisma.posTerminal.findMany({
      orderBy: { lastSeenAt: 'desc' },
      take: 250,
      select: {
        id: true,
        hardwareId: true,
        businessName: true,
        hostname: true,
        username: true,
        appVersion: true,
        licenseType: true,
        licenseKey: true,
        launchCount: true,
        ipAddress: true,
        country: true,
        city: true,
        countryCode: true,
        firstSeenAt: true,
        lastSeenAt: true,
      },
    }),
  ]);

  const userById = new Map(users.map((u) => [u.id, u]));
  const devicesByUserId = new Map<string, typeof devices>();
  for (const d of devices) {
    const arr = devicesByUserId.get(d.userId) || [];
    arr.push(d);
    devicesByUserId.set(d.userId, arr);
  }
  const ticketCountByUserId = new Map(
    ticketCounts.filter((t) => t.userId).map((t) => [t.userId as string, t._count.id])
  );

  // Pre-index POS terminals by hardwareId, embedded licenseKey HWID, and ipAddress
  const posByHw = new Map<string, (typeof allPosTerminals)[number]>();
  const posByEmbeddedHw = new Map<string, (typeof allPosTerminals)[number]>();
  const posByIp = new Map<string, (typeof allPosTerminals)[number][]>();

  for (const term of allPosTerminals) {
    posByHw.set(term.hardwareId.toUpperCase(), term);
    const embeddedHw = extractHwFromLicenseKey(term.licenseKey);
    if (embeddedHw) {
      posByEmbeddedHw.set(embeddedHw, term);
    }
    if (term.ipAddress) {
      const cleanIp = term.ipAddress.trim();
      const arr = posByIp.get(cleanIp) || [];
      arr.push(term);
      posByIp.set(cleanIp, arr);
    }
  }

  // 3. Collect ALL unique IPs to resolve ISP / Tor / VPN intel once in parallel
  const ipFallbackMap = new Map<string, { country?: string | null; city?: string | null; countryCode?: string | null }>();
  const registerIp = (ip?: string | null, country?: string | null, city?: string | null, countryCode?: string | null) => {
    const clean = (ip || '').replace(/^::ffff:/i, '').trim();
    if (!clean) return;
    if (!ipFallbackMap.has(clean)) {
      ipFallbackMap.set(clean, { country, city, countryCode });
    }
  };

  for (const c of contacts) {
    registerIp(c.ipAddress, c.country, c.city, c.countryCode);
    const u = c.userId ? userById.get(c.userId) : undefined;
    if (u) registerIp(u.lastLoginIp, u.country, u.city, u.countryCode);
    const uDevices = c.userId ? devicesByUserId.get(c.userId) || [] : [];
    for (const d of uDevices) registerIp(d.ipAddress, d.country, d.city, d.countryCode);
  }

  // Match POS terminals per contact first so we only look up IPs of matched POS terminals
  const matchedPosMap = new Map<
    string,
    Array<{ term: (typeof allPosTerminals)[number]; mentionedHw: string | null; reason: 'hwid_exact' | 'hwid_trial_key' | 'same_ip' }>
  >();

  // Also link HWIDs mentioned in ANY other ticket by the same userId (so Ticket #1 benefits from Ticket #2's HWID!)
  const userHwidsMap = new Map<string, Set<string>>();
  if (userIds.length) {
    const siblingTickets = await prisma.contactMessage.findMany({
      where: { userId: { in: userIds } },
      select: { userId: true, subject: true, message: true },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    for (const st of siblingTickets) {
      if (!st.userId) continue;
      const hwids = extractMentionedHwids(st.subject, st.message);
      if (hwids.length) {
        const set = userHwidsMap.get(st.userId) || new Set<string>();
        hwids.forEach((h) => set.add(h));
        userHwidsMap.set(st.userId, set);
      }
    }
  }

  for (const c of contacts) {
    const seenTermIds = new Set<string>();
    const matches: Array<{ term: (typeof allPosTerminals)[number]; mentionedHw: string | null; reason: 'hwid_exact' | 'hwid_trial_key' | 'same_ip' }> = [];

    const directHwids = allMentionedHwidsMap.get(c.id) || [];
    const inheritedHwids = c.userId ? Array.from(userHwidsMap.get(c.userId) || []) : [];
    const candidateHwids = Array.from(new Set([...directHwids, ...inheritedHwids]));

    for (const hw of candidateHwids) {
      const exact = posByHw.get(hw);
      if (exact && !seenTermIds.has(exact.id)) {
        seenTermIds.add(exact.id);
        matches.push({ term: exact, mentionedHw: hw, reason: 'hwid_exact' });
        registerIp(exact.ipAddress, exact.country, exact.city, exact.countryCode);
        continue;
      }
      const embedded = posByEmbeddedHw.get(hw);
      if (embedded && !seenTermIds.has(embedded.id)) {
        seenTermIds.add(embedded.id);
        matches.push({ term: embedded, mentionedHw: hw, reason: 'hwid_trial_key' });
        registerIp(embedded.ipAddress, embedded.country, embedded.city, embedded.countryCode);
      }
    }

    // Fallback: match POS terminals by same non-empty web IP or user login IP
    const candidateIps = [c.ipAddress, c.userId ? userById.get(c.userId)?.lastLoginIp : null]
      .filter((x): x is string => Boolean(x && x.trim()));
    for (const cip of candidateIps) {
      const ipTerms = posByIp.get(cip.trim()) || [];
      for (const t of ipTerms) {
        if (!seenTermIds.has(t.id)) {
          seenTermIds.add(t.id);
          matches.push({ term: t, mentionedHw: null, reason: 'same_ip' });
          registerIp(t.ipAddress, t.country, t.city, t.countryCode);
        }
      }
    }

    matchedPosMap.set(c.id, matches);
  }

  // 4. Resolve all unique IPs in parallel (cached, capped at 2.5s timeout)
  const ipEntries = Array.from(ipFallbackMap.entries());
  const resolvedIntelList = await Promise.all(
    ipEntries.map(([ip, fb]) => resolveIpIntel(ip, fb).catch(() => null))
  );
  const ipIntelMap = new Map<string, IpIntel>();
  ipEntries.forEach(([ip], idx) => {
    const intel = resolvedIntelList[idx];
    if (intel) ipIntelMap.set(ip, intel);
  });

  const getIntel = (ip?: string | null): IpIntel | null => {
    const clean = (ip || '').replace(/^::ffff:/i, '').trim();
    return clean ? ipIntelMap.get(clean) || null : null;
  };

  // 5. Assemble final ContactAdminIntel per ticket
  for (const c of contacts) {
    const webNetwork = getIntel(c.ipAddress);
    const mentionedHwids = allMentionedHwidsMap.get(c.id) || [];
    const posMatches = matchedPosMap.get(c.id) || [];

    const matchedPosTerminals: MatchedPosTerminalIntel[] = posMatches.map(({ term, mentionedHw, reason }) => {
      const termIntel = getIntel(term.ipAddress);
      const hwidChanged = Boolean(mentionedHw && term.hardwareId.toUpperCase() !== mentionedHw.toUpperCase());
      return {
        id: term.id,
        hardwareId: term.hardwareId,
        mentionedHardwareId: mentionedHw,
        hwidChanged,
        businessName: term.businessName,
        hostname: term.hostname,
        username: term.username,
        appVersion: term.appVersion,
        licenseType: term.licenseType,
        launchCount: term.launchCount,
        ipAddress: term.ipAddress,
        country: termIntel?.country || term.country,
        city: termIntel?.city || term.city,
        countryCode: termIntel?.countryCode || term.countryCode,
        flag: termIntel?.flag || getCountryFlag(term.countryCode),
        isp: termIntel?.isp || termIntel?.networkLabel || null,
        firstSeenAt: term.firstSeenAt.toISOString(),
        lastSeenAt: term.lastSeenAt.toISOString(),
        matchReason: reason,
      };
    });

    const uDevices = c.userId ? devicesByUserId.get(c.userId) || [] : [];
    const matchedRunnerDevices: MatchedRunnerDeviceIntel[] = uDevices.map((d) => {
      const devIntel = getIntel(d.ipAddress);
      return {
        id: d.id,
        name: d.name,
        status: d.status,
        platform: d.platform,
        appVersion: d.appVersion,
        ipAddress: d.ipAddress,
        country: devIntel?.country || d.country,
        city: devIntel?.city || d.city,
        countryCode: devIntel?.countryCode || d.countryCode,
        flag: devIntel?.flag || getCountryFlag(d.countryCode),
        isp: devIntel?.isp || devIntel?.networkLabel || null,
        lastHeartbeat: d.lastHeartbeat ? d.lastHeartbeat.toISOString() : null,
      };
    });

    const u = c.userId ? userById.get(c.userId) : undefined;
    const lastLoginNetwork = u ? getIntel(u.lastLoginIp) : null;
    const accountInfo = u
      ? {
          userId: u.id,
          accountEmail: u.email,
          emailMismatch: u.email.toLowerCase() !== c.email.toLowerCase(),
          lastLoginIp: u.lastLoginIp,
          lastLoginNetwork,
          createdAt: u.createdAt.toISOString(),
          totalTickets: ticketCountByUserId.get(u.id) || 1,
        }
      : null;

    // Pick the single strongest "Real IP Summary" for the top highlight banner:
    // Priority: 1) POS App real IP, 2) Desktop Runner real IP, 3) Account Login non-Tor IP, 4) Web direct non-Tor IP
    let realIpSummary: ContactAdminIntel['realIpSummary'] = null;
    const bestPos = matchedPosTerminals.find((t) => Boolean(t.ipAddress));
    if (bestPos && bestPos.ipAddress) {
      realIpSummary = {
        ip: bestPos.ipAddress,
        country: bestPos.country || 'Unknown',
        city: bestPos.city || '',
        flag: bestPos.flag,
        isp: bestPos.isp,
        source: 'pos_app',
        deviceLabel: [bestPos.hostname, bestPos.appVersion ? `POS v${bestPos.appVersion}` : null].filter(Boolean).join(' • ') || 'QuazLink POS',
      };
    } else {
      const bestRunner = matchedRunnerDevices.find((d) => Boolean(d.ipAddress));
      if (bestRunner && bestRunner.ipAddress) {
        realIpSummary = {
          ip: bestRunner.ipAddress,
          country: bestRunner.country || 'Unknown',
          city: bestRunner.city || '',
          flag: bestRunner.flag,
          isp: bestRunner.isp,
          source: 'desktop_runner',
          deviceLabel: [bestRunner.name, bestRunner.appVersion ? `Runner v${bestRunner.appVersion}` : null].filter(Boolean).join(' • '),
        };
      } else if (lastLoginNetwork && !lastLoginNetwork.isTorOrProxy && lastLoginNetwork.ip) {
        realIpSummary = {
          ip: lastLoginNetwork.ip,
          country: lastLoginNetwork.country,
          city: lastLoginNetwork.city,
          flag: lastLoginNetwork.flag,
          isp: lastLoginNetwork.isp || lastLoginNetwork.networkLabel,
          source: 'account_login',
          deviceLabel: null,
        };
      } else if (webNetwork && !webNetwork.isTorOrProxy && webNetwork.ip) {
        realIpSummary = {
          ip: webNetwork.ip,
          country: webNetwork.country,
          city: webNetwork.city,
          flag: webNetwork.flag,
          isp: webNetwork.isp || webNetwork.networkLabel,
          source: 'web_direct',
          deviceLabel: null,
        };
      }
    }

    result.set(c.id, {
      webNetwork,
      mentionedHwids,
      matchedPosTerminals,
      matchedRunnerDevices,
      accountInfo,
      realIpSummary,
    });
  }

  return result;
}

export async function buildContactAdminIntel(
  contact: ContactRecordForIntel
): Promise<ContactAdminIntel | null> {
  const map = await buildContactAdminIntelBatch([contact]);
  return map.get(contact.id) || null;
}
