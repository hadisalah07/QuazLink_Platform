import * as http from 'node:http';
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as os from 'node:os';
import * as crypto from 'node:crypto';
import { URL } from 'node:url';
import { PosDatabase } from '../database/connection.js';
import { ProductService } from '../services/product-service.js';
import { ContactService } from '../services/contact-service.js';
import { InvoiceService } from '../services/invoice-service.js';
import { PurchaseService } from '../services/purchase-service.js';
import { PrinterService } from '../printer/printer-service.js';
import { ReceiptData } from '../printer/types.js';
import { AiAdService } from '../services/ai-ad-service.js';
import { SettingsService } from '../services/settings-service.js';
import { LicensingService } from '../services/licensing-service.js';
import { ShiftService } from '../services/shift-service.js';
import { SyncService } from '../services/sync-service.js';
import { EtaService } from '../services/eta-service.js';
import { PosUpdaterService, CURRENT_VERSION } from '../services/updater-service.js';
import { GoogleDriveService } from '../services/google-drive-service.js';
import { AutomationService } from '../services/automation-service.js';

export interface PosServerOptions {
  port?: number;
  dbPath?: string;
  uiDir?: string;
}

export class PosServer {
  private server: http.Server;
  private port: number;
  private db: PosDatabase;
  private productService: ProductService;
  private contactService: ContactService;
  private invoiceService: InvoiceService;
  private purchaseService: PurchaseService;
  private printerService: PrinterService;
  private aiAdService: AiAdService;
  private settingsService: SettingsService;
  private licensingService: LicensingService;
  private shiftService: ShiftService;
  private syncService: SyncService;
  private etaService: EtaService;
  private updaterService: PosUpdaterService;
  private googleDriveService: GoogleDriveService;
  private automationService: AutomationService;
  private pendingOauthStates = new Map<string, number>();
  private uiDir: string;
  private telemetryTimer: NodeJS.Timeout | null = null;

  constructor(options: PosServerOptions = {}) {
    this.port = options.port || 3030;
    this.db = options.dbPath ? PosDatabase.getInstance(options.dbPath) : PosDatabase.getInstance();
    this.productService = new ProductService(this.db);
    this.contactService = new ContactService(this.db);
    this.invoiceService = new InvoiceService(this.db);
    this.purchaseService = new PurchaseService(this.db);
    this.printerService = new PrinterService({ width: '80mm' });
    this.aiAdService = new AiAdService();
    this.settingsService = new SettingsService(this.db);
    this.licensingService = new LicensingService(this.db);
    this.shiftService = new ShiftService(this.db);
    this.syncService = new SyncService(this.db, this.settingsService, this.licensingService);
    this.etaService = new EtaService(this.db);
    this.googleDriveService = new GoogleDriveService(this.db, this.settingsService, this.syncService);
    this.automationService = new AutomationService(this.db, this.settingsService, this.licensingService);

    // Wire automatic backup hook to Google Drive
    this.syncService.setOnBackupCreated((backup) => {
      const gdriveStatus = this.googleDriveService.getStatus();
      const uploadToDrive = this.settingsService.getSetting('auto_backup_upload_gdrive', 'true') === 'true';
      if (gdriveStatus.connected && (uploadToDrive || gdriveStatus.autoBackup)) {
        this.googleDriveService.uploadBackupToDrive(backup.id).catch((err: any) => {
          console.warn('[GoogleDrive] Auto upload for backup failed:', err?.message || err);
        });
      }
    });

    const platformUrl = this.settingsService.getSetting('platform_url') || process.env.QUAZLINK_PLATFORM_URL || 'https://app.quazlink.site';
    this.updaterService = new PosUpdaterService(CURRENT_VERSION, platformUrl);

    this.uiDir = options.uiDir || path.join(__dirname, '..', 'ui');
    if (!fs.existsSync(this.uiDir)) {
      this.uiDir = path.join(process.cwd(), 'apps', 'pos-client', 'src', 'ui');
    }

    this.server = http.createServer((req, res) => this.handleRequest(req, res));
  }

  public start(): Promise<number> {
    return new Promise((resolve, reject) => {
      this.server.on('error', (err: any) => {
        if (err.code === 'EADDRINUSE') {
          console.warn(`⚠️ [POS Server] Port ${this.port} is busy, attempting port ${this.port + 1}...`);
          this.port++;
          this.server.listen(this.port);
        } else {
          console.error('❌ [POS Server] Listen error:', err);
          reject(err);
        }
      });

      this.server.listen(this.port, () => {
        console.log(`⚡ QuazLink POS Local Server running at http://localhost:${this.port}`);
        this.scheduleTelemetryBeacon();
        resolve(this.port);
      });
    });
  }

  private scheduleTelemetryBeacon(): void {
    const sendBeacon = async () => {
      try {
        const hwId = this.licensingService.getHardwareId();
        const bp = this.db.queryOne<any>('SELECT * FROM business_profile LIMIT 1');
        const specs = this.licensingService.getDetailedHardwareSpecs();
        const username = os.userInfo ? (os.userInfo().username || 'Cashier') : 'Cashier';

        await this.updaterService.sendTelemetryBeacon({
          hardwareId: hwId,
          hostname: os.hostname(),
          username,
          osPlatform: process.platform,
          osRelease: os.release(),
          osArch: os.arch(),
          cpuModel: specs.cpuModel,
          cpuProcessorId: specs.cpuProcessorId,
          cpuCores: specs.cpuCores,
          totalMemoryMB: specs.totalMemoryMB,
          motherboardUuid: specs.motherboardUuid,
          motherboardSerial: specs.motherboardSerial,
          motherboardMfr: specs.motherboardMfr,
          motherboardModel: specs.motherboardModel,
          diskModel: specs.diskModel,
          diskSizeGB: specs.diskSizeGB,
          biosVersion: specs.biosVersion,
          appVersion: this.updaterService.getCurrentVersion(),
          businessName: bp?.business_name || 'Retail Terminal',
          licenseType: bp?.license_type || 'trial',
          licenseKey: bp?.license_key || null,
          rawHardware: specs,
        });
      } catch {}
    };

    // First ping after 2 seconds
    setTimeout(sendBeacon, 2000);

    // Periodic heartbeat every 15 minutes
    this.telemetryTimer = setInterval(sendBeacon, 15 * 60 * 1000);
    if (this.telemetryTimer.unref) this.telemetryTimer.unref();

    // Periodic local runtime heartbeat every 2 minutes to protect against clock manipulation
    setInterval(() => {
      this.licensingService.recordRuntimeHeartbeat();
    }, 2 * 60 * 1000);

    // Background retry flush for pending POS -> Cloud -> Runner automation triggers
    this.automationService.startBackgroundFlush();
  }

  public stop(): Promise<void> {
    if (this.telemetryTimer) {
      clearInterval(this.telemetryTimer);
      this.telemetryTimer = null;
    }
    this.syncService.stopAutoSync();
    this.automationService.stopBackgroundFlush();
    return new Promise((resolve) => {
      this.server.close(() => resolve());
    });
  }

  private async handleRequest(req: http.IncomingMessage, res: http.ServerResponse): Promise<void> {
    // Enable CORS for local integration
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

    if (req.method === 'OPTIONS') {
      res.writeHead(200);
      res.end();
      return;
    }

    const reqUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    const pathname = reqUrl.pathname;

    try {
      // API Routes
      if (pathname.startsWith('/api/')) {
        await this.handleApiRoutes(pathname, reqUrl, req, res);
        return;
      }

      // Static UI Files
      this.serveStatic(pathname, res);
    } catch (err: any) {
      console.error('API Error:', err?.stack || err?.message || err);
      res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ success: false, error: err?.message || 'Internal Server Error' }));
    }
  }

  private async handleApiRoutes(pathname: string, url: URL, req: http.IncomingMessage, res: http.ServerResponse): Promise<void> {
    // 1. GET /api/products
    if (pathname === '/api/products' && req.method === 'GET') {
      const q = url.searchParams.get('q');
      let products = this.productService.getAllProducts();
      if (q) {
        const query = q.toLowerCase();
        products = products.filter(
          (p) =>
            p.name.toLowerCase().includes(query) ||
            (p.barcode && p.barcode.includes(query)) ||
            (p.sku && p.sku.toLowerCase().includes(query))
        );
      }
      this.sendJson(res, { success: true, products });
      return;
    }

    // 2. GET /api/products/barcode/:barcode
    if (pathname.startsWith('/api/products/barcode/') && req.method === 'GET') {
      const barcode = pathname.replace('/api/products/barcode/', '');
      const product = this.productService.getProductByBarcode(barcode);
      if (!product) {
        res.writeHead(404, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: false, error: 'Product not found' }));
        return;
      }
      this.sendJson(res, { success: true, product });
      return;
    }

    // 3. GET /api/products/:id/serials
    if (pathname.match(/^\/api\/products\/[^/]+\/serials$/) && req.method === 'GET') {
      const parts = pathname.split('/');
      const productId = parts[3];
      const serials = this.productService.getAvailableSerials(productId);
      this.sendJson(res, { success: true, serials });
      return;
    }

    // 4. POST /api/invoices/checkout
    if (pathname === '/api/invoices/checkout' && req.method === 'POST') {
      const lic = this.licensingService.getLicenseInfo();
      if (lic.isPaywallLocked) {
        const errorMsg = lic.status === 'clock_tampered'
          ? '⚠️ تم قفل النظام: تم اكتشاف تلاعب في ساعة وتاريخ الويندوز. يرجى ضبط توقيت الجهاز بدقة أو التواصل مع الدعم الفني.'
          : '⚠️ انتهت فترة التجربة المجانية (30 يوماً). يرجى شراء وتفعيل ترخيص معتمد لمواصلة إصدار الفواتير.';
        this.sendJson(res, {
          success: false,
          error: errorMsg,
          isPaywallLocked: true,
          status: lic.status,
          hardwareId: lic.hardwareId,
        }, 403);
        return;
      }
      this.licensingService.recordRuntimeHeartbeat();

      const body = await this.readBody(req);
      const invoice = this.invoiceService.createSaleInvoice(body);

      // Cloud-Triggered Automation: auto-send invoice via WhatsApp Runner if enabled & subscribed
      try {
        const autoCfg = this.automationService.getConfig();
        if (autoCfg.enabled && autoCfg.autoInvoiceWhatsapp && autoCfg.apiKey) {
          let custPhone = body.customerPhone || body.phone || '';
          let custName = body.customerName || 'عميل نقدي';
          if (invoice.contactId) {
            const c = this.contactService.getContactById(invoice.contactId);
            if (c) {
              if (!custPhone && c.phone) custPhone = c.phone;
              if (c.name) custName = c.name;
            }
          }
          if (custPhone && String(custPhone).replace(/\D/g, '').length >= 10) {
            const itemsForMsg = this.invoiceService.getInvoiceItems(invoice.id);
            const storeName =
              body.storeName ||
              this.settingsService.getSetting('store_name') ||
              'QuazLink Store';
            const storePhone =
              body.storePhone ||
              this.settingsService.getSetting('store_phone') ||
              '';
            let msg = `🧾 *فاتورة شراء إلكترونية*\n🏬 *${storeName}*\n━━━━━━━━━━━━━━━━━━━━━\n`;
            msg += `🔢 رقم الفاتورة: *${invoice.invoiceNumber}*\n`;
            msg += `📅 التاريخ: ${new Date(invoice.createdAt).toLocaleString('ar-EG')}\n`;
            msg += `👤 العميل: ${custName}\n\n📦 *الأصناف:*\n`;
            itemsForMsg.forEach((it) => {
              const p = this.productService.getProductById(it.productId);
              msg += `• ${p ? p.name : 'صنف'} × ${it.quantity} = ${it.totalPrice.toFixed(2)} EGP\n`;
            });
            msg += `━━━━━━━━━━━━━━━━━━━━━\n`;
            msg += `💵 الإجمالي: *${invoice.finalAmount.toFixed(2)} EGP*\n`;
            msg += `💰 المدفوع: *${invoice.paidAmount.toFixed(2)} EGP*\n`;
            if (invoice.remainingAmount > 0) {
              msg += `⏳ المتبقي (آجل): *${invoice.remainingAmount.toFixed(2)} EGP*\n`;
            }
            if (storePhone) msg += `\n📞 للاستفسارات: ${storePhone}`;
            msg += `\n✨ شكراً لتعاملكم معنا!`;

            this.automationService
              .triggerEvent({
                eventType: 'invoice_whatsapp',
                phone: String(custPhone),
                message: msg,
                reference: invoice.invoiceNumber,
                idempotencyKey: `invoice_wa:${invoice.id}`,
              })
              .then((r) => {
                if (r.success) {
                  try {
                    this.db.run(
                      "UPDATE invoices SET whatsapp_status = 'sent', updated_at = datetime('now') WHERE id = ?",
                      [invoice.id]
                    );
                  } catch {}
                }
              })
              .catch(() => {});
          }
        }
      } catch {}

      // Auto-trigger thermal print if requested
      let printerResult = null;
      if (body.printReceipt) {
        const items = this.invoiceService.getInvoiceItems(invoice.id);
        const receiptData: ReceiptData = {
          storeName: body.storeName || 'QUAZLINK ELECTRONICS & COMPUTERS',
          storePhone: body.storePhone || '01000000000',
          invoiceNumber: invoice.invoiceNumber,
          dateStr: new Date(invoice.createdAt).toLocaleString('ar-EG'),
          cashierName: body.cashierName || 'Cashier 1',
          currency: 'EGP',
          subtotal: invoice.subtotal,
          discountAmount: invoice.discountAmount,
          taxVat14: invoice.taxVat14,
          finalAmount: invoice.finalAmount,
          paidAmount: invoice.paidAmount,
          remainingAmount: invoice.remainingAmount,
          items: items.map((i) => {
            const prod = this.productService.getProductById(i.productId);
            return {
              name: prod ? prod.name : 'Unknown Item',
              quantity: i.quantity,
              unitPrice: i.unitPrice,
              totalPrice: i.totalPrice,
              serialNumber: i.serialNumber,
            };
          }),
        };

        try {
          printerResult = await this.printerService.printReceipt(receiptData);
        } catch (printErr: any) {
          console.warn('⚠️ [POS Server] Thermal print warning:', printErr?.message || printErr);
          printerResult = { error: printErr?.message || String(printErr) };
        }
      }

      this.sendJson(res, { success: true, invoice, printerResult });
      return;
    }

    // 5. POST /api/invoices/return
    if (pathname === '/api/invoices/return' && req.method === 'POST') {
      const body = await this.readBody(req);
      const returnInvoice = this.invoiceService.createSalesReturn(body);
      this.sendJson(res, { success: true, returnInvoice });
      return;
    }

    // 5b. GET /api/invoices (قائمة فواتير البيع والمرتجعات)
    if (pathname === '/api/invoices' && req.method === 'GET') {
      const type = url.searchParams.get('type');
      const invoices = this.invoiceService.getAllInvoicesWithDetails(200);
      const filtered = type ? invoices.filter((inv) => inv.type === type) : invoices;
      this.sendJson(res, { success: true, invoices: filtered });
      return;
    }

    // 5c. GET /api/invoices/:id (تفاصيل الفاتورة الكاملة مع بنودها)
    if (pathname.match(/^\/api\/invoices\/[^/]+$/) && req.method === 'GET') {
      const id = pathname.replace('/api/invoices/', '');
      const details = this.invoiceService.getInvoiceFullDetails(id);
      if (!details) {
        this.sendJson(res, { success: false, error: 'Invoice not found' }, 404);
        return;
      }
      this.sendJson(res, { success: true, ...details });
      return;
    }

    // 5d. DELETE /api/invoices/:id or POST /api/invoices/:id/delete (حذف الفاتورة نهائياً واسترجاع المخزون)
    if (
      (pathname.match(/^\/api\/invoices\/[^/]+$/) && req.method === 'DELETE') ||
      (pathname.match(/^\/api\/invoices\/[^/]+\/delete$/) && req.method === 'POST')
    ) {
      const id = pathname.replace('/api/invoices/', '').replace('/delete', '');
      if (['checkout', 'return'].includes(id)) {
        this.sendJson(res, { success: false, error: 'Invalid invoice ID' }, 400);
        return;
      }
      const result = this.invoiceService.deleteInvoice(id);
      this.sendJson(res, { ...result });
      return;
    }

    // 5e. PUT /api/invoices/:id or POST /api/invoices/:id/update (تعديل فاتورة مبيعات)
    if (
      (pathname.match(/^\/api\/invoices\/[^/]+$/) && req.method === 'PUT') ||
      (pathname.match(/^\/api\/invoices\/[^/]+\/update$/) && req.method === 'POST')
    ) {
      const id = pathname.replace('/api/invoices/', '').replace('/update', '');
      if (['checkout', 'return'].includes(id)) {
        this.sendJson(res, { success: false, error: 'Invalid invoice ID' }, 400);
        return;
      }
      const body = await this.readBody(req);
      const updated = this.invoiceService.updateSaleInvoice(id, body);
      this.sendJson(res, { success: true, invoice: updated });
      return;
    }


    // 6. POST /api/products (إضافة منتج جديد مع سيريالات اختيارية)
    if (pathname === '/api/products' && req.method === 'POST') {
      const body = await this.readBody(req);
      const product = this.productService.createProduct(body);
      if (body.hasSerial && body.initialSerials && Array.isArray(body.initialSerials)) {
        this.productService.addSerialNumbers(product.id, body.initialSerials, body.warrantyMonths || 12);
      }
      this.sendJson(res, { success: true, product: this.productService.getProductById(product.id) });
      return;
    }

    // 7. PUT / POST /api/products/:id (تعديل منتج)
    if (pathname.match(/^\/api\/products\/[^/]+$/) && (req.method === 'PUT' || req.method === 'POST')) {
      const id = pathname.replace('/api/products/', '');
      const body = await this.readBody(req);
      const updated = this.productService.updateProduct(id, body);
      this.sendJson(res, { success: true, product: updated });
      return;
    }

    // 7.1 DELETE /api/products/:id or POST /api/products/:id/delete (حذف منتج)
    if (
      (pathname.match(/^\/api\/products\/[^/]+$/) && req.method === 'DELETE') ||
      (pathname.match(/^\/api\/products\/[^/]+\/delete$/) && (req.method === 'POST' || req.method === 'DELETE'))
    ) {
      try {
        const id = pathname.replace('/api/products/', '').replace('/delete', '');
        let force = false;
        try {
          const body = await this.readBody(req);
          if (body && body.force) force = true;
        } catch {}

        const result = this.productService.deleteProduct(id, force);
        this.sendJson(res, {
          message: `تم حذف المنتج "${result.productName}" بنجاح`,
          ...result,
        });
      } catch (err: any) {
        const isConstraint = err.message && err.message.includes('حركة فواتير مسجلة');
        this.sendJson(
          res,
          {
            success: false,
            error: err.message,
            canForce: Boolean(isConstraint),
          },
          400
        );
      }
      return;
    }

    // 8. POST /api/products/:id/serials/bulk (إضافة دفعة سيريالات)
    if (pathname.match(/^\/api\/products\/[^/]+\/serials\/bulk$/) && req.method === 'POST') {
      const parts = pathname.split('/');
      const productId = parts[3];
      const body = await this.readBody(req);
      const serials = this.productService.addSerialNumbers(
        productId,
        body.serials || [],
        body.warrantyMonths || 12
      );
      this.sendJson(res, { success: true, count: serials.length, serials });
      return;
    }

    // 9. GET /api/products/:id/movements (كشف حركة صنف)
    if (pathname.match(/^\/api\/products\/[^/]+\/movements$/) && req.method === 'GET') {
      const parts = pathname.split('/');
      const productId = parts[3];
      const movements = this.productService.getProductMovements(productId);
      this.sendJson(res, { success: true, movements });
      return;
    }

    // 10. GET /api/inventory/low-stock (تقرير النواقص)
    if (pathname === '/api/inventory/low-stock' && req.method === 'GET') {
      const lowStock = this.productService.getLowStockProducts();
      this.sendJson(res, { success: true, lowStock });
      return;
    }

    // 11. POST /api/purchases (فاتورة شراء وتوريد)
    if (pathname === '/api/purchases' && req.method === 'POST') {
      const body = await this.readBody(req);
      const invoice = this.purchaseService.createPurchaseInvoice(body);
      this.sendJson(res, { success: true, invoice });
      return;
    }

    // 12. GET /api/purchases (فواتير المشتريات)
    if (pathname === '/api/purchases' && req.method === 'GET') {
      const purchases = this.purchaseService.getAllPurchases(50);
      this.sendJson(res, { success: true, purchases });
      return;
    }

    // 13. GET /api/contacts (عملاء وموردين)
    if (pathname === '/api/contacts' && req.method === 'GET') {
      const phone = url.searchParams.get('phone');
      const type = url.searchParams.get('type') as any;
      if (phone) {
        const contact = this.contactService.getContactByPhone(phone);
        this.sendJson(res, { success: true, contact });
        return;
      }
      const contacts = this.contactService.getAllContacts(type || undefined);
      this.sendJson(res, { success: true, contacts });
      return;
    }

    // 14. POST /api/contacts (تسجيل عميل أو مورد)
    if (pathname === '/api/contacts' && req.method === 'POST') {
      const body = await this.readBody(req);
      const contact = this.contactService.createContact(body);
      this.sendJson(res, { success: true, contact });
      return;
    }

    // 15. GET /api/contacts/:id/statement (كشف حساب تفصيلي)
    if (pathname.match(/^\/api\/contacts\/[^/]+\/statement$/) && req.method === 'GET') {
      const parts = pathname.split('/');
      const contactId = parts[3];
      const statement = this.contactService.getStatementOfAccount(contactId);
      this.sendJson(res, { success: true, statement });
      return;
    }

    // 16. POST /api/payments (سند قبض أو صرف لتسديد الديون)
    if (pathname === '/api/payments' && req.method === 'POST') {
      const body = await this.readBody(req);
      const result = this.contactService.recordPayment(body);
      this.sendJson(res, { success: true, ...result });
      return;
    }

    // 17. POST /api/printer/print-receipt
    if (pathname === '/api/printer/print-receipt' && req.method === 'POST') {
      const body = await this.readBody(req);
      const result = await this.printerService.printReceipt(body);
      this.sendJson(res, { success: true, result });
      return;
    }

    // 18. POST /api/ai/generate-ad (توليد إعلانات تسويقية بالذكاء الاصطناعي)
    if (pathname === '/api/ai/generate-ad' && req.method === 'POST') {
      const body = await this.readBody(req);
      const product = this.productService.getProductById(body.productId);
      if (!product) {
        this.sendJson(res, { success: false, error: 'Product not found' }, 404);
        return;
      }
      const adText = await this.aiAdService.generateAd({
        product,
        preset: body.preset || 'facebook_post',
        storeName: body.storeName,
        storePhone: body.storePhone,
        customPrompt: body.customPrompt,
      });
      this.sendJson(res, { success: true, adText });
      return;
    }

    // 19. POST /api/invoices/:id/whatsapp (تجهيز وإرسال الفاتورة عبر واتساب)
    if (pathname.match(/^\/api\/invoices\/[^/]+\/whatsapp$/) && req.method === 'POST') {
      const parts = pathname.split('/');
      const invoiceId = parts[3];
      const body = await this.readBody(req);
      const invoice = this.invoiceService.getInvoiceById(invoiceId);
      if (!invoice) {
        this.sendJson(res, { success: false, error: 'Invoice not found' }, 404);
        return;
      }
      const items = this.invoiceService.getInvoiceItems(invoiceId);
      let customerPhone = body.phone;
      let customerName = 'عميل نقدي';
      if (invoice.contactId) {
        const contact = this.contactService.getContactById(invoice.contactId);
        if (contact) {
          if (!customerPhone && contact.phone) customerPhone = contact.phone;
          customerName = contact.name;
        }
      }

      const storeName = body.storeName || 'كويزلينك ستور للإلكترونيات والكمبيوتر';
      const storePhone = body.storePhone || '01000000000';
      let text = `🧾 *فاتورة شراء إلكترونية معتمدة*\n`;
      text += `🏬 *${storeName}*\n`;
      text += `━━━━━━━━━━━━━━━━━━━━━\n`;
      text += `🔢 رقم الفاتورة: *${invoice.invoiceNumber}*\n`;
      text += `📅 التاريخ: ${new Date(invoice.createdAt).toLocaleString('ar-EG')}\n`;
      text += `👤 العميل: ${customerName}\n\n`;
      text += `📦 *بيان الأصناف والضمان:*\n`;
      items.forEach((item) => {
        const prod = this.productService.getProductById(item.productId);
        const prodName = prod ? prod.name : 'صنف';
        text += `• ${prodName} × ${item.quantity} = ${item.totalPrice.toFixed(2)} EGP\n`;
        if (item.serialNumber) {
          text += `  └ 🔑 سـيـريـال الضمان: *${item.serialNumber}*\n`;
        }
      });
      text += `━━━━━━━━━━━━━━━━━━━━━\n`;
      text += `💵 الإجمالي: *${invoice.finalAmount.toFixed(2)} EGP*\n`;
      text += `💰 المدفوع: *${invoice.paidAmount.toFixed(2)} EGP*\n`;
      if (invoice.remainingAmount > 0) {
        text += `⏳ المتبقي (آجل): *${invoice.remainingAmount.toFixed(2)} EGP*\n`;
      }
      text += `\n✨ شكراً لثقتكم بنا وبمنتجاتنا!\n📞 للاستفسارات والدعم الفني: ${storePhone}`;

      let normPhone = customerPhone ? customerPhone.replace(/\D/g, '') : '';
      if (normPhone.startsWith('01') && normPhone.length === 11) {
        normPhone = '2' + normPhone;
      }
      const whatsappUrl = normPhone
        ? `https://wa.me/${normPhone}?text=${encodeURIComponent(text)}`
        : `https://wa.me/?text=${encodeURIComponent(text)}`;

      // Prefer Cloud-Triggered Automation Runner when enabled; fall back cleanly to manual wa.me link
      let cloudRelay: any = null;
      const autoCfg = this.automationService.getConfig();
      if (autoCfg.enabled && autoCfg.apiKey && customerPhone && !body.manualOnly) {
        cloudRelay = await this.automationService.triggerEvent({
          eventType: 'invoice_whatsapp',
          phone: String(customerPhone),
          message: text,
          reference: invoice.invoiceNumber,
          idempotencyKey: `invoice_wa:${invoiceId}:${Date.now()}`,
        });
      }

      try {
        this.db.run("UPDATE invoices SET whatsapp_status = 'sent', updated_at = datetime('now') WHERE id = ?", [invoiceId]);
      } catch (e) {}

      this.sendJson(res, {
        success: true,
        whatsappUrl,
        invoiceText: text,
        customerPhone,
        cloudRelay,
      });
      return;
    }

    // 19b. GET /api/automation/status (حالة الربط السحابي مع QuazLink Automation Runner)
    if (pathname === '/api/automation/status' && req.method === 'GET') {
      const cfg = this.automationService.getConfig();
      const status = await this.automationService.checkStatus();
      const recent = this.automationService.getRecentOutbox(12);
      this.sendJson(res, {
        success: true,
        config: {
          enabled: cfg.enabled,
          apiUrl: cfg.apiUrl,
          hasApiKey: Boolean(cfg.apiKey),
          connectedEmail: cfg.connectedEmail,
          autoInvoiceWhatsapp: cfg.autoInvoiceWhatsapp,
          lowStockAlert: cfg.lowStockAlert,
          ownerPhone: cfg.ownerPhone,
        },
        status,
        recent,
      });
      return;
    }

    // 19b-connect. POST /api/automation/connect (ربط الحساب بضغطة واحدة عبر السيرفر)
    if (pathname === '/api/automation/connect' && req.method === 'POST') {
      const body = await this.readBody(req);
      const result = await this.automationService.connectWithCredentials(body.email, body.password);
      this.sendJson(res, result, result.success ? 200 : result.code === 'SUBSCRIPTION_REQUIRED' ? 403 : 400);
      return;
    }

    // 19b-disconnect. POST /api/automation/disconnect (فصل حساب QuazLink)
    if (pathname === '/api/automation/disconnect' && req.method === 'POST') {
      this.automationService.disconnectAccount();
      this.sendJson(res, { success: true });
      return;
    }

    // 19b-oauth-start. POST /api/automation/browser-auth/start (فتح المتصفح لتسجيل الدخول والربط التلقائي)
    if (pathname === '/api/automation/browser-auth/start' && req.method === 'POST') {
      const state = crypto.randomBytes(24).toString('hex');
      const now = Date.now();
      // Cleanup expired states
      for (const [k, exp] of this.pendingOauthStates.entries()) {
        if (exp < now) this.pendingOauthStates.delete(k);
      }
      this.pendingOauthStates.set(state, now + 5 * 60 * 1000);

      const webBase = (
        this.settingsService.getSetting('platform_url') ||
        process.env.QUAZLINK_PLATFORM_URL ||
        'https://app.quazlink.site'
      ).replace(/\/+$/, '');
      const callbackUrl = `http://127.0.0.1:${this.port}/api/automation/oauth-callback`;
      const authUrl = `${webBase}/pos-connect?callback=${encodeURIComponent(callbackUrl)}&state=${encodeURIComponent(state)}`;

      // Open default OS browser safely (NEVER use cmd.exe /c start with URLs containing '&'!)
      let openedByServer = false;
      try {
        const electron = await import('electron').catch(() => null);
        if (electron?.shell?.openExternal) {
          await electron.shell.openExternal(authUrl);
          openedByServer = true;
        }
      } catch {}

      if (!openedByServer) {
        try {
          const { execFile } = await import('node:child_process');
          if (process.platform === 'win32') {
            // rundll32 FileProtocolHandler invokes Windows ShellExecute directly with zero '&' escaping bugs
            execFile('rundll32.exe', ['url.dll,FileProtocolHandler', authUrl], { windowsHide: true }, () => {});
            openedByServer = true;
          } else if (process.platform === 'darwin') {
            execFile('open', [authUrl], () => {});
            openedByServer = true;
          } else {
            execFile('xdg-open', [authUrl], () => {});
            openedByServer = true;
          }
        } catch {}
      }

      this.sendJson(res, { success: true, authUrl, state, openedByServer });
      return;
    }

    // 19b-oauth-callback. GET /api/automation/oauth-callback (استقبال التوثيق من المتصفح وربط الحساب تلقائياً)
    if (pathname === '/api/automation/oauth-callback' && req.method === 'GET') {
      const state = String(url.searchParams.get('state') || '').trim();
      const apiKey = String(url.searchParams.get('apiKey') || '').trim();
      const email = String(url.searchParams.get('email') || '').trim();

      const exp = this.pendingOauthStates.get(state);
      this.pendingOauthStates.delete(state);

      const renderResultPage = (ok: boolean, title: string, desc: string) => {
        const color = ok ? '#34d399' : '#f87171';
        const icon = ok ? '✅' : '⚠️';
        const html = `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>${title}</title>
<style>body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#060b14;color:#f8fafc;font-family:system-ui,-apple-system,sans-serif;padding:20px}
.card{max-width:440px;width:100%;background:rgba(15,23,42,.95);border:1px solid ${ok ? 'rgba(16,185,129,.45)' : 'rgba(239,68,68,.45)'};border-radius:18px;padding:28px;text-align:center;box-shadow:0 24px 60px rgba(0,0,0,.6)}
.icon{font-size:44px;margin-bottom:10px}h1{margin:0 0 10px;font-size:1.3rem;color:${color}}p{margin:0;color:#cbd5e1;line-height:1.6;font-size:.92rem}
.hint{margin-top:16px;font-size:.78rem;color:#94a3b8}</style></head>
<body><div class="card"><div class="icon">${icon}</div><h1>${title}</h1><p>${desc}</p><div class="hint">يمكنك إغلاق هذه الصفحة الآن والعودة إلى برنامج QuazLink POS.</div></div></body></html>`;
        res.writeHead(ok ? 200 : 400, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(html);
      };

      if (!state || !exp || exp < Date.now() || !apiKey) {
        renderResultPage(
          false,
          'انتهت صلاحية جلسة الربط',
          'الرابط غير صالح أو انتهت مدته (5 دقائق). يرجى الضغط على زر الربط من داخل برنامج QuazLink POS مرة أخرى.'
        );
        return;
      }

      // Save temporarily, then strictly verify against QuazLink Cloud API (Zero blind local trust!)
      this.settingsService.setSetting('automation_api_key', apiKey);
      this.settingsService.setSetting('automation_connected_email', email || 'QuazLink Account');
      this.settingsService.setSetting('automation_enabled', 'true');

      const verify = await this.automationService.checkStatus();
      if (!verify.subscriptionActive) {
        this.automationService.disconnectAccount();
        renderResultPage(
          false,
          'الاشتراك غير مفعّل',
          verify.error || 'هذا الحساب لا يملك اشتراك أتمتة نشط. يرجى الاشتراك أو التجديد من منصة QuazLink.'
        );
        return;
      }

      renderResultPage(
        true,
        'تم الربط بنجاح!',
        `تم ربط برنامج QuazLink POS بحسابك <strong>${email || ''}</strong> وتفعيل الأتمتة السحابية تلقائياً.`
      );
      return;
    }

    // 19c. POST /api/automation/trigger (إرسال حدث أتمتة يدوي أو تجريبي عبر السحابة)
    if (pathname === '/api/automation/trigger' && req.method === 'POST') {
      const body = await this.readBody(req);
      const cfg = this.automationService.getConfig();
      const phone = String(body.phone || cfg.ownerPhone || '').trim();
      const eventType = body.eventType || 'test_ping';
      const message =
        String(body.message || '').trim() ||
        `✅ *اختبار ربط ناجح!*\nتم ربط QuazLink POS مع QuazLink Automation Runner بنجاح.\n🕒 ${new Date().toLocaleString('ar-EG')}`;
      const result = await this.automationService.triggerEvent({
        eventType,
        phone,
        message,
        reference: body.reference || `manual_${Date.now()}`,
        force: Boolean(body.force),
      });
      this.sendJson(res, result, result.success ? 200 : result.status === 'subscription_blocked' ? 403 : 400);
      return;
    }

    // 19d. POST /api/automation/flush (إعادة إرسال الحركات المعلقة في طابور Outbox)
    if (pathname === '/api/automation/flush' && req.method === 'POST') {
      const result = await this.automationService.flushOutbox();
      this.sendJson(res, { success: true, ...result });
      return;
    }

    // 19e. POST /api/automation/treasury-report (إرسال ملخص الخزنة والدرج اليومي لصاحب المحل عبر واتساب)
    if (pathname === '/api/automation/treasury-report' && req.method === 'POST') {
      try {
        const body = await this.readBody(req);
        const cfg = this.automationService.getConfig();
        const phone = String(body.phone || cfg.ownerPhone || '').trim();
        if (!phone) {
          this.sendJson(res, { success: false, error: 'أدخل رقم واتساب صاحب المحل أولاً في إعدادات الربط.' }, 400);
          return;
        }
        const now = new Date();
        const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
        const isToday = (iso: string | null | undefined) => {
          if (!iso) return false;
          const d = new Date(iso);
          if (!isNaN(d.getTime())) {
            const ls = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
            if (ls === today) return true;
          }
          return String(iso).slice(0, 10) === today;
        };

        const activeShift = this.shiftService.getCurrentShift();
        const opening =
          activeShift && activeShift.openedAt && isToday(activeShift.openedAt)
            ? Number(activeShift.openingAmount || 0)
            : 0;
        const invRows = this.db.queryAll<any>(
          `SELECT type, payment_method, paid_amount, remaining_amount, created_at FROM invoices`
        );
        const expRows = this.db.queryAll<any>(
          `SELECT amount, created_at FROM petty_expenses`
        );
        let salesCash = 0,
          saleReturns = 0,
          purchasesCash = 0,
          electronic = 0,
          credit = 0,
          expenses = 0;
        for (const r of invRows) {
          if (!isToday(r.created_at)) continue;
          const m = String(r.payment_method || 'cash').toLowerCase();
          const isCash = m === 'cash' || m === 'partial' || m === '';
          const paid = Number(r.paid_amount || 0);
          const rem = Number(r.remaining_amount || 0);
          if (r.type === 'sale') {
            credit += rem;
            if (isCash) salesCash += paid;
            else electronic += paid;
          } else if (r.type === 'sale_return' && isCash) {
            saleReturns += paid;
          } else if (r.type === 'purchase' && isCash) {
            purchasesCash += paid;
          }
        }
        for (const e of expRows) {
          if (isToday(e.created_at)) expenses += Number(e.amount || 0);
        }
        const totalIn = salesCash;
        const totalOut = saleReturns + purchasesCash + expenses;
        const expected = opening + totalIn - totalOut;
        const storeName = this.settingsService.getSetting('store_name') || 'QuazLink POS';

        let msg = `🏦 *تقرير الخزنة والدرج اليومي*\n🏬 *${storeName}*\n📅 التاريخ: ${today}\n━━━━━━━━━━━━━━━━━━━━━\n`;
        msg += `💰 *المتوقع في الدرج (نقداً): ${expected.toFixed(2)} EGP*\n`;
        msg += `• الرصيد الافتتاحي: ${opening.toFixed(2)} EGP\n`;
        msg += `• مبيعات كاش (+): ${salesCash.toFixed(2)} EGP\n`;
        msg += `• مرتجعات بيع (−): ${saleReturns.toFixed(2)} EGP\n`;
        msg += `• مشتريات كاش (−): ${purchasesCash.toFixed(2)} EGP\n`;
        msg += `• مصروفات نثرية (−): ${expenses.toFixed(2)} EGP\n`;
        msg += `━━━━━━━━━━━━━━━━━━━━━\n`;
        msg += `💳 إلكتروني / فيزا (خارج الدرج): ${electronic.toFixed(2)} EGP\n`;
        msg += `⏳ متبقي آجل (لم يُحصَّل): ${credit.toFixed(2)} EGP\n`;
        msg += `\n🕒 ${new Date().toLocaleTimeString('ar-EG')}`;

        const result = await this.automationService.triggerEvent({
          eventType: 'daily_treasury_report',
          phone,
          message: msg,
          reference: `treasury_${today}`,
          force: true,
        });
        this.sendJson(res, result, result.success ? 200 : result.status === 'subscription_blocked' ? 403 : 400);
      } catch (err: any) {
        this.sendJson(res, { success: false, error: err.message }, 500);
      }
      return;
    }

    // 20. GET /api/settings (إعدادات النظام والموديولات)
    if (pathname === '/api/settings' && req.method === 'GET') {
      const settings = this.settingsService.getAllSettings();
      this.sendJson(res, { success: true, settings });
      return;
    }

    // 21. POST /api/settings (تحديث إعدادات النظام)
    if (pathname === '/api/settings' && req.method === 'POST') {
      const body = await this.readBody(req);
      const settings = this.settingsService.updateMultipleSettings(body);
      this.sendJson(res, { success: true, settings });
      return;
    }

    // 22. GET /api/license (بصمة العتاد وحالة الترخيص)
    if (pathname === '/api/license' && req.method === 'GET') {
      const license = this.licensingService.getLicenseInfo();
      this.sendJson(res, { success: true, license });
      return;
    }

    // 23. POST /api/license/activate (تفعيل مفتاح ترخيص)
    if (pathname === '/api/license/activate' && req.method === 'POST') {
      const body = await this.readBody(req);
      const result = this.licensingService.activateLicense(body.key || '');
      this.sendJson(res, result, result.success ? 200 : 400);
      return;
    }

    // 24. GET /api/shifts/current (الوردية النشطة وملخص الخزينة اللحظي)
    if (pathname === '/api/shifts/current' && req.method === 'GET') {
      const shift = this.shiftService.getCurrentShift();
      if (!shift) {
        this.sendJson(res, { success: true, hasActiveShift: false, shift: null });
        return;
      }
      const summary = this.shiftService.getShiftSummary(shift.id);
      this.sendJson(res, { success: true, hasActiveShift: true, shift, summary });
      return;
    }

    // 25. POST /api/shifts/open (فتح وردية جديدة)
    if (pathname === '/api/shifts/open' && req.method === 'POST') {
      const body = await this.readBody(req);
      try {
        const shift = this.shiftService.openShift(body);
        this.sendJson(res, { success: true, shift });
      } catch (err: any) {
        this.sendJson(res, { success: false, error: err.message }, 400);
      }
      return;
    }

    // 26. POST /api/shifts/expense (تسجيل مصروف نثري)
    if (pathname === '/api/shifts/expense' && req.method === 'POST') {
      const body = await this.readBody(req);
      try {
        const expense = this.shiftService.recordPettyExpense(body);
        this.sendJson(res, { success: true, expense });
      } catch (err: any) {
        this.sendJson(res, { success: false, error: err.message }, 400);
      }
      return;
    }

    // 27. POST /api/shifts/close (تقفيل الوردية والخزينة وإصدار Z-Report)
    if (pathname === '/api/shifts/close' && req.method === 'POST') {
      const body = await this.readBody(req);
      try {
        const result = this.shiftService.closeShift(body);
        // Automatic backup upon closing shift
        this.syncService.createBackup({
          type: 'local',
          notes: `نسخة احتياطية تلقائية عند إغلاق الوردية (#${result?.shift?.shiftNumber || ''})`,
        }).catch((e: any) => console.warn('Auto backup on shift close failed:', e?.message));
        this.sendJson(res, { success: true, ...result });
      } catch (err: any) {
        this.sendJson(res, { success: false, error: err.message }, 400);
      }
      return;
    }

    // 28. GET /api/shifts (سجل الورديات السابقة)
    if (pathname === '/api/shifts' && req.method === 'GET') {
      const shifts = this.shiftService.getAllShifts(50);
      this.sendJson(res, { success: true, shifts });
      return;
    }

    // 29. GET /api/shifts/:id/summary
    if (pathname.match(/^\/api\/shifts\/[^/]+\/summary$/) && req.method === 'GET') {
      const parts = pathname.split('/');
      const shiftId = parts[3];
      try {
        const summary = this.shiftService.getShiftSummary(shiftId);
        const shift = this.shiftService.getShiftById(shiftId);
        const zReportText = this.shiftService.formatZReportText(shift, summary);
        this.sendJson(res, { success: true, shift, summary, zReportText });
      } catch (err: any) {
        this.sendJson(res, { success: false, error: err.message }, 404);
      }
      return;
    }

    // 29b. GET /api/treasury?date=YYYY-MM-DD&scope=today|shift|all (الخزنة وحركة الدرج اليومية الفعلية)
    if (pathname === '/api/treasury' && req.method === 'GET') {
      try {
        const scope = String(url.searchParams.get('scope') || 'today').toLowerCase();
        const now = new Date();
        const defaultDate = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
        const dateParam = String(url.searchParams.get('date') || defaultDate).trim();
        const fromDate = String(url.searchParams.get('fromDate') || dateParam).trim();
        const toDate = String(url.searchParams.get('toDate') || fromDate).trim();
        const includeCarried = String(url.searchParams.get('includeCarried') || 'false') === 'true';

        const toLocalDateStr = (isoStr: string | null | undefined): string => {
          if (!isoStr) return '';
          const d = new Date(isoStr);
          if (!isNaN(d.getTime())) {
            return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
          }
          return String(isoStr).slice(0, 10);
        };

        const activeShift = this.shiftService.getCurrentShift();
        let openingBalance = 0;
        let shiftFilterStart: string | null = null;

        if (scope === 'shift' && activeShift) {
          openingBalance = Number(activeShift.openingAmount || 0);
          shiftFilterStart = activeShift.openedAt || null;
        } else if (scope === 'today' && activeShift && activeShift.openedAt && toLocalDateStr(activeShift.openedAt) === fromDate) {
          openingBalance = Number(activeShift.openingAmount || 0);
        }

        const inScope = (isoStr: string | null | undefined): boolean => {
          if (scope === 'all') return true;
          if (!isoStr) return false;
          if (scope === 'shift') {
            if (!shiftFilterStart) return toLocalDateStr(isoStr) === fromDate;
            return new Date(isoStr).getTime() >= new Date(shiftFilterStart).getTime();
          }
          const ds = toLocalDateStr(isoStr);
          if (!ds) return false;
          return ds >= fromDate && ds <= toDate;
        };

        const isBeforeScope = (isoStr: string | null | undefined): boolean => {
          if (scope === 'all' || !isoStr) return false;
          if (scope === 'shift' && shiftFilterStart) {
            return new Date(isoStr).getTime() < new Date(shiftFilterStart).getTime();
          }
          const ds = toLocalDateStr(isoStr);
          return Boolean(ds) && ds < fromDate;
        };

        // 1. Load invoices with contact names
        const invRows = this.db.queryAll<any>(`
          SELECT i.id, i.invoice_number, i.type, i.payment_method, i.final_amount, i.paid_amount, i.remaining_amount, i.notes, i.created_at,
                 c.name AS contact_name
          FROM invoices i
          LEFT JOIN contacts c ON c.id = i.contact_id
          ORDER BY i.created_at DESC
        `);

        // 2. Load standalone payments + tagged [سند خزنة] vouchers (avoiding double-counting checkout rows)
        const payRows = this.db.queryAll<any>(`
          SELECT p.id, p.invoice_id, p.amount, p.type, p.method, p.notes, p.created_at,
                 c.name AS contact_name,
                 i.invoice_number AS invoice_number
          FROM payments p
          LEFT JOIN contacts c ON c.id = p.contact_id
          LEFT JOIN invoices i ON i.id = p.invoice_id
          WHERE p.invoice_id IS NULL OR p.invoice_id = '' OR p.notes LIKE '%[سند خزنة]%'
          ORDER BY p.created_at DESC
        `);

        // Map sum of linked [سند خزنة] vouchers per invoice_id so each invoice shows ONLY its original checkout cash
        const voucherSumByInvoice = new Map<string, number>();
        for (const p of payRows) {
          if (p.invoice_id && String(p.notes || '').includes('[سند خزنة]')) {
            const prev = voucherSumByInvoice.get(p.invoice_id) || 0;
            voucherSumByInvoice.set(p.invoice_id, prev + Math.abs(Number(p.amount || 0)));
          }
        }

        // 3. Load petty expenses
        const expRows = this.db.queryAll<any>(`
          SELECT id, shift_id, category, amount, reason, recorded_by, created_at
          FROM petty_expenses
          ORDER BY created_at DESC
        `);

        let totalSalesCash = 0;
        let totalPaymentsInCash = 0;
        let totalPurchaseReturnsCash = 0;
        let totalSaleReturnsCash = 0;
        let totalPurchasesCash = 0;
        let totalPaymentsOutCash = 0;
        let totalExpenses = 0;
        let totalElectronic = 0;
        let totalCreditPending = 0;

        // Compute carried-forward balance strictly before the selected range (all payment methods included in Treasury)
        let carriedIn = 0;
        let carriedOut = 0;
        if (includeCarried && scope !== 'all') {
          for (const inv of invRows) {
            if (!isBeforeScope(inv.created_at)) continue;
            const totalPaidOnInv = Math.abs(Number(inv.paid_amount || 0));
            const laterVouchers = voucherSumByInvoice.get(inv.id) || 0;
            const paid = Math.max(0, totalPaidOnInv - laterVouchers);
            if (paid <= 0) continue;
            if (inv.type === 'sale' || inv.type === 'purchase_return') carriedIn += paid;
            else if (inv.type === 'sale_return' || inv.type === 'purchase') carriedOut += paid;
          }
          for (const p of payRows) {
            if (!isBeforeScope(p.created_at)) continue;
            const amt = Math.abs(Number(p.amount || 0));
            if (amt > 0) {
              if (p.type === 'receipt') carriedIn += amt;
              else if (p.type === 'payment') carriedOut += amt;
            }
          }
          for (const ex of expRows) {
            if (!isBeforeScope(ex.created_at)) continue;
            carriedOut += Math.abs(Number(ex.amount || 0));
          }
        }
        const carriedBalance = carriedIn - carriedOut;

        const transactions: Array<{
          id: string;
          time: string;
          type: string;
          typeLabel: string;
          direction: 'in' | 'out' | 'card';
          reference: string;
          partyName: string;
          method: string;
          amount: number;
          remainingAmount?: number;
          notes: string;
        }> = [];

        for (const inv of invRows) {
          if (!inScope(inv.created_at)) continue;
          const totalPaidOnInv = Math.abs(Number(inv.paid_amount || 0));
          const laterVouchers = voucherSumByInvoice.get(inv.id) || 0;
          const paid = Math.max(0, totalPaidOnInv - laterVouchers);
          const rem = Math.max(0, Number(inv.remaining_amount || 0));
          const method = String(inv.payment_method || 'cash').toLowerCase();
          const isCash = method === 'cash' || method === 'partial' || method === '';
          const party = inv.contact_name || (inv.type === 'purchase' || inv.type === 'purchase_return' ? 'مورد عام' : 'عميل نقدي');

          if (inv.type === 'sale') {
            totalCreditPending += rem;
            if (paid > 0) {
              if (isCash) {
                totalSalesCash += paid;
                transactions.push({
                  id: `inv_${inv.id}`,
                  time: inv.created_at,
                  type: 'sale',
                  typeLabel: 'مبيعات نقدية',
                  direction: 'in',
                  reference: inv.invoice_number,
                  partyName: party,
                  method: method || 'cash',
                  amount: paid,
                  remainingAmount: rem > 0 ? rem : 0,
                  notes: inv.notes || '',
                });
              } else {
                totalElectronic += paid;
                transactions.push({
                  id: `inv_${inv.id}`,
                  time: inv.created_at,
                  type: 'sale_card',
                  typeLabel: 'مبيعات إلكترونية',
                  direction: 'card',
                  reference: inv.invoice_number,
                  partyName: party,
                  method,
                  amount: paid,
                  remainingAmount: rem > 0 ? rem : 0,
                  notes: inv.notes || '',
                });
              }
            }
          } else if (inv.type === 'sale_return') {
            if (paid > 0) {
              if (isCash) {
                totalSaleReturnsCash += paid;
                transactions.push({
                  id: `inv_${inv.id}`,
                  time: inv.created_at,
                  type: 'sale_return',
                  typeLabel: 'مرتجع بيع (خارج)',
                  direction: 'out',
                  reference: inv.invoice_number,
                  partyName: party,
                  method: method || 'cash',
                  amount: paid,
                  remainingAmount: rem > 0 ? rem : 0,
                  notes: inv.notes || '',
                });
              } else {
                transactions.push({
                  id: `inv_${inv.id}`,
                  time: inv.created_at,
                  type: 'sale_return_card',
                  typeLabel: 'مرتجع إلكتروني',
                  direction: 'card',
                  reference: inv.invoice_number,
                  partyName: party,
                  method,
                  amount: -paid,
                  notes: inv.notes || '',
                });
              }
            }
          } else if (inv.type === 'purchase') {
            if (paid > 0 && isCash) {
              totalPurchasesCash += paid;
              transactions.push({
                id: `inv_${inv.id}`,
                time: inv.created_at,
                type: 'purchase',
                typeLabel: 'مشتريات نقدية (خارج)',
                direction: 'out',
                reference: inv.invoice_number,
                partyName: party,
                method: method || 'cash',
                amount: paid,
                notes: inv.notes || '',
              });
            }
          } else if (inv.type === 'purchase_return') {
            if (paid > 0 && isCash) {
              totalPurchaseReturnsCash += paid;
              transactions.push({
                id: `inv_${inv.id}`,
                time: inv.created_at,
                type: 'purchase_return',
                typeLabel: 'مرتجع شراء (داخل)',
                direction: 'in',
                reference: inv.invoice_number,
                partyName: party,
                method: method || 'cash',
                amount: paid,
                notes: inv.notes || '',
              });
            }
          }
        }

        for (const p of payRows) {
          if (!inScope(p.created_at)) continue;
          const amt = Math.abs(Number(p.amount || 0));
          if (amt <= 0) continue;
          const method = String(p.method || 'cash').toLowerCase();
          const isCash = method === 'cash' || method === '';
          const party = p.contact_name || 'طرف خارجي';

          const refLabel = p.invoice_number
            ? p.invoice_number
            : `${p.type === 'receipt' ? 'REC' : 'PAY'}-${String(p.id).slice(0, 6).toUpperCase()}`;
          const cleanNote = String(p.notes || '').replace(/\[سند خزنة\]\s*/g, '').trim();
          const finalNote = p.invoice_number
            ? (cleanNote ? `فاتورة ${p.invoice_number} — ${cleanNote}` : `فاتورة ${p.invoice_number}`)
            : cleanNote;

          if (p.type === 'receipt') {
            totalPaymentsInCash += amt;
            if (!isCash) totalElectronic += amt;
            transactions.push({
              id: `pay_${p.id}`,
              time: p.created_at,
              type: 'receipt',
              typeLabel: 'سند دفع عميل',
              direction: 'in',
              reference: refLabel,
              partyName: party,
              method: method || 'cash',
              amount: amt,
              notes: finalNote,
            });
          } else if (p.type === 'payment') {
            totalPaymentsOutCash += amt;
            if (!isCash) totalElectronic += amt;
            transactions.push({
              id: `pay_${p.id}`,
              time: p.created_at,
              type: 'payment',
              typeLabel: 'دفعة مورد',
              direction: 'out',
              reference: refLabel,
              partyName: party,
              method: method || 'cash',
              amount: amt,
              notes: finalNote,
            });
          }
        }

        for (const ex of expRows) {
          if (!inScope(ex.created_at)) continue;
          const amt = Math.abs(Number(ex.amount || 0));
          if (amt <= 0) continue;
          totalExpenses += amt;
          transactions.push({
            id: `exp_${ex.id}`,
            time: ex.created_at,
            type: 'expense',
            typeLabel: `مصروف (${ex.category || 'نثريات'})`,
            direction: 'out',
            reference: `EXP-${String(ex.id).slice(0, 6).toUpperCase()}`,
            partyName: ex.recorded_by || 'الخزنة',
            method: 'cash',
            amount: amt,
            notes: ex.reason || '',
          });
        }

        // Sort oldest -> newest to compute accurate running cash drawer balance, then reverse for display
        transactions.sort((a, b) => new Date(a.time).getTime() - new Date(b.time).getTime());
        let running = openingBalance;
        const withRunning = transactions.map((tx) => {
          if (tx.direction === 'in') running += tx.amount;
          else if (tx.direction === 'out') running -= tx.amount;
          return { ...tx, runningBalance: Math.round(running * 100) / 100 };
        });
        withRunning.reverse();

        const totalIn = totalSalesCash + totalPaymentsInCash + totalPurchaseReturnsCash;
        const totalOut = totalSaleReturnsCash + totalPurchasesCash + totalPaymentsOutCash + totalExpenses;
        const effectiveOpening = openingBalance + (includeCarried ? carriedBalance : 0);
        const expectedCashInDrawer = effectiveOpening + totalIn - totalOut;

        this.sendJson(res, {
          success: true,
          date: dateParam,
          fromDate,
          toDate,
          scope,
          includeCarried,
          carriedForward: {
            in: Math.round(carriedIn * 100) / 100,
            out: Math.round(carriedOut * 100) / 100,
            balance: Math.round(carriedBalance * 100) / 100,
            untilDate: fromDate,
          },
          hasActiveShift: Boolean(activeShift),
          activeShift: activeShift
            ? {
                id: activeShift.id,
                shiftNumber: activeShift.shiftNumber,
                openingAmount: activeShift.openingAmount,
                openedAt: activeShift.openedAt,
              }
            : null,
          summary: {
            openingBalance: Math.round(openingBalance * 100) / 100,
            totalSalesCash: Math.round(totalSalesCash * 100) / 100,
            totalPaymentsInCash: Math.round(totalPaymentsInCash * 100) / 100,
            totalPurchaseReturnsCash: Math.round(totalPurchaseReturnsCash * 100) / 100,
            totalSaleReturnsCash: Math.round(totalSaleReturnsCash * 100) / 100,
            totalPurchasesCash: Math.round(totalPurchasesCash * 100) / 100,
            totalPaymentsOutCash: Math.round(totalPaymentsOutCash * 100) / 100,
            totalExpenses: Math.round(totalExpenses * 100) / 100,
            totalIn: Math.round(totalIn * 100) / 100,
            totalOut: Math.round(totalOut * 100) / 100,
            totalElectronic: Math.round(totalElectronic * 100) / 100,
            totalCreditPending: Math.round(totalCreditPending * 100) / 100,
            expectedCashInDrawer: Math.round(expectedCashInDrawer * 100) / 100,
            transactionCount: withRunning.length,
          },
          transactions: withRunning,
        });
      } catch (err: any) {
        this.sendJson(res, { success: false, error: err.message }, 500);
      }
      return;
    }

    // 29c. GET /api/treasury/open-invoices?contactId=...&type=sale|purchase (الفواتير المفتوحة/المتبقية لربطها بالسند)
    if (pathname === '/api/treasury/open-invoices' && req.method === 'GET') {
      try {
        const contactId = String(url.searchParams.get('contactId') || '').trim();
        const invType = String(url.searchParams.get('type') || 'sale').trim();
        if (!contactId) {
          this.sendJson(res, { success: true, invoices: [] });
          return;
        }
        const rows = this.db.queryAll<any>(
          `SELECT id, invoice_number, type, final_amount, paid_amount, remaining_amount, created_at
           FROM invoices
           WHERE contact_id = ? AND type = ? AND remaining_amount > 0.009
           ORDER BY created_at DESC`,
          [contactId, invType]
        );
        this.sendJson(res, { success: true, invoices: rows });
      } catch (err: any) {
        this.sendJson(res, { success: false, error: err.message }, 500);
      }
      return;
    }

    // 29d. POST /api/treasury/voucher (سند قبض عميل / دفعة مورد — مربوط بحساب الطرف وبالفاتورة داخل معاملة ACID)
    if (pathname === '/api/treasury/voucher' && req.method === 'POST') {
      try {
        const body = await this.readBody(req);
        const voucherType = body.type === 'payment' ? 'payment' : 'receipt'; // receipt=customer, payment=supplier
        const contactId = String(body.contactId || '').trim();
        const invoiceId = body.invoiceId ? String(body.invoiceId).trim() : null;
        const amount = Math.abs(Number(body.amount || 0));
        const method = String(body.method || 'cash').trim().toLowerCase();
        const userNote = String(body.notes || '').trim();

        if (!contactId) {
          this.sendJson(res, { success: false, error: voucherType === 'receipt' ? 'يرجى اختيار العميل.' : 'يرجى اختيار المورد.' }, 400);
          return;
        }
        if (!amount || isNaN(amount) || amount <= 0) {
          this.sendJson(res, { success: false, error: 'يجب إدخال مبلغ صحيح أكبر من صفر.' }, 400);
          return;
        }

        const contact = this.db.queryOne<any>('SELECT * FROM contacts WHERE id = ?', [contactId]);
        if (!contact) {
          this.sendJson(res, { success: false, error: 'العميل / المورد غير موجود.' }, 404);
          return;
        }

        const taggedNote = `[سند خزنة] ${userNote || (voucherType === 'receipt' ? 'سداد دفعة من عميل' : 'دفعة سداد لمورد')}`.trim();
        const paymentId = crypto.randomUUID();
        let linkedInvoiceNumber: string | null = null;

        this.db.transaction(() => {
          // 1. Insert tagged voucher payment
          this.db.run(
            `INSERT INTO payments (id, contact_id, invoice_id, amount, type, method, notes, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now'))`,
            [paymentId, contactId, invoiceId, amount, voucherType, method || 'cash', taggedNote]
          );

          // 2. Update contact balance (customer receipt reduces debt, supplier payment reduces payable)
          this.db.run(
            `UPDATE contacts SET balance = ROUND(balance - ?, 2), updated_at = datetime('now') WHERE id = ?`,
            [amount, contactId]
          );

          // 3. If linked to an invoice, update paid_amount & remaining_amount atomically
          if (invoiceId) {
            const inv = this.db.queryOne<any>('SELECT * FROM invoices WHERE id = ?', [invoiceId]);
            if (inv) {
              linkedInvoiceNumber = inv.invoice_number;
              const newPaid = Math.round((Number(inv.paid_amount || 0) + amount) * 100) / 100;
              const newRem = Math.max(0, Math.round((Number(inv.final_amount || 0) - newPaid) * 100) / 100);
              this.db.run(
                `UPDATE invoices SET paid_amount = ?, remaining_amount = ?, updated_at = datetime('now') WHERE id = ?`,
                [newPaid, newRem, invoiceId]
              );
            }
          }
        });

        this.sendJson(res, {
          success: true,
          id: paymentId,
          type: voucherType,
          amount,
          contactName: contact.name,
          invoiceNumber: linkedInvoiceNumber,
        });
      } catch (err: any) {
        this.sendJson(res, { success: false, error: err.message }, 500);
      }
      return;
    }

    // 29e. POST /api/treasury/expense (تسجيل مصروف نثري / خارج نقدي مباشرة حتى لو مفيش وردية مفتوحة)
    if (pathname === '/api/treasury/expense' && req.method === 'POST') {
      try {
        const body = await this.readBody(req);
        const amount = Math.abs(Number(body.amount || 0));
        const category = String(body.category || 'نثريات').trim();
        const reason = String(body.reason || '').trim();
        if (!amount || isNaN(amount) || amount <= 0) {
          this.sendJson(res, { success: false, error: 'يجب إدخال مبلغ صحيح أكبر من صفر.' }, 400);
          return;
        }
        if (!reason) {
          this.sendJson(res, { success: false, error: 'يرجى كتابة سبب المصروف أو البيان.' }, 400);
          return;
        }
        const activeShift = this.shiftService.getCurrentShift();
        const id = crypto.randomUUID();
        this.db.run(
          `INSERT INTO petty_expenses (id, shift_id, category, amount, reason, recorded_by, created_at)
           VALUES (?, ?, ?, ?, ?, ?, datetime('now'))`,
          [id, activeShift ? activeShift.id : null, category, amount, reason, body.recordedBy || 'الكاشير']
        );
        this.sendJson(res, { success: true, id, amount, category, reason });
      } catch (err: any) {
        this.sendJson(res, { success: false, error: err.message }, 500);
      }
      return;
    }

    // 29f. PUT /api/treasury/entry (تعديل سند / مصروف / ملاحظات أو طريقة دفع فاتورة داخل معاملة ACID)
    if (pathname === '/api/treasury/entry' && req.method === 'PUT') {
      try {
        const body = await this.readBody(req);
        const rawId = String(body.id || '').trim();
        const newAmount = Math.abs(Number(body.amount || 0));
        const method = String(body.method || 'cash').trim().toLowerCase();
        const notes = String(body.notes || '').trim();
        const category = String(body.category || 'نثريات').trim();

        if (!rawId) {
          this.sendJson(res, { success: false, error: 'معرّف الحركة مفقود.' }, 400);
          return;
        }
        if (isNaN(newAmount) || newAmount <= 0) {
          this.sendJson(res, { success: false, error: 'يجب إدخال مبلغ صحيح أكبر من صفر.' }, 400);
          return;
        }

        if (rawId.startsWith('pay_')) {
          const pid = rawId.slice(4);
          const row = this.db.queryOne<any>('SELECT * FROM payments WHERE id = ?', [pid]);
          if (!row) {
            this.sendJson(res, { success: false, error: 'السند غير موجود.' }, 404);
            return;
          }
          const oldAmount = Math.abs(Number(row.amount || 0));
          const delta = Math.round((newAmount - oldAmount) * 100) / 100;
          const cleanNote = notes.replace(/\[سند خزنة\]\s*/g, '').trim();
          const taggedNote = `[سند خزنة] ${cleanNote || (row.type === 'receipt' ? 'سداد دفعة من عميل' : 'دفعة سداد لمورد')}`;

          this.db.transaction(() => {
            this.db.run(
              `UPDATE payments SET amount = ?, method = ?, notes = ? WHERE id = ?`,
              [newAmount, method || 'cash', taggedNote, pid]
            );
            if (delta !== 0 && row.contact_id) {
              this.db.run(
                `UPDATE contacts SET balance = ROUND(balance - ?, 2), updated_at = datetime('now') WHERE id = ?`,
                [delta, row.contact_id]
              );
            }
            if (delta !== 0 && row.invoice_id) {
              const inv = this.db.queryOne<any>('SELECT * FROM invoices WHERE id = ?', [row.invoice_id]);
              if (inv) {
                const updatedPaid = Math.max(0, Math.round((Number(inv.paid_amount || 0) + delta) * 100) / 100);
                const updatedRem = Math.max(0, Math.round((Number(inv.final_amount || 0) - updatedPaid) * 100) / 100);
                this.db.run(
                  `UPDATE invoices SET paid_amount = ?, remaining_amount = ?, updated_at = datetime('now') WHERE id = ?`,
                  [updatedPaid, updatedRem, row.invoice_id]
                );
              }
            }
          });
          this.sendJson(res, { success: true, id: rawId, kind: 'payment' });
          return;
        }

        if (rawId.startsWith('exp_')) {
          const eid = rawId.slice(4);
          const row = this.db.queryOne<any>('SELECT * FROM petty_expenses WHERE id = ?', [eid]);
          if (!row) {
            this.sendJson(res, { success: false, error: 'المصروف غير موجود.' }, 404);
            return;
          }
          if (!notes) {
            this.sendJson(res, { success: false, error: 'يرجى كتابة سبب المصروف أو البيان.' }, 400);
            return;
          }
          this.db.run(
            `UPDATE petty_expenses SET amount = ?, category = ?, reason = ? WHERE id = ?`,
            [newAmount, category || 'نثريات', notes, eid]
          );
          this.sendJson(res, { success: true, id: rawId, kind: 'expense' });
          return;
        }

        if (rawId.startsWith('inv_')) {
          const iid = rawId.slice(4);
          const inv = this.db.queryOne<any>('SELECT * FROM invoices WHERE id = ?', [iid]);
          if (!inv) {
            this.sendJson(res, { success: false, error: 'الفاتورة غير موجودة.' }, 404);
            return;
          }
          const finalAmt = Math.max(0, Number(inv.final_amount || 0));
          const cappedPaid = Math.min(newAmount, finalAmt > 0 ? finalAmt : newAmount);
          const newRem = Math.max(0, Math.round((finalAmt - cappedPaid) * 100) / 100);
          this.db.run(
            `UPDATE invoices SET paid_amount = ?, remaining_amount = ?, payment_method = ?, notes = ?, updated_at = datetime('now') WHERE id = ?`,
            [cappedPaid, newRem, method || inv.payment_method || 'cash', notes, iid]
          );
          this.sendJson(res, { success: true, id: rawId, kind: 'invoice' });
          return;
        }

        this.sendJson(res, { success: false, error: 'نوع الحركة غير مدعوم للتعديل.' }, 400);
      } catch (err: any) {
        this.sendJson(res, { success: false, error: err.message }, 500);
      }
      return;
    }

    // 29g. DELETE /api/treasury/entry (حذف سند / مصروف — وحماية صارمة على الفواتير تتطلب كتابة DELETE)
    if (pathname === '/api/treasury/entry' && req.method === 'DELETE') {
      try {
        const body = await this.readBody(req);
        const rawId = String(body.id || '').trim();
        const confirmText = String(body.confirmText || '').trim();

        if (!rawId) {
          this.sendJson(res, { success: false, error: 'معرّف الحركة مفقود.' }, 400);
          return;
        }

        if (rawId.startsWith('pay_')) {
          const pid = rawId.slice(4);
          const row = this.db.queryOne<any>('SELECT * FROM payments WHERE id = ?', [pid]);
          if (!row) {
            this.sendJson(res, { success: false, error: 'السند غير موجود.' }, 404);
            return;
          }
          const oldAmount = Math.abs(Number(row.amount || 0));
          this.db.transaction(() => {
            if (row.contact_id && oldAmount > 0) {
              this.db.run(
                `UPDATE contacts SET balance = ROUND(balance + ?, 2), updated_at = datetime('now') WHERE id = ?`,
                [oldAmount, row.contact_id]
              );
            }
            if (row.invoice_id && oldAmount > 0) {
              const inv = this.db.queryOne<any>('SELECT * FROM invoices WHERE id = ?', [row.invoice_id]);
              if (inv) {
                const updatedPaid = Math.max(0, Math.round((Number(inv.paid_amount || 0) - oldAmount) * 100) / 100);
                const updatedRem = Math.max(0, Math.round((Number(inv.final_amount || 0) - updatedPaid) * 100) / 100);
                this.db.run(
                  `UPDATE invoices SET paid_amount = ?, remaining_amount = ?, updated_at = datetime('now') WHERE id = ?`,
                  [updatedPaid, updatedRem, row.invoice_id]
                );
              }
            }
            this.db.run('DELETE FROM payments WHERE id = ?', [pid]);
          });
          this.sendJson(res, { success: true, id: rawId, kind: 'payment' });
          return;
        }

        if (rawId.startsWith('exp_')) {
          const eid = rawId.slice(4);
          const row = this.db.queryOne<any>('SELECT * FROM petty_expenses WHERE id = ?', [eid]);
          if (!row) {
            this.sendJson(res, { success: false, error: 'المصروف غير موجود.' }, 404);
            return;
          }
          this.db.run('DELETE FROM petty_expenses WHERE id = ?', [eid]);
          this.sendJson(res, { success: true, id: rawId, kind: 'expense' });
          return;
        }

        if (rawId.startsWith('inv_')) {
          if (confirmText !== 'DELETE') {
            this.sendJson(res, {
              success: false,
              requiresDeleteConfirm: true,
              error: 'هذه الحركة أصلها فاتورة! ممنوع حذفها مباشرة من الخزنة — اكتب DELETE بالضبط للتأكيد.',
            }, 400);
            return;
          }
          const iid = rawId.slice(4);
          const inv = this.db.queryOne<any>('SELECT * FROM invoices WHERE id = ?', [iid]);
          if (!inv) {
            this.sendJson(res, { success: false, error: 'الفاتورة غير موجودة.' }, 404);
            return;
          }
          this.db.transaction(() => {
            this.db.run('DELETE FROM invoice_items WHERE invoice_id = ?', [iid]);
            this.db.run('DELETE FROM payments WHERE invoice_id = ?', [iid]);
            this.db.run('DELETE FROM invoices WHERE id = ?', [iid]);
          });
          this.sendJson(res, { success: true, id: rawId, kind: 'invoice' });
          return;
        }

        this.sendJson(res, { success: false, error: 'نوع الحركة غير مدعوم للحذف.' }, 400);
      } catch (err: any) {
        this.sendJson(res, { success: false, error: err.message }, 500);
      }
      return;
    }

    // 30. GET /api/sync/status (حالة المزامنة السحابية والعمليات المعلقة)
    if (pathname === '/api/sync/status' && req.method === 'GET') {
      const status = await this.syncService.getSyncStatus();
      this.sendJson(res, { success: true, ...status });
      return;
    }

    // 31. POST /api/sync/trigger (تشغيل المزامنة السحابية اليدوية أو القسرية)
    if (pathname === '/api/sync/trigger' && req.method === 'POST') {
      const body = await this.readBody(req);
      const result = await this.syncService.triggerSync(body);
      this.sendJson(res, result, result.success ? 200 : 400);
      return;
    }

    // 32. GET /api/backups (سجل النسخ الاحتياطية للنظام)
    if (pathname === '/api/backups' && req.method === 'GET') {
      const backups = this.syncService.listBackups();
      this.sendJson(res, { success: true, backups });
      return;
    }

    // 32b. GET /api/backups/schedule (حالة وإعدادات جدولة النسخ الاحتياطي التلقائي)
    if (pathname === '/api/backups/schedule' && req.method === 'GET') {
      const schedule = this.syncService.getAutoBackupStatus();
      this.sendJson(res, { success: true, schedule });
      return;
    }

    // 32c. POST /api/backups/schedule (تحديث إعدادات جدولة النسخ الاحتياطي التلقائي)
    if (pathname === '/api/backups/schedule' && req.method === 'POST') {
      const body = await this.readBody(req);
      if (typeof body.enabled !== 'undefined') {
        this.settingsService.setSetting('auto_backup_enabled', body.enabled ? 'true' : 'false');
      }
      if (body.intervalMins) {
        this.settingsService.setSetting('auto_backup_interval_mins', String(body.intervalMins));
      }
      if (typeof body.uploadToDrive !== 'undefined') {
        this.settingsService.setSetting('auto_backup_upload_gdrive', body.uploadToDrive ? 'true' : 'false');
      }
      this.syncService.restartAutoBackup();
      const schedule = this.syncService.getAutoBackupStatus();
      this.sendJson(res, { success: true, schedule });
      return;
    }

    // 33. POST /api/backups/create (إنشاء نسخة احتياطية فورية)
    if (pathname === '/api/backups/create' && req.method === 'POST') {
      const body = await this.readBody(req);
      const backup = await this.syncService.createBackup(body);
      const gdriveStatus = this.googleDriveService.getStatus();
      if (gdriveStatus.connected && (gdriveStatus.autoBackup || body.type === 'cloud' || body.uploadToDrive)) {
        this.googleDriveService.uploadBackupToDrive(backup.id).catch((err: any) => {
          console.warn('[GoogleDrive] Auto-upload after local backup creation failed:', err.message);
        });
      }
      this.sendJson(res, { success: true, backup });
      return;
    }

    // 34. POST /api/backups/restore (استعادة قاعدة البيانات من نسخة احتياطية)
    if (pathname === '/api/backups/restore' && req.method === 'POST') {
      const body = await this.readBody(req);
      const result = body.payload
        ? this.syncService.restoreFromPayloadString(body.payload)
        : this.syncService.restoreBackup(body.id);
      this.sendJson(res, result, result.success ? 200 : 400);
      return;
    }

    // 35. GET /api/backups/:id/download (تحميل ملف النسخة الاحتياطية)
    if (pathname.match(/^\/api\/backups\/[^/]+\/download$/) && req.method === 'GET') {
      const backupId = pathname.split('/')[3];
      const payload = this.syncService.getBackupPayload(backupId);
      if (!payload) {
        this.sendJson(res, { success: false, error: 'Backup file not found' }, 404);
        return;
      }
      res.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Disposition': `attachment; filename="quazlink_backup_${backupId}.qzbk"`,
      });
      res.end(payload);
      return;
    }

    // 35b. Google Drive Cloud Backup Integration Endpoints
    // GET /api/gdrive/status
    if (pathname === '/api/gdrive/status' && req.method === 'GET') {
      const status = this.googleDriveService.getStatus();
      this.sendJson(res, { success: true, ...status });
      return;
    }

    // POST /api/gdrive/connect (بدء جلسة الربط السحابي عبر المتصفح)
    if (pathname === '/api/gdrive/connect' && req.method === 'POST') {
      try {
        const result = await this.googleDriveService.startAuthFlow();
        this.sendJson(res, result);
      } catch (err: any) {
        this.sendJson(res, { success: false, error: err.message }, 500);
      }
      return;
    }

    // POST /api/gdrive/disconnect (إلغاء ربط الحساب)
    if (pathname === '/api/gdrive/disconnect' && req.method === 'POST') {
      const result = this.googleDriveService.disconnect();
      this.sendJson(res, result);
      return;
    }

    // POST /api/gdrive/toggle-auto (تفعيل/تعطيل النسخ التلقائي)
    if (pathname === '/api/gdrive/toggle-auto' && req.method === 'POST') {
      const body = await this.readBody(req);
      this.googleDriveService.setAutoBackup(body.enabled !== false);
      const status = this.googleDriveService.getStatus();
      this.sendJson(res, { success: true, ...status });
      return;
    }

    // POST /api/gdrive/upload/:backupId (رفع نسخة احتياطية محلية محددة إلى Drive)
    if (pathname.match(/^\/api\/gdrive\/upload\/[^/]+$/) && req.method === 'POST') {
      const backupId = pathname.split('/')[4];
      try {
        const result = await this.googleDriveService.uploadBackupToDrive(backupId);
        this.sendJson(res, result);
      } catch (err: any) {
        this.sendJson(res, { success: false, error: err.message }, 500);
      }
      return;
    }

    // POST /api/gdrive/create-and-upload (إنشاء نسخة جديدة ورفعها فورياً)
    if (pathname === '/api/gdrive/create-and-upload' && req.method === 'POST') {
      const body = await this.readBody(req);
      try {
        const result = await this.googleDriveService.createAndUploadBackup(body.notes);
        this.sendJson(res, result);
      } catch (err: any) {
        this.sendJson(res, { success: false, error: err.message }, 500);
      }
      return;
    }

    // GET /api/gdrive/list (استعراض النسخ المتوفرة على حساب Google Drive)
    if (pathname === '/api/gdrive/list' && req.method === 'GET') {
      try {
        const files = await this.googleDriveService.listDriveBackups();
        this.sendJson(res, { success: true, files });
      } catch (err: any) {
        this.sendJson(res, { success: false, error: err.message }, 500);
      }
      return;
    }

    // POST /api/gdrive/restore/:fileId (تنزيل نسخة من Drive واستعادتها للنظام)
    if (pathname.match(/^\/api\/gdrive\/restore\/[^/]+$/) && req.method === 'POST') {
      const fileId = pathname.split('/')[4];
      try {
        const result = await this.googleDriveService.restoreFromDrive(fileId);
        this.sendJson(res, result);
      } catch (err: any) {
        this.sendJson(res, { success: false, error: err.message }, 500);
      }
      return;
    }

    // 36. GET /api/credits (رصيد باقات الذكاء الاصطناعي والواتساب)
    if (pathname === '/api/credits' && req.method === 'GET') {
      const credits = this.licensingService.getCreditWallet();
      this.sendJson(res, { success: true, credits });
      return;
    }

    // 37. POST /api/credits/redeem (شحن كود رصيد Voucher)
    if (pathname === '/api/credits/redeem' && req.method === 'POST') {
      const body = await this.readBody(req);
      const result = this.licensingService.redeemCreditVoucher(body.voucher || '');
      this.sendJson(res, result, result.success ? 200 : 400);
      return;
    }

    // 38. GET /api/business-profile (بيانات النشاط التجاري والتسجيل الضريبي)
    if (pathname === '/api/business-profile' && req.method === 'GET') {
      const profile = this.db.queryOne('SELECT * FROM business_profile LIMIT 1');
      this.sendJson(res, { success: true, profile });
      return;
    }

    // 39. POST /api/business-profile (تحديث بيانات النشاط التجاري)
    if (pathname === '/api/business-profile' && req.method === 'POST') {
      const body = await this.readBody(req);
      this.db.run(
        `UPDATE business_profile
         SET business_name = COALESCE(?, business_name),
             tax_number = COALESCE(?, tax_number),
             phone = COALESCE(?, phone),
             address = COALESCE(?, address),
             receipt_footer = COALESCE(?, receipt_footer),
             currency = COALESCE(?, currency),
             branch_code = COALESCE(?, branch_code),
             pos_terminal_id = COALESCE(?, pos_terminal_id),
             updated_at = datetime('now')
         WHERE id = (SELECT id FROM business_profile LIMIT 1)`,
        [
          body.businessName,
          body.taxNumber,
          body.phone,
          body.address,
          body.receiptFooter,
          body.currency,
          body.branchCode,
          body.posTerminalId,
        ]
      );
      const profile = this.db.queryOne('SELECT * FROM business_profile LIMIT 1');
      this.sendJson(res, { success: true, profile });
      return;
    }

    // 40. GET /api/eta/qr/:invoiceId (جلب كود الـ TLV Base64 للفاتورة الإلكترونية)
    if (pathname.match(/^\/api\/eta\/qr\/[^/]+$/) && req.method === 'GET') {
      const invoiceId = pathname.split('/')[4];
      const invoice = this.invoiceService.getInvoiceById(invoiceId);
      if (!invoice) {
        this.sendJson(res, { success: false, error: 'Invoice not found' }, 404);
        return;
      }
      const profile = this.db.queryOne<any>('SELECT * FROM business_profile LIMIT 1');
      const tlvBase64 = this.etaService.generateTlvBase64({
        sellerName: profile?.business_name || 'كويزلينك ستور للتجارة',
        taxNumber: profile?.tax_number || '000-000-000',
        timestamp: invoice.createdAt,
        totalWithVat: invoice.finalAmount,
        vatAmount: invoice.taxVat14,
      });
      const etaUuid = this.etaService.generateEtaUuid(
        invoice.invoiceNumber,
        profile?.tax_number || '000-000-000',
        invoice.createdAt
      );
      this.sendJson(res, {
        success: true,
        tlvBase64,
        etaUuid,
        invoiceNumber: invoice.invoiceNumber,
      });
      return;
    }

    // 41. POST /api/eta/verify/:invoiceId (التحقق واعتماد الفاتورة ضريبياً)
    if (pathname.match(/^\/api\/eta\/verify\/[^/]+$/) && req.method === 'POST') {
      const invoiceId = pathname.split('/')[4];
      const result = this.etaService.verifyAndSignInvoice(invoiceId);
      this.sendJson(res, { success: true, ...result });
      return;
    }

    // 42. GET /api/update/check (فحص وجود إصدار جديد عبر المنصة أو GitHub)
    if (pathname === '/api/update/check' && req.method === 'GET') {
      try {
        const platformUrl = this.settingsService.getSetting('platform_url') || process.env.QUAZLINK_PLATFORM_URL || 'https://app.quazlink.site';
        this.updaterService.setPlatformUrl(platformUrl);
        const hwId = this.licensingService.getHardwareId();
        const bp = this.db.queryOne<any>('SELECT * FROM business_profile LIMIT 1');
        const updateInfo = await this.updaterService.checkForUpdates({
          hardwareId: hwId,
          hostname: os.hostname(),
          businessName: bp?.business_name || 'Retail Terminal',
          osRelease: os.release(),
        });
        this.sendJson(res, { success: true, ...updateInfo });
      } catch (err: any) {
        this.sendJson(res, {
          success: false,
          hasUpdate: false,
          currentVersion: this.updaterService.getCurrentVersion(),
          error: err.message,
        });
      }
      return;
    }

    // 43. GET /api/update/status (حالة التحميل الحالية ونسبة التقدم)
    if (pathname === '/api/update/status' && req.method === 'GET') {
      const status = this.updaterService.getDownloadStatus();
      this.sendJson(res, { success: true, ...status });
      return;
    }

    // 44. POST /api/update/download (بدء تنزيل وتثبيت التحديث تلقائياً)
    if (pathname === '/api/update/download' && req.method === 'POST') {
      try {
        const body = await this.readBody(req);
        // Trigger download asynchronously
        this.updaterService
          .downloadAndApplyUpdate(body.downloadUrl, undefined, async () => {
            await this.stop();
          })
          .catch((e) => console.error('[PosUpdater Error]:', e));

        this.sendJson(res, {
          success: true,
          message: 'بدأ تحميل التحديث في الخلفية وسيتم تثبيته تلقائياً فور الاكتمال.',
        });
      } catch (err: any) {
        this.sendJson(res, { success: false, error: err.message }, 500);
      }
      return;
    }

    // 45. POST /api/update/fast-patch (بدء التحديث السريع اللحظي في ثانيتين)
    if (pathname === '/api/update/fast-patch' && req.method === 'POST') {
      try {
        const body = await this.readBody(req);
        this.updaterService
          .applyFastPatch(body.patchUrl, undefined, async () => {
            await this.stop();
          })
          .catch((e) => console.error('[PosUpdater FastPatch Error]:', e));

        this.sendJson(res, {
          success: true,
          message: 'بدأ تطبيق التحديث السريع اللحظي، سيتم إعادة التشغيل خلال ثانيتين.',
        });
      } catch (err: any) {
        this.sendJson(res, { success: false, error: err.message }, 500);
      }
      return;
    }

    // 46. POST /api/update/stage (تحميل التحديث تلقائياً في الخلفية والبقاء في وضع Standby بدون إعادة تشغيل)
    if (pathname === '/api/update/stage' && req.method === 'POST') {
      try {
        const body = await this.readBody(req);
        this.updaterService
          .stageUpdateInBackground({
            patchUrl: body.patchUrl,
            downloadUrl: body.downloadUrl,
            latestVersion: body.latestVersion,
          })
          .catch((e) => console.error('[PosUpdater Stage Error]:', e));

        this.sendJson(res, {
          success: true,
          message: 'بدأ تحميل التحديث تلقائياً في الخلفية (وضع الاستعداد Standby).',
        });
      } catch (err: any) {
        this.sendJson(res, { success: false, error: err.message }, 500);
      }
      return;
    }

    // 47. POST /api/update/apply-now (تطبيق التحديث المحمّل مسبقاً وإعادة التشغيل فوراً عند ضغط المستخدم)
    if (pathname === '/api/update/apply-now' && req.method === 'POST') {
      try {
        this.updaterService
          .applyStagedUpdateNow(async () => {
            await this.stop();
          })
          .catch((e) => console.error('[PosUpdater ApplyNow Error]:', e));

        this.sendJson(res, {
          success: true,
          message: 'جاري تطبيق التحديث وإعادة التشغيل الآن...',
        });
      } catch (err: any) {
        this.sendJson(res, { success: false, error: err.message }, 400);
      }
      return;
    }

    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ success: false, error: 'Endpoint Not Found' }));

  }

  private serveStatic(pathname: string, res: http.ServerResponse): void {
    let filePath = pathname === '/' ? 'index.html' : pathname.replace(/^\//, '');
    const fullPath = path.join(this.uiDir, filePath);

    if (fs.existsSync(fullPath) && fs.statSync(fullPath).isFile()) {
      const ext = path.extname(fullPath).toLowerCase();
      const contentTypes: Record<string, string> = {
        '.html': 'text/html; charset=utf-8',
        '.css': 'text/css; charset=utf-8',
        '.js': 'application/javascript; charset=utf-8',
        '.png': 'image/png',
        '.jpg': 'image/jpeg',
        '.svg': 'image/svg+xml',
      };
      const contentType = contentTypes[ext] || 'application/octet-stream';
      res.writeHead(200, { 'Content-Type': contentType });
      fs.createReadStream(fullPath).pipe(res);
    } else {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('404 Not Found');
    }
  }

  private sendJson(res: http.ServerResponse, data: any, statusCode: number = 200): void {
    res.writeHead(statusCode, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify(data));
  }

  private readBody(req: http.IncomingMessage): Promise<any> {
    return new Promise((resolve, reject) => {
      let data = '';
      req.on('data', (chunk) => (data += chunk));
      req.on('end', () => {
        try {
          resolve(data ? JSON.parse(data) : {});
        } catch (e) {
          reject(new Error('Invalid JSON payload'));
        }
      });
      req.on('error', reject);
    });
  }
}
