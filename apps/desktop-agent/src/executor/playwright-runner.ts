import { Browser, BrowserContext, Page } from 'playwright';
import fs from 'fs';
import path from 'path';
import os from 'os';
import http from 'http';
import https from 'https';
import crypto from 'crypto';
import { MacroCache } from './macro-cache';
import { WhatsapplessStore, extractPhoneNumber } from './whatsappless-store';
import { PlatformNodeRegistry } from './nodes/node-registry';
import { WhatsAppSafetySignal } from './nodes/base-node';
import {
  launchPersistentBrowserContext,
  launchStandardBrowser,
} from './browser-launcher';

export interface ExecutionResult {
  success: boolean;
  screenshotBase64?: string;
  resultMessage?: string;
  error?: string;
}

interface WarmWhatsAppSession {
  key: string;
  accountId: string;
  context: BrowserContext;
  page: Page;
  headless: boolean;
  createdAt: number;
  lastUsedAt: number;
  taskCount: number;
  instanceToken: string;
}

interface AccountSafetyState {
  trippedSignal: WhatsAppSafetySignal | null;
  trippedReason: string | null;
  trippedAt: number;
  consecutiveRejections: number;
}

const MAX_WARM_SESSIONS = 2;
const MAX_WARM_AGE_MS = 6 * 60 * 60 * 1000; // 6 hours lazy recycle
const MAX_WARM_TASKS = 50; // Recycle after 50 warm tasks
const REJECTION_BREAKER_THRESHOLD = 3;
const REJECTION_COOLDOWN_MS = 30 * 60 * 1000; // 30-min auto-recovery for rejection spikes

export class PlaywrightRunner {
  private storageDir: string;
  private logFile: string;
  private macroCache: MacroCache;
  private whatsapplessStore: WhatsapplessStore;
  private registry: PlatformNodeRegistry;
  private showBrowser: boolean = false;
  private keepSessionReady: boolean = false;
  private warmSessions = new Map<string, WarmWhatsAppSession>();
  private loginInProgressAccounts = new Set<string>();
  private safetyBreakers = new Map<string, AccountSafetyState>();
  private activeTaskAccountKey: string | null = null;
  private onWarmStateChange?: (activeCount: number) => void;

  private debugLog(msg: string) {
    try {
      const line = `[${new Date().toISOString()}] ${msg}\n`;
      try {
        const st = fs.statSync(this.logFile);
        if (st.size > 5 * 1024 * 1024) fs.truncateSync(this.logFile, 0);
      } catch { /* file may not exist yet */ }
      fs.appendFileSync(this.logFile, line);
      console.log(line.trim());
    } catch (e) {}
  }

  constructor(options?: {
    showBrowser?: boolean;
    keepSessionReady?: boolean;
    onWarmStateChange?: (activeCount: number) => void;
  }) {
    const baseDir = path.join(os.homedir(), '.quazlink');
    this.storageDir = path.join(baseDir, 'sessions');
    const logsDir = path.join(baseDir, 'logs');
    this.logFile = path.join(logsDir, 'playwright_debug.log');
    for (const dir of [this.storageDir, logsDir]) {
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
    }
    this.macroCache = new MacroCache();
    this.whatsapplessStore = new WhatsapplessStore();
    this.registry = new PlatformNodeRegistry(this.macroCache, this.whatsapplessStore);
    this.onWarmStateChange = options?.onWarmStateChange;

    try {
      const cfgPath = path.join(baseDir, 'config.json');
      if (fs.existsSync(cfgPath)) {
        const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf-8'));
        if (typeof cfg.showBrowser === 'boolean') {
          this.showBrowser = cfg.showBrowser;
        }
        if (typeof cfg.keepSessionReady === 'boolean') {
          this.keepSessionReady = cfg.keepSessionReady;
        }
      }
    } catch {}

    if (typeof options?.showBrowser === 'boolean') {
      this.showBrowser = options.showBrowser;
    }
    if (typeof options?.keepSessionReady === 'boolean') {
      this.keepSessionReady = options.keepSessionReady;
    }
  }

  private notifyWarmState() {
    try {
      this.onWarmStateChange?.(this.warmSessions.size);
    } catch {}
  }

  public getWarmSessionCount(): number {
    return this.warmSessions.size;
  }

  public setShowBrowser(show: boolean) {
    const changed = this.showBrowser !== show;
    this.showBrowser = show;
    this.debugLog(`🖥️ [PlaywrightRunner] Browser mode set to ${show ? 'VISIBLE (Foreground Window)' : 'SILENT (Background Headless)'}`);
    // Recycle idle warm sessions whose headless mode no longer matches
    if (changed && !this.activeTaskAccountKey && this.warmSessions.size > 0) {
      void this.closeAllWarmSessions('Browser visibility toggled');
    }
  }

  public getShowBrowser(): boolean {
    return this.showBrowser;
  }

  public setKeepSessionReady(enabled: boolean) {
    this.keepSessionReady = !!enabled;
    this.debugLog(`⚡ [PlaywrightRunner] Keep WhatsApp Ready set to ${this.keepSessionReady ? 'ON (Standby Pool)' : 'OFF (Close after each task)'}`);
    if (!this.keepSessionReady && !this.activeTaskAccountKey && this.warmSessions.size > 0) {
      void this.closeAllWarmSessions('Keep WhatsApp Ready turned OFF');
    }
  }

  public getKeepSessionReady(): boolean {
    return this.keepSessionReady;
  }

  public resetSafetyBreaker(accountId?: string) {
    if (accountId) {
      this.safetyBreakers.delete(`${accountId}_whatsapp`);
      this.debugLog(`🛡️ [SafetyShield] Circuit breaker reset for WhatsApp account ${accountId}.`);
    } else {
      this.safetyBreakers.clear();
      this.debugLog(`🛡️ [SafetyShield] All WhatsApp circuit breakers reset.`);
    }
  }

  private async closeContextWithTimeout(context: BrowserContext, label: string): Promise<void> {
    try {
      await Promise.race([
        context.close().catch(() => {}),
        new Promise<void>((resolve) => setTimeout(resolve, 4000)),
      ]);
      this.debugLog(`🧹 [WarmPool] Closed session cleanly: ${label}`);
    } catch {}
  }

  public async releaseWarmSession(accountId: string, expectedToken?: string): Promise<void> {
    if (!accountId) return;
    const key = `${accountId}_whatsapp`;
    const session = this.warmSessions.get(key);
    if (!session) return;
    if (expectedToken && session.instanceToken !== expectedToken) return;
    this.warmSessions.delete(key);
    this.notifyWarmState();
    await this.closeContextWithTimeout(session.context, key);
  }

  public async closeAllWarmSessions(reason = 'shutdown'): Promise<void> {
    if (this.warmSessions.size === 0) return;
    this.debugLog(`🧹 [WarmPool] Closing ${this.warmSessions.size} standby session(s) (${reason})...`);
    const entries = Array.from(this.warmSessions.values());
    this.warmSessions.clear();
    this.notifyWarmState();
    await Promise.all(entries.map((s) => this.closeContextWithTimeout(s.context, s.key)));
  }

  /**
   * Coordinates with openLoginBrowser so Chromium never collides on profile_${accountId}_whatsapp.
   */
  public async beginLoginSession(platform: string, accountId: string): Promise<void> {
    if (platform.toLowerCase() !== 'whatsapp' || !accountId) return;
    this.loginInProgressAccounts.add(accountId);
    await this.releaseWarmSession(accountId);
  }

  public endLoginSession(platform: string, accountId: string, success: boolean): void {
    if (platform.toLowerCase() !== 'whatsapp' || !accountId) return;
    this.loginInProgressAccounts.delete(accountId);
    if (success) {
      this.resetSafetyBreaker(accountId);
    }
  }

  private checkSafetyBreaker(accountId: string): string | null {
    const key = `${accountId}_whatsapp`;
    const st = this.safetyBreakers.get(key);
    if (!st || !st.trippedSignal) return null;

    // Auto-recover after cooldown ONLY for transient rejection spikes (never for explicit ban/logout)
    if (st.trippedSignal === 'whatsapp_rejected' && Date.now() - st.trippedAt > REJECTION_COOLDOWN_MS) {
      this.safetyBreakers.delete(key);
      return null;
    }

    return st.trippedReason || `WhatsApp Safety Shield paused account (${st.trippedSignal}).`;
  }

  private recordSafetyOutcome(accountId: string, signal?: WhatsAppSafetySignal, detail?: string) {
    if (!accountId) return;
    const key = `${accountId}_whatsapp`;
    if (!signal) {
      // Successful send resets consecutive rejection streak
      this.safetyBreakers.delete(key);
      return;
    }

    const current = this.safetyBreakers.get(key) || {
      trippedSignal: null,
      trippedReason: null,
      trippedAt: 0,
      consecutiveRejections: 0,
    };

    if (signal === 'banned' || signal === 'logged_out') {
      current.trippedSignal = signal;
      current.trippedAt = Date.now();
      current.trippedReason =
        signal === 'banned'
          ? `[SAFETY SHIELD PAUSED] WhatsApp account restriction/ban detected (${detail || 'account restricted'}). Sending halted immediately to protect your number. Re-verify account in WhatsApp before reconnecting.`
          : `[SAFETY SHIELD PAUSED] WhatsApp session logged out or QR required (${detail || 'session expired'}). Please reconnect WhatsApp via Accounts settings to resume.`;
      this.safetyBreakers.set(key, current);
      this.debugLog(`🚨 ${current.trippedReason}`);
    } else if (signal === 'whatsapp_rejected') {
      current.consecutiveRejections += 1;
      if (current.consecutiveRejections >= REJECTION_BREAKER_THRESHOLD) {
        current.trippedSignal = 'whatsapp_rejected';
        current.trippedAt = Date.now();
        current.trippedReason = `[SAFETY SHIELD PAUSED] ${current.consecutiveRejections} consecutive WhatsApp delivery rejections detected. Paused for 30 minutes to protect your number (or reconnect WhatsApp in Accounts to reset).`;
        this.debugLog(`🚨 ${current.trippedReason}`);
      }
      this.safetyBreakers.set(key, current);
    }
  }

  private async isWarmSessionHealthy(session: WarmWhatsAppSession, desiredHeadless: boolean): Promise<boolean> {
    if (session.headless !== desiredHeadless) return false;
    if (session.taskCount >= MAX_WARM_TASKS) return false;
    if (Date.now() - session.createdAt >= MAX_WARM_AGE_MS) return false;
    if (session.page.isClosed()) return false;
    try {
      const alive = await Promise.race([
        session.page.evaluate(() => 1).then(() => true).catch(() => false),
        new Promise<boolean>((resolve) => setTimeout(() => resolve(false), 3000)),
      ]);
      return alive;
    } catch {
      return false;
    }
  }

  private async evictOldestWarmSessionIfNeeded(): Promise<void> {
    while (this.warmSessions.size >= MAX_WARM_SESSIONS) {
      let oldest: WarmWhatsAppSession | null = null;
      for (const s of this.warmSessions.values()) {
        if (!oldest || s.lastUsedAt < oldest.lastUsedAt) {
          oldest = s;
        }
      }
      if (!oldest) break;
      await this.releaseWarmSession(oldest.accountId, oldest.instanceToken);
    }
  }

  public async executeTask(
    jobData: any,
    otaSelectors: any,
    onProgressCallback: (msg: string) => void,
    requestDriverAction?: (
      screenshotBase64: string,
      goal: string,
      stepIndex: number,
      history: any[],
      domSnapshot?: any
    ) => Promise<any>,
    abortSignal?: AbortSignal
  ): Promise<ExecutionResult> {
    const onProgress = (msg: string) => {
      if (abortSignal?.aborted) return;
      this.debugLog(msg);
      onProgressCallback(msg);
    };

    const { id: jobId, content, mediaUrls = [], targetUrl, platform = 'facebook', socialAccountId } = jobData;
    let browser: Browser | null = null;
    let context: BrowserContext | null = null;
    let page: Page | null = null;
    let warmSession: WarmWhatsAppSession | null = null;
    let downloadedFiles: string[] = [];
    let taskSafetySignal: WhatsAppSafetySignal | undefined;

    const normPlatform = (platform || 'facebook').toLowerCase().trim();
    const accountKey = socialAccountId ? `${socialAccountId}_${normPlatform}` : '';
    this.debugLog(`\n======================================================\n🚀 NEW JOB #${jobId} FOR ${normPlatform.toUpperCase()}\n======================================================`);

    if (normPlatform === 'whatsapp') {
      // 0a. Per-account WhatsApp Safety Shield circuit breaker check
      if (socialAccountId) {
        const trippedReason = this.checkSafetyBreaker(socialAccountId);
        if (trippedReason) {
          onProgress(`🚨 ${trippedReason}`);
          return { success: false, error: trippedReason, resultMessage: trippedReason };
        }
        // 0b. Prevent profile lock collision while user has interactive QR login open
        if (this.loginInProgressAccounts.has(socialAccountId)) {
          const msg = 'WhatsApp interactive QR login window is currently open for this account. Please finish login and retry.';
          onProgress(`⏳ ${msg}`);
          return { success: false, error: msg, resultMessage: msg };
        }
      }

      // 0c. WHATSAPPLESS FAST-SKIP: If target phone has no WhatsApp, skip instantly without touching browser!
      const targetPhone = extractPhoneNumber(targetUrl || '') || extractPhoneNumber(content || '');
      if (targetPhone && this.whatsapplessStore.isWhatsappless(targetPhone)) {
        const entry = this.whatsapplessStore.get(targetPhone);
        const expiryDate = entry ? new Date(entry.expiresAt).toLocaleDateString() : '30 days';
        const skipMsg = `[WHATSAPPLESS] Skipped: Phone number +${targetPhone} is in the whatsappless list (no WhatsApp account). Saved time by avoiding browser launch. Expiry date: ${expiryDate}.`;
        this.debugLog(`⚡ ${skipMsg}`);
        onProgress(skipMsg);
        return {
          success: false,
          error: skipMsg,
          resultMessage: skipMsg,
        };
      }
    }

    onProgress(`Initializing isolated node runner for ${normPlatform.toUpperCase()}...`);

    const sessionPlatform = normPlatform === 'facebook_reel' ? 'facebook' : normPlatform;
    const sessionFile = path.join(this.storageDir, `${socialAccountId}_${sessionPlatform}_session.json`);
    const storageState = fs.existsSync(sessionFile) ? sessionFile : undefined;
    const useWarmPool = normPlatform === 'whatsapp' && this.keepSessionReady && Boolean(socialAccountId);
    this.activeTaskAccountKey = accountKey || normPlatform;

    try {
      const node = this.registry.getNode(normPlatform);

      if (mediaUrls && mediaUrls.length > 0) {
        onProgress(`Downloading ${mediaUrls.length} media attachment(s)...`);
        for (let i = 0; i < mediaUrls.length; i++) {
          if (abortSignal?.aborted) throw new Error('Task aborted during media download.');
          const localPath = await this.downloadMedia(mediaUrls[i]);
          downloadedFiles.push(localPath);
        }
      }

      const isHeadless = !this.showBrowser;
      const whatsappProfileDir = socialAccountId
        ? path.join(this.storageDir, `profile_${socialAccountId}_whatsapp`)
        : '';

      if (normPlatform === 'whatsapp' && whatsappProfileDir) {
        if (!fs.existsSync(whatsappProfileDir)) {
          fs.mkdirSync(whatsappProfileDir, { recursive: true });
        }

        // Attempt warm standby session reuse if enabled
        if (useWarmPool) {
          const existing = this.warmSessions.get(accountKey);
          if (existing) {
            const healthy = await this.isWarmSessionHealthy(existing, isHeadless);
            if (healthy) {
              warmSession = existing;
              context = existing.context;
              page = existing.page;
              // Close any extra stray tabs beyond index 0
              const extraPages = context.pages().filter((p) => p !== page);
              for (const ep of extraPages) {
                await ep.close().catch(() => {});
              }
              onProgress(`⚡ Reusing warm WhatsApp standby session (task #${existing.taskCount + 1}/${MAX_WARM_TASKS})...`);
            } else {
              onProgress('♻️ Recycling expired/closed warm WhatsApp session...');
              await this.releaseWarmSession(socialAccountId, existing.instanceToken);
            }
          }
        }

        // Launch persistent WhatsApp context if no reusable warm session
        if (!context || !page) {
          if (useWarmPool) {
            await this.evictOldestWarmSessionIfNeeded();
          }
          onProgress(`Launching WhatsApp browser engine (${isHeadless ? 'Silent Background Mode' : 'Visible Inspection Window'})...`);
          const launchOptions: any = {
            headless: isHeadless,
            args: ['--disable-blink-features=AutomationControlled', '--no-sandbox'],
            viewport: { width: 1280, height: 800 },
            permissions: ['clipboard-read', 'clipboard-write'],
          };
          // Strip HeadlessChrome UA in headless mode (WhatsApp Web blocks "HeadlessChrome" UA);
          // in visible mode let the real installed Chrome/Edge send its native User-Agent!
          if (isHeadless) {
            launchOptions.userAgent =
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36';
          }

          const res = await launchPersistentBrowserContext(
            whatsappProfileDir,
            launchOptions,
            (msg) => onProgress(msg)
          );
          context = res.context;
          await context.addInitScript(() => {
            try {
              Object.defineProperty(navigator, 'webdriver', { get: () => false });
            } catch {}
          }).catch(() => {});

          page = context.pages().length > 0 ? context.pages()[0] : await context.newPage();

          if (useWarmPool) {
            const instanceToken = crypto.randomBytes(8).toString('hex');
            warmSession = {
              key: accountKey,
              accountId: socialAccountId,
              context,
              page,
              headless: isHeadless,
              createdAt: Date.now(),
              lastUsedAt: Date.now(),
              taskCount: 0,
              instanceToken,
            };
            this.warmSessions.set(accountKey, warmSession);
            this.notifyWarmState();
            context.on('close', () => {
              const cur = this.warmSessions.get(accountKey);
              if (cur && cur.instanceToken === instanceToken) {
                this.warmSessions.delete(accountKey);
                this.notifyWarmState();
              }
            });
          }
        }
      } else {
        onProgress(`Launching browser engine (${isHeadless ? 'Silent Background Mode' : 'Visible Inspection Window'})...`);
        const res = await launchStandardBrowser(
          {
            headless: isHeadless,
            args: ['--disable-blink-features=AutomationControlled', '--no-sandbox'],
          },
          (msg) => onProgress(msg)
        );
        browser = res.browser;

        const ctxOpts: any = {
          storageState,
          viewport: { width: 1280, height: 800 },
          permissions: ['clipboard-read', 'clipboard-write'],
        };
        if (isHeadless) {
          ctxOpts.userAgent =
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36';
        }
        context = await browser.newContext(ctxOpts);
        page = await context.newPage();
      }

      if (abortSignal?.aborted) {
        throw new Error('Task aborted before node execution.');
      }

      // Delegate directly to the isolated platform node
      const nodeResult = await node.execute({
        jobId,
        content,
        images: downloadedFiles,
        targetUrl,
        socialAccountId,
        context,
        page,
        otaSelectors,
        abortSignal,
        isWarmSession: Boolean(warmSession),
        onProgress,
        requestDriverAction,
      });

      if (normPlatform === 'whatsapp' && socialAccountId && nodeResult.success) {
        this.recordSafetyOutcome(socialAccountId);
      }

      if (!abortSignal?.aborted) {
        await context.storageState({ path: sessionFile }).catch(() => {});
        try { fs.chmodSync(sessionFile, 0o600); } catch {}
      }

      onProgress('Capturing publication proof screenshot...');
      let screenshotBase64 = nodeResult.screenshotBase64;
      if (!screenshotBase64) {
        const screenshotBuffer = await page.screenshot({ type: 'jpeg', quality: 75, fullPage: false });
        screenshotBase64 = `data:image/jpeg;base64,${screenshotBuffer.toString('base64')}`;
      }

      onProgress(`Execution finished successfully for ${normPlatform}!`);
      return {
        success: nodeResult.success,
        screenshotBase64,
        resultMessage: nodeResult.resultMessage || `Post published successfully to ${normPlatform} via Local Isolated Node`,
      };
    } catch (err: any) {
      taskSafetySignal = err?.safetySignal as WhatsAppSafetySignal | undefined;
      if (normPlatform === 'whatsapp' && socialAccountId && taskSafetySignal) {
        this.recordSafetyOutcome(socialAccountId, taskSafetySignal, err.message);
      }
      console.error(`❌ [PlaywrightRunner] Job #${jobId} error:`, err.message);
      this.debugLog(`❌ [FATAL ERROR] Job #${jobId}: ${err.message}`);
      return {
        success: false,
        error: err.message,
      };
    } finally {
      this.activeTaskAccountKey = null;

      if (warmSession) {
        const shouldCloseWarm =
          Boolean(abortSignal?.aborted) ||
          taskSafetySignal === 'banned' ||
          taskSafetySignal === 'logged_out' ||
          !this.keepSessionReady ||
          warmSession.headless !== !this.showBrowser ||
          warmSession.page.isClosed();

        if (shouldCloseWarm) {
          await this.releaseWarmSession(warmSession.accountId, warmSession.instanceToken);
        } else {
          warmSession.taskCount += 1;
          warmSession.lastUsedAt = Date.now();
          this.debugLog(
            `⚡ [WarmPool] Kept WhatsApp standby session ready for ${warmSession.accountId} (${warmSession.taskCount}/${MAX_WARM_TASKS} tasks).`
          );
        }
      } else {
        if (context) await context.close().catch(() => {});
        if (browser) await browser.close().catch(() => {});
      }

      for (const file of downloadedFiles) {
        try {
          if (fs.existsSync(file)) fs.unlinkSync(file);
        } catch {}
      }
    }
  }

  private async downloadMedia(url: string, redirectsLeft = 5): Promise<string> {
    const MAX_BYTES = 25 * 1024 * 1024;
    const REQ_TIMEOUT_MS = 30_000;
    return new Promise((resolve, reject) => {
      let ext = '.jpg';
      try { ext = path.extname(new URL(url).pathname) || '.jpg'; } catch {}
      const tmpPath = path.join(
        os.tmpdir(),
        `quazlink-media-${Date.now()}-${Math.random().toString(36).slice(2, 6)}${ext}`
      );
      const client = url.startsWith('https') ? https : http;

      const cleanupPartial = () => {
        try { if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath); } catch {}
      };

      const req = client.get(url, (res) => {
        const status = res.statusCode ?? 0;
        if (status >= 300 && status < 400 && res.headers.location) {
          res.resume();
          if (redirectsLeft <= 0) {
            reject(new Error('Too many redirects while downloading media.'));
            return;
          }
          const next = new URL(res.headers.location, url).toString();
          this.downloadMedia(next, redirectsLeft - 1).then(resolve, reject);
          return;
        }

        if (status < 200 || status >= 300) {
          res.resume();
          reject(new Error(`Failed to download media: HTTP ${status}`));
          return;
        }

        const file = fs.createWriteStream(tmpPath);
        let downloaded = 0;
        res.on('data', (chunk: Buffer) => {
          downloaded += chunk.length;
          if (downloaded > MAX_BYTES) {
            req.destroy();
            file.destroy();
            cleanupPartial();
            reject(new Error(`Media exceeds the ${Math.round(MAX_BYTES / 1024 / 1024)}MB size cap.`));
          }
        });
        res.pipe(file);
        file.on('finish', () => file.close(() => resolve(tmpPath)));
        file.on('error', (err) => { cleanupPartial(); reject(err); });
      });

      req.on('error', (err) => { cleanupPartial(); reject(err); });
      req.setTimeout(REQ_TIMEOUT_MS, () => {
        req.destroy(new Error(`Media download timed out after ${REQ_TIMEOUT_MS}ms.`));
      });
    });
  }
}
