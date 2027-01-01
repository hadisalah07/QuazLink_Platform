import fs from 'fs';
import http from 'http';
import https from 'https';
import os from 'os';
import path from 'path';
import { spawn } from 'child_process';
import { chromium, Browser } from 'playwright';
import { getBrowserCandidates } from './browser-launcher';
import { buildProductAdHtml, type ProductAdScriptInput } from './product-ad-template';
import { ensureFfmpegExecutable } from './ffmpeg-downloader';
import { generateAmbientTrackWav, inferMusicMood } from './reel-audio';
import { resolveStudioMusicTrack } from './studio-music';

export interface RenderDispatchPayload {
  renderId: string;
  script: Record<string, any>;
  uploadUrl?: string;
  timeoutMs?: number;
}

export interface RenderWorkerResult {
  success: boolean;
  rendered: boolean;
  videoUrl?: string;
  filename?: string;
  sizeBytes?: number;
  localPath?: string;
  code?: string;
  error?: string;
}

const DEFAULT_RENDER_TIMEOUT_MS = 5 * 60 * 1000; // 5 minutes (separate from 2-min social job timeout)
const TOTAL_FRAMES = 300; // 10 seconds @ 30fps
const FPS = 30;

function fetchAsDataUri(imageUrl: string, redirects = 0): Promise<string> {
  if (!imageUrl || imageUrl.startsWith('data:')) return Promise.resolve(imageUrl || '');
  if (redirects > 4) return Promise.resolve('');

  return new Promise((resolve) => {
    let parsed: URL;
    try {
      parsed = new URL(imageUrl);
    } catch {
      return resolve('');
    }
    const client = parsed.protocol === 'https:' ? https : http;
    const req = client.get(
      {
        hostname: parsed.hostname,
        port: parsed.port || (parsed.protocol === 'https:' ? 443 : 80),
        path: `${parsed.pathname}${parsed.search}`,
        headers: { 'User-Agent': 'Mozilla/5.0 QuazLinkReelWorker/1.0' },
        timeout: 15_000,
      },
      (res) => {
        if (res.statusCode && res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          res.resume();
          const next = new URL(res.headers.location, parsed).toString();
          return resolve(fetchAsDataUri(next, redirects + 1));
        }
        if ((res.statusCode || 500) >= 400) {
          res.resume();
          return resolve('');
        }
        const chunks: Buffer[] = [];
        let size = 0;
        res.on('data', (c: Buffer) => {
          size += c.length;
          if (size <= 12 * 1024 * 1024) chunks.push(c);
        });
        res.on('end', () => {
          if (size === 0 || size > 12 * 1024 * 1024) return resolve('');
          const mime = String(res.headers['content-type'] || 'image/jpeg').split(';')[0].trim();
          resolve(`data:${mime};base64,${Buffer.concat(chunks).toString('base64')}`);
        });
      }
    );
    req.on('error', () => resolve(''));
    req.on('timeout', () => {
      req.destroy();
      resolve('');
    });
  });
}

function loadLocalLogoDataUri(): string {
  const candidates = [
    path.resolve(__dirname, '../assets/icon.png'),
    path.resolve(__dirname, '../../src/assets/icon.png'),
    path.resolve(process.cwd(), 'apps/remotion-video/public/logo.png'),
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) {
      try {
        return `data:image/png;base64,${fs.readFileSync(p).toString('base64')}`;
      } catch {}
    }
  }
  return '';
}

async function launchIsolatedRenderBrowser(): Promise<Browser> {
  const candidates = getBrowserCandidates();
  let lastErr: any;
  for (const cand of candidates) {
    try {
      const opts: any = {
        headless: true,
        args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu-sandbox'],
      };
      if (cand.executablePath) opts.executablePath = cand.executablePath;
      else if (cand.channel) opts.channel = cand.channel;
      return await chromium.launch(opts);
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr || new Error('No Chromium/Chrome/Edge browser available for local video rendering.');
}

/**
 * Isolated Video Render Worker (Desktop Runner).
 * Completely separate from PlaywrightRunner, LocalJobQueue, and social nodes
 * (WhatsApp / Facebook / Instagram / TikTok).
 * Uses installed Chrome/Edge + FFmpeg with zero Remotion/React bloat inside desktop-agent.
 */
export class VideoRenderWorker {
  private isRendering = false;
  private activeRenderId: string | null = null;
  private readonly rendersDir: string;

  constructor(baseDir?: string) {
    this.rendersDir = baseDir || path.join(os.homedir(), '.quazlink', 'renders');
  }

  public isBusy(): boolean {
    return this.isRendering;
  }

  public getActiveRenderId(): string | null {
    return this.activeRenderId;
  }

  public async execute(
    payload: RenderDispatchPayload,
    onProgress: (message: string, percent?: number) => void
  ): Promise<RenderWorkerResult> {
    if (this.isRendering) {
      return {
        success: false,
        rendered: false,
        code: 'WORKER_BUSY',
        error: `VideoRenderWorker is already rendering ${this.activeRenderId}.`,
      };
    }

    const renderId = String(payload?.renderId || '').trim();
    if (!renderId) {
      return {
        success: false,
        rendered: false,
        code: 'INVALID_PAYLOAD',
        error: 'Missing renderId in render:dispatch payload.',
      };
    }

    this.isRendering = true;
    this.activeRenderId = renderId;

    const timeoutMs = Math.max(60_000, Number(payload.timeoutMs || DEFAULT_RENDER_TIMEOUT_MS));
    const abortController = new AbortController();
    const timer = setTimeout(() => abortController.abort(), timeoutMs);

    try {
      fs.mkdirSync(this.rendersDir, { recursive: true });
      onProgress(`[ReelVideoWorker] Starting isolated render ${renderId}...`, 5);

      const localPath = await this.renderToMp4(payload, abortController.signal, onProgress);
      if (!localPath || !fs.existsSync(localPath)) {
        return {
          success: false,
          rendered: false,
          code: 'FFMPEG_UNAVAILABLE',
          error: 'FFmpeg is not installed on this PC yet. Install FFmpeg or place ffmpeg.exe in ~/.quazlink/bin/.',
        };
      }

      const stats = fs.statSync(localPath);
      if (!payload.uploadUrl) {
        onProgress('[ReelVideoWorker] Local MP4 rendered (no upload URL provided).', 100);
        return {
          success: true,
          rendered: true,
          localPath,
          filename: path.basename(localPath),
          sizeBytes: stats.size,
        };
      }

      onProgress('[ReelVideoWorker] Uploading rendered MP4 over HTTP...', 92);
      const uploaded = await this.uploadMp4(localPath, payload.uploadUrl);
      onProgress('[ReelVideoWorker] Upload complete.', 100);

      return {
        success: true,
        rendered: true,
        localPath,
        videoUrl: uploaded.videoUrl,
        filename: uploaded.filename,
        sizeBytes: uploaded.sizeBytes,
      };
    } catch (err: any) {
      const msg = abortController.signal.aborted
        ? `Local render timed out after ${Math.round(timeoutMs / 1000)}s.`
        : err?.message || String(err);
      return {
        success: false,
        rendered: false,
        code: abortController.signal.aborted ? 'RENDER_TIMEOUT' : 'RENDER_FAILED',
        error: msg,
      };
    } finally {
      clearTimeout(timer);
      this.isRendering = false;
      this.activeRenderId = null;
    }
  }

  public async renderToMp4(
    payload: RenderDispatchPayload,
    signal: AbortSignal,
    onProgress: (message: string, percent?: number) => void
  ): Promise<string | null> {
    const ffmpegBin = await ensureFfmpegExecutable(onProgress);
    if (!ffmpegBin) {
      return null;
    }

    const script = (payload.script || {}) as ProductAdScriptInput & {
      musicMood?: string;
      musicTrackId?: string;
      musicTrackUrl?: string;
      showMusic?: boolean;
      brandLogoUrl?: string;
    };
    let productImage = String(script.productImage || '');
    if (productImage.startsWith('http://') || productImage.startsWith('https://')) {
      onProgress('[ReelVideoWorker] Downloading product image locally (CORS-safe)...', 10);
      productImage = await fetchAsDataUri(productImage);
    } else if (productImage && fs.existsSync(productImage)) {
      const ext = path.extname(productImage).toLowerCase() === '.png' ? 'image/png' : 'image/jpeg';
      productImage = `data:${ext};base64,${fs.readFileSync(productImage).toString('base64')}`;
    } else {
      productImage = '';
    }

    // Use custom uploaded brand logo when provided; fall back to default app icon
    let logoDataUri = '';
    if (script.brandLogoUrl) {
      if (script.brandLogoUrl.startsWith('data:')) {
        logoDataUri = script.brandLogoUrl;
      } else if (script.brandLogoUrl.startsWith('http://') || script.brandLogoUrl.startsWith('https://')) {
        logoDataUri = await fetchAsDataUri(script.brandLogoUrl);
      }
    }
    if (!logoDataUri) {
      logoDataUri = loadLocalLogoDataUri();
    }
    const html = buildProductAdHtml({ ...script, productImage }, logoDataUri);
    const outPath = path.join(this.rendersDir, `reel-${payload.renderId}.mp4`);

    // Prefer real studio-recorded royalty-free MP3 from the 20-track library; fall back to ambient synth only if offline
    let musicAudioPath: string | null = null;
    let musicIsTemp = false;
    if (script.showMusic !== false) {
      const mood = inferMusicMood(
        `${script.productName || ''} ${script.subtitle || ''} ${script.hookTitle || ''}`,
        script.musicMood
      );
      const studio = await resolveStudioMusicTrack({
        mood,
        trackId: script.musicTrackId,
        trackUrl: script.musicTrackUrl,
      });
      if (studio) {
        musicAudioPath = studio.filePath;
        musicIsTemp = false;
        onProgress(`[ReelVideoWorker] Using studio track "${studio.title}" (${studio.id})...`, 14);
      } else {
        try {
          musicAudioPath = path.join(os.tmpdir(), `reel-bgm-${payload.renderId}-${Date.now()}.wav`);
          generateAmbientTrackWav(musicAudioPath, mood, 10);
          musicIsTemp = true;
          onProgress(`[ReelVideoWorker] Offline fallback: generated "${mood}" ambient track...`, 14);
        } catch {
          musicAudioPath = null;
        }
      }
    }

    let browser: Browser | null = null;
    let ffmpegProc: ReturnType<typeof spawn> | null = null;

    try {
      onProgress('[ReelVideoWorker] Launching isolated headless Chrome/Edge...', 16);
      browser = await launchIsolatedRenderBrowser();
      const context = await browser.newContext({
        viewport: { width: 1080, height: 1920 },
        deviceScaleFactor: 1,
      });
      const page = await context.newPage();
      await page.setContent(html, { waitUntil: 'load', timeout: 20_000 });
      await page.waitForTimeout(150);

      const ffmpegArgs = [
        '-y',
        '-f',
        'image2pipe',
        '-framerate',
        String(FPS),
        '-vcodec',
        'mjpeg',
        '-i',
        '-',
      ];
      if (musicAudioPath && fs.existsSync(musicAudioPath)) {
        ffmpegArgs.push('-i', musicAudioPath);
      }
      ffmpegArgs.push(
        '-c:v',
        'libx264',
        '-preset',
        'veryfast',
        '-crf',
        '23',
        '-pix_fmt',
        'yuv420p'
      );
      if (musicAudioPath && fs.existsSync(musicAudioPath)) {
        ffmpegArgs.push('-c:a', 'aac', '-b:a', '128k', '-shortest');
      }
      ffmpegArgs.push('-movflags', '+faststart', outPath);

      ffmpegProc = spawn(ffmpegBin, ffmpegArgs, {
        stdio: ['pipe', 'ignore', 'pipe'],
        windowsHide: true,
      });

      let ffmpegStderr = '';
      ffmpegProc.stderr?.on('data', (chunk: Buffer) => {
        if (ffmpegStderr.length < 4000) ffmpegStderr += chunk.toString('utf8');
      });

      const exitPromise = new Promise<number>((resolve, reject) => {
        ffmpegProc!.on('error', reject);
        ffmpegProc!.on('close', (code) => resolve(code ?? 1));
      });

      for (let frame = 0; frame < TOTAL_FRAMES; frame++) {
        if (signal.aborted) {
          throw new Error('Render aborted by timeout.');
        }
        await page.evaluate((f) => (window as any).__setFrame(f), frame);
        const buf = await page.screenshot({ type: 'jpeg', quality: 88, animations: 'disabled' });
        if (ffmpegProc.stdin && !ffmpegProc.stdin.destroyed) {
          const ok = ffmpegProc.stdin.write(buf);
          if (!ok) {
            await new Promise<void>((res) => ffmpegProc!.stdin!.once('drain', () => res()));
          }
        }
        if (frame % 30 === 0 || frame === TOTAL_FRAMES - 1) {
          const pct = Math.round(20 + (frame / (TOTAL_FRAMES - 1)) * 70);
          onProgress(`[ReelVideoWorker] Rendering frame ${frame + 1}/${TOTAL_FRAMES}...`, pct);
        }
      }

      ffmpegProc.stdin?.end();
      const code = await exitPromise;
      if (code !== 0) {
        throw new Error(`FFmpeg exited with code ${code}: ${ffmpegStderr.slice(-300)}`);
      }
      return outPath;
    } finally {
      if (ffmpegProc && ffmpegProc.exitCode === null) {
        try {
          ffmpegProc.kill('SIGKILL');
        } catch {}
      }
      if (browser) {
        await browser.close().catch(() => {});
      }
      if (musicIsTemp && musicAudioPath && fs.existsSync(musicAudioPath)) {
        try {
          fs.unlinkSync(musicAudioPath);
        } catch {}
      }
    }
  }

  private uploadMp4(
    filePath: string,
    uploadUrl: string
  ): Promise<{ videoUrl: string; filename: string; sizeBytes: number }> {
    return new Promise((resolve, reject) => {
      const parsed = new URL(uploadUrl);
      const stats = fs.statSync(filePath);
      const client = parsed.protocol === 'https:' ? https : http;

      const req = client.request(
        {
          method: 'POST',
          hostname: parsed.hostname,
          port: parsed.port || (parsed.protocol === 'https:' ? 443 : 80),
          path: `${parsed.pathname}${parsed.search}`,
          headers: {
            'Content-Type': 'video/mp4',
            'Content-Length': stats.size,
          },
        },
        (res) => {
          const chunks: Buffer[] = [];
          res.on('data', (c: Buffer) => chunks.push(c));
          res.on('end', () => {
            const raw = Buffer.concat(chunks).toString('utf8');
            if ((res.statusCode || 500) >= 400) {
              return reject(new Error(`Upload failed (${res.statusCode}): ${raw.slice(0, 200)}`));
            }
            try {
              const json = JSON.parse(raw);
              if (!json.success || !json.videoUrl) {
                return reject(new Error(json.error || 'Upload response missing videoUrl.'));
              }
              resolve({
                videoUrl: json.videoUrl,
                filename: json.filename,
                sizeBytes: json.sizeBytes || stats.size,
              });
            } catch (e: any) {
              reject(new Error(`Invalid upload JSON response: ${e?.message || e}`));
            }
          });
        }
      );

      req.on('error', reject);
      fs.createReadStream(filePath).pipe(req);
    });
  }
}
