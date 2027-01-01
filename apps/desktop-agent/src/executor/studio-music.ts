import fs from 'fs';
import http from 'http';
import https from 'https';
import os from 'os';
import path from 'path';

export interface MusicCatalogItem {
  id: string;
  title: string;
  mood: string;
  category: string;
  filename: string;
  url: string;
  sizeBytes: number;
}

const MUSIC_CACHE_DIR = path.join(os.homedir(), '.quazlink', 'music');
const MUSIC_BASE_URL = (process.env.PUBLIC_APP_URL || 'https://app.quazlink.site').replace(/\/+$/, '');
const MUSIC_CATALOG_URL = `${MUSIC_BASE_URL}/downloads/music/catalog.json`;

function fetchBuffer(url: string, redirects = 0): Promise<Buffer> {
  if (redirects > 4) return Promise.reject(new Error('Too many redirects'));
  return new Promise((resolve, reject) => {
    const parsed = new URL(url);
    const client = parsed.protocol === 'https:' ? https : http;
    const req = client.get(
      {
        hostname: parsed.hostname,
        port: parsed.port || (parsed.protocol === 'https:' ? 443 : 80),
        path: `${parsed.pathname}${parsed.search}`,
        headers: { 'User-Agent': 'Mozilla/5.0 QuazLinkRunner/1.0' },
        timeout: 15_000,
      },
      (res) => {
        if (res.statusCode && res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          res.resume();
          return resolve(fetchBuffer(new URL(res.headers.location, parsed).toString(), redirects + 1));
        }
        if ((res.statusCode || 500) >= 400) {
          res.resume();
          return reject(new Error(`HTTP ${res.statusCode}`));
        }
        const chunks: Buffer[] = [];
        res.on('data', (c: Buffer) => chunks.push(c));
        res.on('end', () => resolve(Buffer.concat(chunks)));
      }
    );
    req.on('error', reject);
    req.on('timeout', () => {
      req.destroy();
      reject(new Error('Request timed out'));
    });
  });
}

let cachedCatalog: { fetchedAt: number; items: MusicCatalogItem[] } | null = null;

export async function getStudioMusicCatalog(): Promise<MusicCatalogItem[]> {
  if (cachedCatalog && Date.now() - cachedCatalog.fetchedAt < 10 * 60 * 1000) {
    return cachedCatalog.items;
  }
  const buf = await fetchBuffer(MUSIC_CATALOG_URL);
  const items = JSON.parse(buf.toString('utf8')) as MusicCatalogItem[];
  if (Array.isArray(items) && items.length > 0) {
    cachedCatalog = { fetchedAt: Date.now(), items };
    return items;
  }
  return [];
}

/**
 * Resolves a real, studio-recorded royalty-free MP3 track from the 20-track QuazLink library.
 * Downloads once into ~/.quazlink/music/ and reuses offline forever.
 */
export async function resolveStudioMusicTrack(opts: {
  mood?: string;
  trackId?: string;
  trackUrl?: string;
}): Promise<{ filePath: string; title: string; id: string } | null> {
  try {
    fs.mkdirSync(MUSIC_CACHE_DIR, { recursive: true });

    // 1. Direct explicit track URL if passed
    if (opts.trackUrl && /^https?:\/\//i.test(opts.trackUrl)) {
      const safeName = path.basename(new URL(opts.trackUrl).pathname).replace(/[^a-z0-9._-]/gi, '') || 'custom.mp3';
      const localPath = path.join(MUSIC_CACHE_DIR, safeName);
      if (!fs.existsSync(localPath) || fs.statSync(localPath).size < 10_000) {
        const buf = await fetchBuffer(opts.trackUrl);
        fs.writeFileSync(localPath, buf);
      }
      return { filePath: localPath, title: opts.trackId || safeName, id: opts.trackId || safeName };
    }

    // 2. Pick from the 20-track studio catalog matching requested mood or trackId
    const catalog = await getStudioMusicCatalog();
    if (!catalog.length) return null;

    let chosen: MusicCatalogItem | undefined;
    if (opts.trackId) {
      chosen = catalog.find((t) => t.id === opts.trackId);
    }
    if (!chosen) {
      const reqMood = String(opts.mood || '').toLowerCase();
      const moodMap: Record<string, string> = {
        warm: 'warm',
        piano: 'piano',
        lofi: 'lofi',
        luxury: 'luxury',
        oriental: 'luxury',
        tech: 'luxury',
        upbeat: 'lofi',
      };
      const targetMood = moodMap[reqMood];
      const pool = targetMood ? catalog.filter((t) => t.mood === targetMood) : catalog;
      const finalPool = pool.length > 0 ? pool : catalog;
      chosen = finalPool[Math.floor(Math.random() * finalPool.length)];
    }

    const localPath = path.join(MUSIC_CACHE_DIR, chosen.filename);
    if (!fs.existsSync(localPath) || fs.statSync(localPath).size < 10_000) {
      const buf = await fetchBuffer(chosen.url);
      fs.writeFileSync(localPath, buf);
    }
    return { filePath: localPath, title: chosen.title, id: chosen.id };
  } catch {
    return null;
  }
}
