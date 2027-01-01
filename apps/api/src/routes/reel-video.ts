import { Router } from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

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

export default router;
