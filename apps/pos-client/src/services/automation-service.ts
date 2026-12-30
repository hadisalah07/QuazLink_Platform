import * as crypto from 'node:crypto';
import * as https from 'node:https';
import * as http from 'node:http';
import { PosDatabase } from '../database/connection.js';
import { SettingsService } from './settings-service.js';
import { LicensingService } from './licensing-service.js';

export type PosAutomationEventType =
  | 'invoice_whatsapp'
  | 'daily_treasury_report'
  | 'low_stock_alert'
  | 'debt_reminder'
  | 'test_ping';

export interface AutomationConfig {
  enabled: boolean;
  apiUrl: string;
  apiKey: string;
  connectedEmail: string;
  autoInvoiceWhatsapp: boolean;
  lowStockAlert: boolean;
  ownerPhone: string;
}

export interface AutomationStatusResponse {
  configured: boolean;
  enabled: boolean;
  subscriptionActive: boolean;
  plan?: string | null;
  subscriptionExpiresAt?: string | null;
  runnerOnline: boolean;
  whatsappConnected: boolean;
  pendingJobsCloud: number;
  outbox: {
    pending: number;
    sent: number;
    failed: number;
    subscriptionBlocked: number;
  };
  error?: string;
}

export class AutomationService {
  private retryTimer: NodeJS.Timeout | null = null;
  private isFlushing = false;

  constructor(
    private db: PosDatabase,
    private settingsService: SettingsService,
    private licensingService: LicensingService
  ) {
    this.ensureTable();
  }

  private ensureTable(): void {
    try {
      this.db.run(`
        CREATE TABLE IF NOT EXISTS automation_outbox (
          id TEXT PRIMARY KEY,
          idempotency_key TEXT UNIQUE NOT NULL,
          event_type TEXT NOT NULL,
          phone TEXT NOT NULL,
          message TEXT NOT NULL,
          reference TEXT,
          status TEXT NOT NULL DEFAULT 'pending',
          job_id TEXT,
          attempts INTEGER NOT NULL DEFAULT 0,
          last_error TEXT,
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          updated_at TEXT NOT NULL DEFAULT (datetime('now'))
        )
      `);
      this.db.run(
        `CREATE INDEX IF NOT EXISTS idx_automation_outbox_status ON automation_outbox(status, created_at)`
      );
    } catch {
      // Ignore if DB is read-only or initializing
    }
  }

  public getConfig(): AutomationConfig {
    const apiUrl = (
      this.settingsService.getSetting('automation_api_url') ||
      this.settingsService.getSetting('cloud_api_url') ||
      process.env.QUAZLINK_API_URL ||
      'https://api.quazlink.site'
    ).replace(/\/+$/, '');

    const apiKey = String(this.settingsService.getSetting('automation_api_key') || '').trim();
    const connectedEmail = String(this.settingsService.getSetting('automation_connected_email') || '').trim();
    const enabled = String(this.settingsService.getSetting('automation_enabled') || 'false') === 'true';
    const autoInvoiceWhatsapp =
      String(this.settingsService.getSetting('automation_auto_invoice_wa') || 'false') === 'true';
    const lowStockAlert =
      String(this.settingsService.getSetting('automation_low_stock_alert') || 'false') === 'true';
    const ownerPhone = String(this.settingsService.getSetting('automation_owner_phone') || '').trim();

    return {
      enabled,
      apiUrl,
      apiKey,
      connectedEmail,
      autoInvoiceWhatsapp,
      lowStockAlert,
      ownerPhone,
    };
  }

  public startBackgroundFlush(): void {
    if (this.retryTimer) return;
    this.retryTimer = setInterval(() => {
      const cfg = this.getConfig();
      if (cfg.enabled && cfg.apiKey) {
        this.flushOutbox().catch(() => {});
      }
    }, 60_000);
  }

  public stopBackgroundFlush(): void {
    if (this.retryTimer) {
      clearInterval(this.retryTimer);
      this.retryTimer = null;
    }
  }

  public getOutboxSummary(): {
    pending: number;
    sent: number;
    failed: number;
    subscriptionBlocked: number;
  } {
    try {
      const rows = this.db.queryAll<{ status: string; cnt: number }>(
        `SELECT status, COUNT(*) AS cnt FROM automation_outbox GROUP BY status`
      );
      const map: Record<string, number> = {};
      for (const r of rows) {
        map[r.status] = Number(r.cnt || 0);
      }
      return {
        pending: map['pending'] || 0,
        sent: map['sent'] || 0,
        failed: map['failed'] || 0,
        subscriptionBlocked: map['subscription_blocked'] || 0,
      };
    } catch {
      return { pending: 0, sent: 0, failed: 0, subscriptionBlocked: 0 };
    }
  }

  public getRecentOutbox(limit = 20): any[] {
    try {
      return this.db.queryAll<any>(
        `SELECT id, event_type, phone, reference, status, job_id, attempts, last_error, created_at, updated_at
         FROM automation_outbox
         ORDER BY created_at DESC
         LIMIT ?`,
        [limit]
      );
    } catch {
      return [];
    }
  }

  private httpJson(
    method: 'GET' | 'POST',
    fullUrl: string,
    apiKey: string,
    body?: any,
    timeoutMs = 12_000
  ): Promise<{ status: number; data: any }> {
    return new Promise((resolve, reject) => {
      let parsed: URL;
      try {
        parsed = new URL(fullUrl);
      } catch (e) {
        reject(e);
        return;
      }

      const payload = body !== undefined ? JSON.stringify(body) : '';
      const isHttps = parsed.protocol === 'https:';
      const client = isHttps ? https : http;

      const req = client.request(
        {
          hostname: parsed.hostname,
          port: parsed.port || (isHttps ? 443 : 80),
          path: parsed.pathname + parsed.search,
          method,
          timeout: timeoutMs,
          headers: {
            Accept: 'application/json',
            'X-API-Key': apiKey,
            ...(body !== undefined
              ? {
                  'Content-Type': 'application/json',
                  'Content-Length': Buffer.byteLength(payload),
                }
              : {}),
          },
        },
        (res) => {
          let raw = '';
          res.setEncoding('utf8');
          res.on('data', (chunk) => {
            raw += chunk;
          });
          res.on('end', () => {
            let data: any = null;
            try {
              data = raw ? JSON.parse(raw) : {};
            } catch {
              data = { raw };
            }
            resolve({ status: res.statusCode || 0, data });
          });
        }
      );

      req.on('timeout', () => {
        req.destroy(new Error('Request timed out'));
      });
      req.on('error', reject);
      if (body !== undefined) {
        req.write(payload);
      }
      req.end();
    });
  }

  private httpJsonFull(
    method: 'GET' | 'POST',
    fullUrl: string,
    extraHeaders: Record<string, string>,
    body?: any,
    timeoutMs = 15_000
  ): Promise<{ status: number; data: any; headers: http.IncomingHttpHeaders }> {
    return new Promise((resolve, reject) => {
      let parsed: URL;
      try {
        parsed = new URL(fullUrl);
      } catch (e) {
        reject(e);
        return;
      }
      const payload = body !== undefined ? JSON.stringify(body) : '';
      const isHttps = parsed.protocol === 'https:';
      const client = isHttps ? https : http;
      const req = client.request(
        {
          hostname: parsed.hostname,
          port: parsed.port || (isHttps ? 443 : 80),
          path: parsed.pathname + parsed.search,
          method,
          timeout: timeoutMs,
          headers: {
            Accept: 'application/json',
            ...extraHeaders,
            ...(body !== undefined
              ? {
                  'Content-Type': 'application/json',
                  'Content-Length': Buffer.byteLength(payload),
                }
              : {}),
          },
        },
        (res) => {
          let raw = '';
          res.setEncoding('utf8');
          res.on('data', (chunk) => {
            raw += chunk;
          });
          res.on('end', () => {
            let data: any = null;
            try {
              data = raw ? JSON.parse(raw) : {};
            } catch {
              data = { raw };
            }
            resolve({ status: res.statusCode || 0, data, headers: res.headers });
          });
        }
      );
      req.on('timeout', () => req.destroy(new Error('Request timed out')));
      req.on('error', reject);
      if (body !== undefined) req.write(payload);
      req.end();
    });
  }

  /**
   * 1-Click Plug & Play account pairing:
   * Authenticates directly against QuazLink Cloud API, verifies active subscription,
   * retrieves the permanent integration API Key, and saves it locally.
   */
  public async connectWithCredentials(
    email: string,
    password: string
  ): Promise<{ success: boolean; email?: string; apiKeySaved?: boolean; code?: string; error?: string }> {
    const cleanEmail = String(email || '').trim();
    const cleanPass = String(password || '');
    if (!cleanEmail || !cleanPass) {
      return { success: false, error: 'أدخل البريد الإلكتروني وكلمة المرور.' };
    }

    const cfg = this.getConfig();
    try {
      // 1. Login to QuazLink Cloud API
      const loginResp = await this.httpJsonFull(
        'POST',
        `${cfg.apiUrl}/api/auth/login`,
        {},
        { email: cleanEmail, password: cleanPass }
      );

      if (loginResp.status === 401 || loginResp.status === 400) {
        return {
          success: false,
          code: 'INVALID_CREDENTIALS',
          error: loginResp.data?.error || 'البريد الإلكتروني أو كلمة المرور غير صحيحة.',
        };
      }
      if (loginResp.status === 403) {
        return {
          success: false,
          code: loginResp.data?.code || 'VERIFICATION_REQUIRED',
          error: loginResp.data?.error || 'يرجى تأكيد البريد الإلكتروني أولاً من منصة QuazLink.',
        };
      }
      if (loginResp.status < 200 || loginResp.status >= 300) {
        return {
          success: false,
          error: loginResp.data?.error || `تعذر تسجيل الدخول (HTTP ${loginResp.status}).`,
        };
      }

      const authHeaders: Record<string, string> = {};
      if (loginResp.data?.token) {
        authHeaders['Authorization'] = `Bearer ${loginResp.data.token}`;
      }
      const setCookie = loginResp.headers['set-cookie'];
      if (Array.isArray(setCookie) && setCookie.length > 0) {
        authHeaders['Cookie'] = setCookie.map((c) => c.split(';')[0]).join('; ');
      }

      // 2. Fetch permanent API Key (STRICTLY guarded by requireAuth + requireSubscription!)
      const intResp = await this.httpJsonFull(
        'GET',
        `${cfg.apiUrl}/api/integrations/config`,
        authHeaders
      );

      if (intResp.status === 403) {
        return {
          success: false,
          code: 'SUBSCRIPTION_REQUIRED',
          error: 'هذا الحساب لا يملك اشتراك أتمتة فعّال حالياً. يرجى الاشتراك أو التجديد من منصة QuazLink.',
        };
      }
      if (intResp.status < 200 || intResp.status >= 300 || !intResp.data?.apiKey) {
        return {
          success: false,
          error: intResp.data?.error || 'تعذر الحصول على مفتاح الربط من السيرفر.',
        };
      }

      const userEmail = loginResp.data?.user?.email || cleanEmail;
      this.settingsService.setSetting('automation_api_key', String(intResp.data.apiKey));
      this.settingsService.setSetting('automation_connected_email', String(userEmail));
      this.settingsService.setSetting('automation_enabled', 'true');

      return { success: true, email: userEmail, apiKeySaved: true };
    } catch (err: any) {
      return {
        success: false,
        error: `تعذر الاتصال بمنصة QuazLink: ${err?.message || String(err)}`,
      };
    }
  }

  public disconnectAccount(): void {
    this.settingsService.setSetting('automation_api_key', '');
    this.settingsService.setSetting('automation_connected_email', '');
    this.settingsService.setSetting('automation_enabled', 'false');
  }

  public async checkStatus(): Promise<AutomationStatusResponse> {
    const cfg = this.getConfig();
    const outbox = this.getOutboxSummary();

    if (!cfg.apiKey) {
      return {
        configured: false,
        enabled: cfg.enabled,
        subscriptionActive: false,
        runnerOnline: false,
        whatsappConnected: false,
        pendingJobsCloud: 0,
        outbox,
        error: 'أدخل مفتاح الربط (API Key) من صفحة Integrations في منصة QuazLink.',
      };
    }

    try {
      const resp = await this.httpJson(
        'GET',
        `${cfg.apiUrl}/api/integrations/status`,
        cfg.apiKey
      );

      if (resp.status === 401) {
        return {
          configured: true,
          enabled: cfg.enabled,
          subscriptionActive: false,
          runnerOnline: false,
          whatsappConnected: false,
          pendingJobsCloud: 0,
          outbox,
          error: 'مفتاح الربط (API Key) غير صالح.',
        };
      }

      if (resp.status === 403) {
        return {
          configured: true,
          enabled: cfg.enabled,
          subscriptionActive: false,
          runnerOnline: false,
          whatsappConnected: false,
          pendingJobsCloud: 0,
          outbox,
          error:
            resp.data?.error ||
            'الاشتراك غير مفعّل — يتطلب باقة QuazLink مدفوعة لتشغيل الأتمتة السحابية.',
        };
      }

      if (resp.status < 200 || resp.status >= 300) {
        return {
          configured: true,
          enabled: cfg.enabled,
          subscriptionActive: false,
          runnerOnline: false,
          whatsappConnected: false,
          pendingJobsCloud: 0,
          outbox,
          error: resp.data?.error || `HTTP ${resp.status}`,
        };
      }

      return {
        configured: true,
        enabled: cfg.enabled,
        subscriptionActive: Boolean(resp.data?.subscriptionActive),
        plan: resp.data?.plan || null,
        subscriptionExpiresAt: resp.data?.subscriptionExpiresAt || null,
        runnerOnline: Boolean(resp.data?.runnerOnline),
        whatsappConnected: Boolean(resp.data?.whatsappConnected),
        pendingJobsCloud: Number(resp.data?.pendingJobs || 0),
        outbox,
      };
    } catch (err: any) {
      return {
        configured: true,
        enabled: cfg.enabled,
        subscriptionActive: false,
        runnerOnline: false,
        whatsappConnected: false,
        pendingJobsCloud: 0,
        outbox,
        error: `تعذر الاتصال بالمنصة: ${err?.message || String(err)}`,
      };
    }
  }

  public async triggerEvent(params: {
    eventType: PosAutomationEventType;
    phone: string;
    message: string;
    reference?: string;
    idempotencyKey?: string;
    force?: boolean;
  }): Promise<{
    success: boolean;
    queued?: boolean;
    status: string;
    jobId?: string;
    error?: string;
    code?: string;
  }> {
    const cfg = this.getConfig();
    if (!params.force && (!cfg.enabled || !cfg.apiKey)) {
      return {
        success: false,
        status: 'disabled',
        error: 'الربط السحابي للأتمتة غير مفعّل أو بدون API Key.',
      };
    }

    const phone = String(params.phone || '').trim();
    const message = String(params.message || '').trim();
    if (!phone || !message) {
      return {
        success: false,
        status: 'invalid',
        error: 'رقم الهاتف ونص الرسالة مطلوبان.',
      };
    }

    const idempotencyKey =
      params.idempotencyKey ||
      `${params.eventType}:${params.reference || Date.now()}:${crypto.randomBytes(4).toString('hex')}`;

    // Check if already queued/sent
    const existing = this.db.queryOne<{ id: string; status: string; job_id: string | null }>(
      `SELECT id, status, job_id FROM automation_outbox WHERE idempotency_key = ?`,
      [idempotencyKey]
    );
    if (existing && (existing.status === 'sent' || existing.status === 'pending')) {
      if (existing.status === 'sent') {
        return {
          success: true,
          status: 'duplicate',
          jobId: existing.job_id || undefined,
        };
      }
      return this.dispatchOutboxRow(existing.id, cfg);
    }

    const id = crypto.randomUUID();
    this.db.run(
      `INSERT INTO automation_outbox (id, idempotency_key, event_type, phone, message, reference, status, attempts, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, 'pending', 0, datetime('now'), datetime('now'))`,
      [id, idempotencyKey, params.eventType, phone, message, params.reference || null]
    );

    return this.dispatchOutboxRow(id, cfg);
  }

  private async dispatchOutboxRow(
    id: string,
    cfg: AutomationConfig
  ): Promise<{
    success: boolean;
    queued?: boolean;
    status: string;
    jobId?: string;
    error?: string;
    code?: string;
  }> {
    const row = this.db.queryOne<any>(
      `SELECT * FROM automation_outbox WHERE id = ?`,
      [id]
    );
    if (!row) {
      return { success: false, status: 'not_found', error: 'Outbox item not found' };
    }

    const hardwareId = this.licensingService.getLicenseInfo().hardwareId;
    try {
      const resp = await this.httpJson(
        'POST',
        `${cfg.apiUrl}/api/integrations/pos/trigger`,
        cfg.apiKey,
        {
          eventType: row.event_type,
          phone: row.phone,
          message: row.message,
          idempotencyKey: row.idempotency_key,
          reference: row.reference || undefined,
          hardwareId,
        }
      );

      if (resp.status >= 200 && resp.status < 300 && resp.data?.success) {
        this.db.run(
          `UPDATE automation_outbox
           SET status = 'sent', job_id = ?, attempts = attempts + 1, last_error = NULL, updated_at = datetime('now')
           WHERE id = ?`,
          [resp.data.jobId || null, id]
        );
        return {
          success: true,
          status: resp.data.status || 'dispatched',
          jobId: resp.data.jobId,
        };
      }

      // Subscription required or unauthorized — do NOT retry indefinitely!
      if (resp.status === 403 || resp.status === 401) {
        const errText = resp.data?.error || 'Subscription required or invalid API key';
        this.db.run(
          `UPDATE automation_outbox
           SET status = 'subscription_blocked', attempts = attempts + 1, last_error = ?, updated_at = datetime('now')
           WHERE id = ?`,
          [errText, id]
        );
        return {
          success: false,
          status: 'subscription_blocked',
          code: resp.data?.code || (resp.status === 403 ? 'SUBSCRIPTION_REQUIRED' : 'UNAUTHORIZED'),
          error: errText,
        };
      }

      // Permanent 400 validation error (e.g. bad phone / no WhatsApp connected)
      if (resp.status >= 400 && resp.status < 500) {
        const errText = resp.data?.error || resp.data?.message || `HTTP ${resp.status}`;
        this.db.run(
          `UPDATE automation_outbox
           SET status = 'failed', attempts = attempts + 1, last_error = ?, updated_at = datetime('now')
           WHERE id = ?`,
          [errText, id]
        );
        return {
          success: false,
          status: 'failed',
          code: resp.data?.code,
          error: errText,
        };
      }

      // Server error (5xx) — keep pending for retry
      const errText = resp.data?.error || `HTTP ${resp.status}`;
      this.db.run(
        `UPDATE automation_outbox
         SET status = 'pending', attempts = attempts + 1, last_error = ?, updated_at = datetime('now')
         WHERE id = ?`,
        [errText, id]
      );
      return { success: false, queued: true, status: 'pending', error: errText };
    } catch (err: any) {
      // Network offline — keep pending in SQLite outbox until online
      const errText = err?.message || 'Network offline';
      this.db.run(
        `UPDATE automation_outbox
         SET status = 'pending', attempts = attempts + 1, last_error = ?, updated_at = datetime('now')
         WHERE id = ?`,
        [errText, id]
      );
      return { success: false, queued: true, status: 'pending', error: errText };
    }
  }

  public async flushOutbox(): Promise<{ attempted: number; sent: number; failed: number }> {
    if (this.isFlushing) return { attempted: 0, sent: 0, failed: 0 };
    const cfg = this.getConfig();
    if (!cfg.enabled || !cfg.apiKey) {
      return { attempted: 0, sent: 0, failed: 0 };
    }

    this.isFlushing = true;
    let attempted = 0;
    let sent = 0;
    let failed = 0;
    try {
      const pending = this.db.queryAll<{ id: string }>(
        `SELECT id FROM automation_outbox
         WHERE status = 'pending' AND attempts < 10
         ORDER BY created_at ASC
         LIMIT 15`
      );
      for (const row of pending) {
        attempted++;
        const r = await this.dispatchOutboxRow(row.id, cfg);
        if (r.success) sent++;
        else if (r.status === 'subscription_blocked' || r.status === 'failed') {
          failed++;
          // Stop flushing on subscription lock to avoid hammering API
          if (r.status === 'subscription_blocked') break;
        }
      }
    } finally {
      this.isFlushing = false;
    }
    return { attempted, sent, failed };
  }
}
