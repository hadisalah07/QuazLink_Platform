import { Router } from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { requireAuth } from '../middleware/auth';

const router = Router();

const MAX_VIDEO_BYTES = 50 * 1024 * 1024; // 50 MB hard cap
const UPLOAD_TTL_MS = 10 * 60 * 1000; // 10 minutes
const SAFE_RENDER_ID = /^[a-f0-9-]{8,64}$/i;

function getUploadSecret(): string {
  return process.env.REEL_UPLOAD_SECRET || process.env.JWT_SECRET || 'quazlink-reel-upload-secret';
}

export function getVideoOutDir(): string {
  return (
    process.env.VIDEO_OUT_DIR ||
    (fs.existsSync('/data/downloads')
      ? '/data/downloads/videos'
      : path.resolve(process.cwd(), 'uploads/videos'))
  );
}

export function signRenderUploadToken(renderId: string, exp: number): string {
  return crypto
    .createHmac('sha256', getUploadSecret())
    .update(`${renderId}:${exp}`)
    .digest('hex');
}

export function createRenderUploadUrl(renderId: string): { uploadUrl: string; expiresAt: number } {
  const expiresAt = Date.now() + UPLOAD_TTL_MS;
  const sig = signRenderUploadToken(renderId, expiresAt);
  const apiBase = (
    process.env.PUBLIC_API_URL ||
    process.env.API_URL ||
    'https://api.quazlink.site'
  ).replace(/\/+$/, '');
  return {
    uploadUrl: `${apiBase}/api/reel-video/upload/${renderId}?exp=${expiresAt}&sig=${sig}`,
    expiresAt,
  };
}

/**
 * POST /api/reel-video/upload/:renderId?exp=<ms>&sig=<hex>
 * Authenticated solely by short-lived HMAC-SHA256 signature issued by WS gateway during render:dispatch.
 * Streams raw MP4 binary directly to disk (never passes video bytes over WebSocket).
 */
router.post('/upload/:renderId', async (req, res) => {
  const renderId = String(req.params.renderId || '').trim();
  const expRaw = String(req.query.exp || '');
  const sig = String(req.query.sig || '');

  if (!SAFE_RENDER_ID.test(renderId)) {
    return res.status(400).json({ success: false, error: 'Invalid renderId.' });
  }

  const exp = Number(expRaw);
  if (!Number.isFinite(exp) || Date.now() > exp) {
    return res.status(403).json({ success: false, error: 'Upload token expired.' });
  }

  if (!/^[0-9a-f]{64}$/i.test(sig)) {
    return res.status(403).json({ success: false, error: 'Malformed upload signature.' });
  }

  const expected = signRenderUploadToken(renderId, exp);
  const sigBuf = Buffer.from(sig, 'hex');
  const expBuf = Buffer.from(expected, 'hex');
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return res.status(403).json({ success: false, error: 'Invalid upload signature.' });
  }

  const outDir = getVideoOutDir();
  fs.mkdirSync(outDir, { recursive: true });
  const filename = `reel-${renderId}.mp4`;
  const tmpPath = path.join(outDir, `.tmp-${renderId}-${Date.now()}.mp4`);
  const finalPath = path.join(outDir, filename);

  let totalBytes = 0;
  let aborted = false;
  const firstChunks: Buffer[] = [];
  let headerBytes = 0;
  const writeStream = fs.createWriteStream(tmpPath);

  const cleanupTmp = () => {
    try {
      if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
    } catch {}
  };

  req.on('data', (chunk: Buffer) => {
    if (aborted) return;
    totalBytes += chunk.length;
    if (totalBytes > MAX_VIDEO_BYTES) {
      aborted = true;
      writeStream.destroy();
      cleanupTmp();
      if (!res.headersSent) {
        res.status(413).json({ success: false, error: 'Video exceeds 50 MB limit.' });
      }
      req.destroy();
      return;
    }
    if (headerBytes < 12) {
      firstChunks.push(chunk);
      headerBytes += chunk.length;
    }
    writeStream.write(chunk);
  });

  req.on('error', () => {
    if (aborted) return;
    aborted = true;
    writeStream.destroy();
    cleanupTmp();
    if (!res.headersSent) {
      res.status(400).json({ success: false, error: 'Upload stream error.' });
    }
  });

  req.on('end', () => {
    if (aborted) return;
    writeStream.end(() => {
      try {
        if (totalBytes < 1024) {
          cleanupTmp();
          return res.status(400).json({ success: false, error: 'Uploaded file is too small to be a valid MP4.' });
        }
        const header = Buffer.concat(firstChunks);
        const ftypIndex = header.subarray(4, 12).toString('ascii');
        if (!ftypIndex.includes('ftyp')) {
          cleanupTmp();
          return res.status(400).json({ success: false, error: 'Invalid MP4 container header.' });
        }
        fs.renameSync(tmpPath, finalPath);
        const publicBase = (process.env.PUBLIC_APP_URL || 'https://app.quazlink.site').replace(/\/+$/, '');
        return res.json({
          success: true,
          filename,
          sizeBytes: totalBytes,
          videoUrl: `${publicBase}/downloads/videos/${filename}`,
        });
      } catch (err: any) {
        cleanupTmp();
        return res.status(500).json({ success: false, error: err?.message || 'Failed to finalize upload.' });
      }
    });
  });
});

function getBrandLogosDir(): string {
  return path.join(path.dirname(getVideoOutDir()), '.brand-logos');
}

function getUserLogosPath(userId: string): string {
  const safeUser = String(userId || '').replace(/[^a-z0-9_-]/gi, '');
  return path.join(getBrandLogosDir(), `${safeUser}.json`);
}

interface SavedBrandLogo {
  id: string;
  name: string;
  dataUri: string;
  createdAt: string;
}

function readUserLogos(userId: string): SavedBrandLogo[] {
  try {
    const file = getUserLogosPath(userId);
    if (!fs.existsSync(file)) return [];
    const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeUserLogos(userId: string, logos: SavedBrandLogo[]): void {
  const dir = getBrandLogosDir();
  fs.mkdirSync(dir, { recursive: true });
  const file = getUserLogosPath(userId);
  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(logos), 'utf8');
  fs.renameSync(tmp, file);
}

/**
 * GET /api/reel-video/logos
 * Returns all saved brand logos for the authenticated user.
 */
router.get('/logos', requireAuth, (req, res) => {
  const userId = (req as any).user?.id as string | undefined;
  if (!userId) return res.status(401).json({ success: false, error: 'Unauthorized' });
  return res.json({ success: true, logos: readUserLogos(userId) });
});

/**
 * POST /api/reel-video/logos
 * Saves a reusable brand logo (PNG/JPG/WebP data URI, <= 500 KB decoded) for the authenticated user.
 */
router.post('/logos', requireAuth, (req, res) => {
  const userId = (req as any).user?.id as string | undefined;
  if (!userId) return res.status(401).json({ success: false, error: 'Unauthorized' });

  const name = String(req.body?.name || '').trim().slice(0, 48) || 'Brand Logo';
  const dataUri = String(req.body?.dataUri || '').trim();
  if (!/^data:image\/(png|jpeg|jpg|webp);base64,/i.test(dataUri)) {
    return res.status(400).json({ success: false, error: 'Logo must be PNG, JPG, or WebP data URI.' });
  }
  // Rough decoded size limit (~550 KB)
  if (dataUri.length > 780_000) {
    return res.status(413).json({ success: false, error: 'Logo exceeds 500 KB limit.' });
  }

  const existing = readUserLogos(userId);
  if (existing.length >= 12) {
    return res.status(400).json({ success: false, error: 'Maximum 12 saved brand logos per account.' });
  }

  const logo: SavedBrandLogo = {
    id: crypto.randomBytes(6).toString('hex'),
    name,
    dataUri,
    createdAt: new Date().toISOString(),
  };
  writeUserLogos(userId, [logo, ...existing]);
  return res.json({ success: true, logo, logos: [logo, ...existing] });
});

/**
 * DELETE /api/reel-video/logos/:id
 */
router.delete('/logos/:id', requireAuth, (req, res) => {
  const userId = (req as any).user?.id as string | undefined;
  if (!userId) return res.status(401).json({ success: false, error: 'Unauthorized' });

  const id = String(req.params.id || '').trim();
  const next = readUserLogos(userId).filter((l) => l.id !== id);
  writeUserLogos(userId, next);
  return res.json({ success: true, logos: next });
});

export default router;
