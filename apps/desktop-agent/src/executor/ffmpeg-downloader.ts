import fs from 'fs';
import http from 'http';
import https from 'https';
import os from 'os';
import path from 'path';
import { spawnSync } from 'child_process';

const FFMPEG_BIN_DIR = path.join(os.homedir(), '.quazlink', 'bin');
const FFMPEG_EXE_NAME = process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg';
const MANAGED_FFMPEG_PATH = path.join(FFMPEG_BIN_DIR, FFMPEG_EXE_NAME);

// Official Gyan.dev Windows static essentials zip (compact, zero DLL dependencies)
const DEFAULT_WIN_FFMPEG_URL =
  process.env.FFMPEG_DOWNLOAD_URL ||
  'https://www.gyan.dev/ffmpeg/builds/ffmpeg-release-essentials.zip';

export function findLocalFfmpegExecutable(): string | null {
  const candidates: string[] = [];
  if (process.env.FFMPEG_PATH) candidates.push(process.env.FFMPEG_PATH);
  candidates.push(MANAGED_FFMPEG_PATH);

  for (const p of candidates) {
    if (p && fs.existsSync(p)) return p;
  }

  // Check PATH
  try {
    const check = spawnSync(process.platform === 'win32' ? 'where' : 'which', ['ffmpeg'], {
      encoding: 'utf8',
      timeout: 3000,
      windowsHide: true,
    });
    if (check.status === 0 && check.stdout) {
      const firstLine = check.stdout.split(/\r?\n/).find((l) => l.trim() && fs.existsSync(l.trim()));
      if (firstLine) return firstLine.trim();
    }
  } catch {}

  // Common WinGet package directory on Windows
  if (process.platform === 'win32' && process.env.LOCALAPPDATA) {
    const wingetRoot = path.join(process.env.LOCALAPPDATA, 'Microsoft', 'WinGet', 'Packages');
    if (fs.existsSync(wingetRoot)) {
      try {
        for (const pkg of fs.readdirSync(wingetRoot)) {
          if (!pkg.toLowerCase().includes('ffmpeg')) continue;
          const pkgDir = path.join(wingetRoot, pkg);
          for (const sub of fs.readdirSync(pkgDir)) {
            const bin = path.join(pkgDir, sub, 'bin', 'ffmpeg.exe');
            if (fs.existsSync(bin)) return bin;
          }
        }
      } catch {}
    }
  }

  return null;
}

function downloadFileWithRedirects(
  url: string,
  destPath: string,
  onProgress?: (pct: number) => void,
  redirects = 0
): Promise<void> {
  if (redirects > 6) {
    return Promise.reject(new Error('Too many redirects while downloading FFmpeg.'));
  }

  return new Promise((resolve, reject) => {
    const parsed = new URL(url);
    const client = parsed.protocol === 'https:' ? https : http;
    const req = client.get(
      {
        hostname: parsed.hostname,
        port: parsed.port || (parsed.protocol === 'https:' ? 443 : 80),
        path: `${parsed.pathname}${parsed.search}`,
        headers: { 'User-Agent': 'Mozilla/5.0 QuazLinkRunner/1.0' },
        timeout: 180_000,
      },
      (res) => {
        if (res.statusCode && res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          res.resume();
          const next = new URL(res.headers.location, parsed).toString();
          return downloadFileWithRedirects(next, destPath, onProgress, redirects + 1).then(resolve, reject);
        }
        if ((res.statusCode || 500) >= 400) {
          res.resume();
          return reject(new Error(`FFmpeg download failed with HTTP ${res.statusCode}`));
        }

        const total = Number(res.headers['content-length'] || 0);
        let received = 0;
        let lastPct = -1;
        const ws = fs.createWriteStream(destPath);

        res.on('data', (chunk: Buffer) => {
          received += chunk.length;
          if (total > 0 && onProgress) {
            const pct = Math.min(99, Math.round((received / total) * 100));
            if (pct >= lastPct + 10) {
              lastPct = pct;
              onProgress(pct);
            }
          }
        });
        res.pipe(ws);
        ws.on('finish', () => ws.close(() => resolve()));
        ws.on('error', (err) => {
          try {
            if (fs.existsSync(destPath)) fs.unlinkSync(destPath);
          } catch {}
          reject(err);
        });
      }
    );

    req.on('error', reject);
    req.on('timeout', () => {
      req.destroy();
      reject(new Error('FFmpeg download timed out.'));
    });
  });
}

function findExtractedFfmpeg(dir: string): string | null {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      const found = findExtractedFfmpeg(full);
      if (found) return found;
    } else if (entry.name.toLowerCase() === FFMPEG_EXE_NAME.toLowerCase()) {
      return full;
    }
  }
  return null;
}

/**
 * Ensures FFmpeg is available locally without bloating the Runner installer.
 * On first render on a Windows PC without FFmpeg, lazily downloads ffmpeg.exe
 * once into ~/.quazlink/bin/ and reuses it forever.
 */
export async function ensureFfmpegExecutable(
  onProgress?: (message: string, percent?: number) => void
): Promise<string | null> {
  const existing = findLocalFfmpegExecutable();
  if (existing) return existing;

  if (process.platform !== 'win32') {
    return null;
  }

  fs.mkdirSync(FFMPEG_BIN_DIR, { recursive: true });
  const tmpZip = path.join(os.tmpdir(), `quazlink-ffmpeg-${Date.now()}.zip`);
  const tmpExtract = path.join(os.tmpdir(), `quazlink-ffmpeg-ext-${Date.now()}`);

  try {
    onProgress?.('[ReelVideoWorker] First-time setup: downloading FFmpeg once (~90 MB)...', 8);
    await downloadFileWithRedirects(DEFAULT_WIN_FFMPEG_URL, tmpZip, (pct) => {
      onProgress?.(`[ReelVideoWorker] Downloading FFmpeg... ${pct}%`, Math.round(8 + pct * 0.08));
    });

    onProgress?.('[ReelVideoWorker] Extracting FFmpeg into ~/.quazlink/bin/...', 16);
    fs.mkdirSync(tmpExtract, { recursive: true });
    const ps = spawnSync(
      'powershell.exe',
      [
        '-NoProfile',
        '-NonInteractive',
        '-WindowStyle',
        'Hidden',
        '-Command',
        `Expand-Archive -Path '${tmpZip.replace(/'/g, "''")}' -DestinationPath '${tmpExtract.replace(/'/g, "''")}' -Force`,
      ],
      { timeout: 120_000, windowsHide: true }
    );

    if (ps.status !== 0) {
      throw new Error(`Failed to extract FFmpeg archive (exit ${ps.status}).`);
    }

    const extractedBin = findExtractedFfmpeg(tmpExtract);
    if (!extractedBin) {
      throw new Error('ffmpeg.exe not found inside downloaded archive.');
    }

    fs.copyFileSync(extractedBin, MANAGED_FFMPEG_PATH);
    return MANAGED_FFMPEG_PATH;
  } finally {
    try {
      if (fs.existsSync(tmpZip)) fs.unlinkSync(tmpZip);
    } catch {}
    try {
      if (fs.existsSync(tmpExtract)) fs.rmSync(tmpExtract, { recursive: true, force: true });
    } catch {}
  }
}
