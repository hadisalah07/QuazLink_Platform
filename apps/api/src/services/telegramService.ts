import prisma from '../prisma';
import type { ContactAdminIntel } from '../lib/contactIntel';

export interface TelegramSettingsData {
  botToken?: string;
  chatId?: string;
  isEnabled: boolean;
  notifyOnNew: boolean;
  webhookSecret?: string;
}

class TelegramService {
  /**
   * Fetch current Telegram integration settings
   */
  async getSettings() {
    let settings = await prisma.adminTelegramSetting.findUnique({
      where: { id: 'default' },
    });

    if (!settings) {
      settings = await prisma.adminTelegramSetting.create({
        data: {
          id: 'default',
          isEnabled: false,
          notifyOnNew: true,
        },
      });
    }

    return settings;
  }

  /**
   * Save settings and optionally register webhook with Telegram
   */
  async updateSettings(data: {
    botToken?: string;
    chatId?: string;
    isEnabled?: boolean;
    notifyOnNew?: boolean;
    setupWebhook?: boolean;
    webhookUrl?: string;
  }) {
    const updateData: any = {};
    if (data.botToken !== undefined) updateData.botToken = data.botToken.trim();
    if (data.chatId !== undefined) updateData.chatId = data.chatId.trim();
    if (data.isEnabled !== undefined) updateData.isEnabled = Boolean(data.isEnabled);
    if (data.notifyOnNew !== undefined) updateData.notifyOnNew = Boolean(data.notifyOnNew);

    const saved = await prisma.adminTelegramSetting.upsert({
      where: { id: 'default' },
      update: updateData,
      create: {
        id: 'default',
        ...updateData,
      },
    });

    // Automatically set webhook if requested or enabled with valid token
    if (data.setupWebhook && saved.botToken && data.webhookUrl) {
      await this.setWebhook(saved.botToken, data.webhookUrl);
    }

    return saved;
  }

  /**
   * Configure Telegram Webhook
   */
  async setWebhook(botToken: string, webhookUrl: string) {
    try {
      const url = `https://api.telegram.org/bot${botToken}/setWebhook`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          url: webhookUrl,
          allowed_updates: ['message'],
          drop_pending_updates: false,
        }),
      });
      const data: any = await res.json();
      console.log('[Telegram Service] setWebhook response:', data);
      return data;
    } catch (err: any) {
      console.error('[Telegram Service] setWebhook failed:', err.message);
      throw err;
    }
  }

  /**
   * Send test message to verify token and chat ID
   */
  async sendTestNotification(customToken?: string, customChatId?: string) {
    const settings = await this.getSettings();
    const token = customToken || settings.botToken;
    const chatId = customChatId || settings.chatId;

    if (!token || !chatId) {
      throw new Error('Telegram Bot Token and Chat ID are required to send a test message.');
    }

    const text = 
      `🚀 <b>QuazLink Platform — Telegram Bot Integration Active!</b>\n\n` +
      `✅ تم اختبار الاتصال بنجاح.\n` +
      `ستصلك هنا كافة استفسارات وتذاكر العملاء فور وصولها، ويمكنك الرد عليها مباشرة عبر التيليجرام بنظام الـ Reply.\n\n` +
      `🕒 <i>${new Date().toLocaleString('ar-EG', { timeZone: 'Africa/Cairo' })}</i>`;

    const result = await this.sendMessage(token, chatId, text);

    await prisma.adminTelegramSetting.update({
      where: { id: 'default' },
      data: {
        lastTestedAt: new Date(),
        lastTestStatus: 'success',
      },
    }).catch(() => {});

    return result;
  }

  /**
   * Core Telegram sendMessage helper
   */
  async sendMessage(botToken: string, chatId: string, htmlText: string, replyToMessageId?: number) {
    const url = `https://api.telegram.org/bot${botToken}/sendMessage`;
    const payload: any = {
      chat_id: chatId,
      text: htmlText,
      parse_mode: 'HTML',
      disable_web_page_preview: true,
    };
    if (replyToMessageId) {
      payload.reply_to_message_id = replyToMessageId;
    }

    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    const data: any = await res.json();
    if (!data.ok) {
      throw new Error(data.description || 'Failed to send message via Telegram Bot.');
    }
    return data.result;
  }

  /**
   * Notify Admin on Telegram when a new contact inquiry arrives
   */
  async notifyNewContact(contact: {
    id: string;
    name: string;
    email: string;
    phone?: string | null;
    category: string;
    subject: string;
    message: string;
    ipAddress?: string | null;
    country?: string | null;
    city?: string | null;
    countryCode?: string | null;
    adminIntel?: ContactAdminIntel | null;
  }) {
    try {
      const settings = await this.getSettings();
      if (!settings.isEnabled || !settings.notifyOnNew || !settings.botToken || !settings.chatId) {
        return null;
      }

      const categoryLabels: Record<string, string> = {
        subscription_renewal: '💳 تجديد اشتراك (Renewal)',
        sales_inquiry: '💼 استفسار مبيعات وتعاقد',
        pos_support: '🏪 نظام الكاشير وطابعات الفواتير',
        runner_support: '🤖 تطبيق الرانر وأتمتة النشر',
        general: '📩 استفسار عام',
      };
      const catLabel = categoryLabels[contact.category] || contact.category;
      const shortId = contact.id.slice(0, 8);

      const intel = contact.adminIntel;
      const webNet = intel?.webNetwork;
      const webLoc = [webNet?.city || contact.city, webNet?.country || contact.country].filter(Boolean).join(', ') || 'غير محدد';
      const webFlag = webNet?.flag || '🌍';
      const webIpStr = contact.ipAddress || webNet?.ip || null;
      const webIspStr = webNet?.isp || webNet?.networkLabel || null;
      const torBadge = webNet?.isTor
        ? ' ⚠️ <b>[Tor Exit]</b>'
        : webNet?.isTorOrProxy
        ? ' ⚠️ <b>[VPN / Proxy]</b>'
        : '';

      // Build Admin-only Real IP & Device Intelligence lines
      const intelLines: string[] = [];

      if (webIpStr) {
        intelLines.push(
          `🌐 <b>IP التصفح (Web):</b> <code>${this.escapeHtml(webIpStr)}</code>` +
            (webIspStr ? ` (${this.escapeHtml(webIspStr)})` : '') +
            torBadge
        );
      }

      if (intel?.matchedPosTerminals?.length) {
        for (const term of intel.matchedPosTerminals.slice(0, 2)) {
          const tLoc = [term.city && term.city !== 'City Node' ? term.city : null, term.country].filter(Boolean).join(', ') || 'غير محدد';
          const tIsp = term.isp ? ` — ${this.escapeHtml(term.isp)}` : '';
          intelLines.push(
            `🏪 <b>برنامج POS مطابق:</b> ${this.escapeHtml(term.hostname || term.businessName || 'POS PC')}` +
              ` (v${this.escapeHtml(term.appVersion || '?')} • ${this.escapeHtml(term.licenseType || 'trial')} • ${term.launchCount} تشغيل)`
          );
          if (term.ipAddress) {
            intelLines.push(
              `📡 <b>الـ IP الحقيقي للبرنامج:</b> <code>${this.escapeHtml(term.ipAddress)}</code> (${term.flag} ${this.escapeHtml(tLoc)}${tIsp})`
            );
          }
          if (term.hwidChanged && term.mentionedHardwareId) {
            intelLines.push(
              `⚠️ <b>تنبيه بصمة:</b> أرسل <code>${this.escapeHtml(term.mentionedHardwareId)}</code> لكن المسجلة حالياً <code>${this.escapeHtml(term.hardwareId)}</code>`
            );
          } else {
            intelLines.push(`🔑 <b>البصمة المسجلة:</b> <code>${this.escapeHtml(term.hardwareId)}</code>`);
          }
        }
      }

      if (intel?.matchedRunnerDevices?.length) {
        for (const dev of intel.matchedRunnerDevices.slice(0, 2)) {
          const dLoc = [dev.city && dev.city !== 'City Node' ? dev.city : null, dev.country].filter(Boolean).join(', ') || 'غير محدد';
          const dIsp = dev.isp ? ` — ${this.escapeHtml(dev.isp)}` : '';
          if (dev.ipAddress) {
            intelLines.push(
              `🤖 <b>جهاز الرانر (${this.escapeHtml(dev.name)}):</b> <code>${this.escapeHtml(dev.ipAddress)}</code> (${dev.flag} ${this.escapeHtml(dLoc)}${dIsp})`
            );
          }
        }
      }

      if (intel?.accountInfo) {
        if (intel.accountInfo.emailMismatch) {
          intelLines.push(
            `⚠️ <b>بريد الحساب مختلف:</b> <code>${this.escapeHtml(intel.accountInfo.accountEmail)}</code>`
          );
        }
        if (intel.accountInfo.totalTickets > 1) {
          intelLines.push(`📚 <b>إجمالي تذاكر الحساب:</b> ${intel.accountInfo.totalTickets} تذاكر`);
        }
      }

      const intelBlock = intelLines.length > 0
        ? `\n🕵️‍♂️ <b>بيانات التحقق والـ IP الحقيقي (للأدمن):</b>\n${intelLines.join('\n')}\n`
        : '';

      const html = 
        `🔔 <b>استفسار جديد على منصة QuazLink!</b>\n` +
        `🔖 <b>رقم التذكرة:</b> <code>#${shortId}</code>\n` +
        `👤 <b>العميل:</b> ${this.escapeHtml(contact.name)}\n` +
        `📧 <b>البريد:</b> ${this.escapeHtml(contact.email)}\n` +
        `📱 <b>الهاتف:</b> ${contact.phone ? this.escapeHtml(contact.phone) : '<i>غير مسجل</i>'}\n` +
        `${webFlag} <b>موقع التصفح:</b> ${this.escapeHtml(webLoc)}\n` +
        intelBlock +
        `📂 <b>القسم:</b> ${catLabel}\n` +
        `📝 <b>الموضوع:</b> <b>${this.escapeHtml(contact.subject)}</b>\n\n` +
        `💬 <b>نص الرسالة:</b>\n` +
        `<blockquote>${this.escapeHtml(contact.message)}</blockquote>\n\n` +
        `──────────────\n` +
        `💡 <b>طريقة الرد المباشر على العميل:</b>\n` +
        `1️⃣ اضغط <b>Reply</b> على هذه الرسالة واكتب ردك مباشرة.\n` +
        `2️⃣ أو أرسل الأمر:\n` +
        `<code>/reply ${shortId} نص الرد هنا</code>`;

      const sentMsg = await this.sendMessage(settings.botToken, settings.chatId, html);

      if (sentMsg?.message_id) {
        // Save mapping for Reply-to-message
        await prisma.telegramMessageMapping.create({
          data: {
            telegramMsgId: sentMsg.message_id,
            contactMessageId: contact.id,
          },
        }).catch(() => {});

        await prisma.contactMessage.update({
          where: { id: contact.id },
          data: { telegramMessageId: sentMsg.message_id },
        }).catch(() => {});
      }

      return sentMsg;
    } catch (err: any) {
      console.error('[Telegram Service] Failed to forward inquiry:', err.message);
      return null;
    }
  }

  /**
   * Process incoming Telegram webhook updates (Replies from Admin)
   */
  async processWebhookUpdate(update: any, onReplyCallback: (contactId: string, replyText: string, adminName: string) => Promise<any>) {
    try {
      const message = update?.message;
      if (!message || !message.text) {
        return { handled: false, reason: 'No message text' };
      }

      const text = message.text.trim();
      const chatId = String(message.chat.id);
      const adminName = [message.from?.first_name, message.from?.last_name].filter(Boolean).join(' ') || 'Admin';

      // 1. Handle /start command
      if (text.startsWith('/start')) {
        const settings = await this.getSettings();
        if (settings.botToken) {
          const welcome = 
            `👋 <b>مرحباً بك في بوت إدارة منصة QuazLink</b>\n\n` +
            `🔑 <b>Chat ID الخاص بك:</b> <code>${chatId}</code>\n` +
            `انسخ هذا الرقم وضعه في إعدادات المنصة (Settings -> Telegram Integration) لاستقبال استفسارات العملاء والرد عليها مباشرة.\n\n` +
            `⚡ الأوامر المتاحة:\n` +
            `• <code>/reply &lt;ticket_id&gt; &lt;text&gt;</code> للرد على تذكرة محددة.\n` +
            `• أو الرد السريع عبر ميزة Reply لأي إشعار وارد.`;
          await this.sendMessage(settings.botToken, chatId, welcome);
        }
        return { handled: true, action: 'start' };
      }

      // 2. Identify Contact Message ID to reply to
      let targetContactId: string | null = null;
      let replyContent: string = '';

      // Check Case A: User swiped "Reply" to a previous bot message
      if (message.reply_to_message?.message_id) {
        const replyToId = message.reply_to_message.message_id;
        const mapping = await prisma.telegramMessageMapping.findUnique({
          where: { telegramMsgId: replyToId },
        });

        if (mapping) {
          targetContactId = mapping.contactMessageId;
          replyContent = text;
        } else {
          // Fallback: extract ticket ID from quoted text (#a1b2c3d4)
          const quotedText = message.reply_to_message.text || '';
          const match = quotedText.match(/#([a-f0-9]{8})/i);
          if (match && match[1]) {
            const shortId = match[1];
            const found = await prisma.contactMessage.findFirst({
              where: { id: { startsWith: shortId } },
              select: { id: true },
            });
            if (found) {
              targetContactId = found.id;
              replyContent = text;
            }
          }
        }
      }

      // Check Case B: Command `/reply <shortId> <message>`
      if (!targetContactId && text.startsWith('/reply')) {
        const parts = text.split(/\s+/);
        if (parts.length >= 3) {
          const shortId = parts[1].replace('#', '');
          replyContent = parts.slice(2).join(' ').trim();
          const found = await prisma.contactMessage.findFirst({
            where: { id: { startsWith: shortId } },
            select: { id: true },
          });
          if (found) {
            targetContactId = found.id;
          }
        }
      }

      if (!targetContactId || !replyContent) {
        return { handled: false, reason: 'Not a recognized reply format' };
      }

      // Execute Reply Callback (database update, notification, websocket broadcast)
      const replyResult = await onReplyCallback(targetContactId, replyContent, `Telegram (${adminName})`);

      // Confirm back to Telegram Admin
      const settings = await this.getSettings();
      if (settings.botToken) {
        const confirmText = 
          `✅ <b>تم إرسال الرد بنجاح إلى العميل!</b>\n` +
          `🔖 <b>التذكرة:</b> <code>#${targetContactId.slice(0, 8)}</code>\n` +
          `👤 <b>العميل:</b> ${this.escapeHtml(replyResult?.contact?.name || 'العميل')}\n` +
          `💬 <b>ردك:</b> "${this.escapeHtml(replyContent)}"\n\n` +
          `⚡ ظهر الرد فورياً على شاشة العميل في المنصة، وجارٍ التحقق من الاستلام.`;

        await this.sendMessage(settings.botToken, chatId, confirmText, message.message_id);
      }

      return { handled: true, contactId: targetContactId, replyContent };
    } catch (err: any) {
      console.error('[Telegram Service] Error processing webhook:', err.message);
      return { handled: false, error: err.message };
    }
  }

  /**
   * Core Telegram sendPhoto helper (accepts data URL or raw base64 image)
   */
  async sendPhotoBase64(
    botToken: string,
    chatId: string,
    imageBase64OrDataUrl: string,
    captionHtml?: string,
    replyToMessageId?: number
  ) {
    const raw = imageBase64OrDataUrl.trim();
    const match = raw.match(/^data:(image\/[a-z0-9+.-]+);base64,(.+)$/i);
    const mimeType = match ? match[1] : raw.startsWith('iVBORw') ? 'image/png' : 'image/jpeg';
    const b64 = match ? match[2] : raw;
    const ext = mimeType.includes('png') ? 'png' : 'jpg';
    const buffer = Buffer.from(b64, 'base64');

    const form = new FormData();
    form.append('chat_id', chatId);
    form.append('photo', new Blob([buffer], { type: mimeType }), `proof.${ext}`);
    if (captionHtml) {
      form.append('caption', captionHtml.slice(0, 1020));
      form.append('parse_mode', 'HTML');
    }
    if (replyToMessageId) {
      form.append('reply_to_message_id', String(replyToMessageId));
    }

    const url = `https://api.telegram.org/bot${botToken}/sendPhoto`;
    const res = await fetch(url, { method: 'POST', body: form });
    const data: any = await res.json();
    if (!data.ok) {
      throw new Error(data.description || 'Failed to send photo via Telegram Bot.');
    }
    return data.result;
  }

  /**
   * Notify Admin on Telegram with rich execution logs whenever a Workflow run succeeds, fails, or queues
   */
  async notifyWorkflowRunResult(params: {
    status: 'success' | 'failed' | 'queued';
    workflowName: string;
    platform?: string;
    trigger?: 'manual' | 'schedule';
    productTitle?: string;
    productPrice?: string | null;
    runCount?: number;
    currentCycle?: number;
    durationSec?: number | null;
    jobId?: string;
    captionPreview?: string | null;
    resultMessage?: string | null;
    errorMessage?: string | null;
    logs?: string[];
    screenshotUrl?: string | null;
  }) {
    try {
      const settings = await this.getSettings();
      if (!settings.isEnabled || !settings.botToken || !settings.chatId) {
        return null;
      }

      const statusHeader =
        params.status === 'success'
          ? '✅ <b>نجح تنفيذ الـ Workflow بنجاح!</b>'
          : params.status === 'queued'
            ? '⏳ <b>Workflow في الانتظار (الرانر غير متصل)</b>'
            : '❌ <b>فشل تنفيذ الـ Workflow!</b>';

      const platformBadge = params.platform
        ? params.platform.toUpperCase() === 'INSTAGRAM'
          ? '📸 Instagram'
          : params.platform.toUpperCase() === 'FACEBOOK'
            ? '📘 Facebook'
            : params.platform.toUpperCase() === 'WHATSAPP'
              ? '💬 WhatsApp'
              : params.platform.toUpperCase() === 'TIKTOK'
                ? '🎵 TikTok'
                : this.escapeHtml(params.platform.toUpperCase())
        : null;

      const lines: string[] = [statusHeader, ''];
      lines.push(`⚡ <b>الـ Workflow:</b> ${this.escapeHtml(params.workflowName)}`);
      if (platformBadge) {
        lines.push(`📱 <b>المنصة:</b> ${platformBadge}`);
      }
      if (params.trigger) {
        lines.push(
          `🎯 <b>التشغيل:</b> ${params.trigger === 'schedule' ? 'تلقائي (مجدول)' : 'يدوي (Run Now)'}`
        );
      }
      if (params.productTitle) {
        const cleanTitle = params.productTitle.replace(/^[\s/\\]+|[\s/\\]+$/g, '').trim();
        const priceSuffix = params.productPrice ? ` (${this.escapeHtml(params.productPrice)})` : '';
        lines.push(`🛍️ <b>المنتج:</b> ${this.escapeHtml(cleanTitle)}${priceSuffix}`);
      }

      const metaParts: string[] = [];
      if (typeof params.runCount === 'number') metaParts.push(`Run #${params.runCount}`);
      if (typeof params.currentCycle === 'number') metaParts.push(`دورة #${params.currentCycle}`);
      if (typeof params.durationSec === 'number' && params.durationSec >= 0) {
        metaParts.push(`المدة: ${params.durationSec} ث`);
      }
      if (params.jobId) metaParts.push(`#${params.jobId.slice(0, 8)}`);
      if (metaParts.length > 0) {
        lines.push(`📊 <b>التفاصيل:</b> <code>${this.escapeHtml(metaParts.join(' • '))}</code>`);
      }

      if (params.status === 'failed' && params.errorMessage) {
        lines.push('');
        lines.push(`🚨 <b>سبب الفشل:</b>`);
        lines.push(`<blockquote>${this.escapeHtml(params.errorMessage.slice(0, 600))}</blockquote>`);
      } else if (params.status === 'success' && params.resultMessage) {
        lines.push(`✨ <b>النتيجة:</b> ${this.escapeHtml(params.resultMessage.slice(0, 220))}`);
      } else if (params.status === 'queued') {
        lines.push('');
        lines.push(`ℹ️ <i>المهمة محفوظة في الانتظار وهتتنفذ تلقائياً فور فتح Desktop Runner.</i>`);
      }

      if (params.captionPreview && params.captionPreview.trim()) {
        const snippet = params.captionPreview.trim().slice(0, 220);
        const suffix = params.captionPreview.trim().length > 220 ? '...' : '';
        lines.push('');
        lines.push(`📝 <b>مقتطف البوست:</b>`);
        lines.push(`<blockquote>${this.escapeHtml(snippet + suffix)}</blockquote>`);
      }

      if (Array.isArray(params.logs) && params.logs.length > 0) {
        const recentLogs = params.logs.slice(-8).map((l) => `• ${this.escapeHtml(l.slice(0, 160))}`);
        lines.push('');
        lines.push(`📋 <b>سجل التنفيذ (Logs):</b>`);
        lines.push(`<blockquote>${recentLogs.join('\n')}</blockquote>`);
      }

      const cairoNow = new Date().toLocaleString('ar-EG', {
        timeZone: 'Africa/Cairo',
        dateStyle: 'medium',
        timeStyle: 'short',
      });
      lines.push('');
      lines.push(`🕒 <i>${this.escapeHtml(cairoNow)} (بتوقيت القاهرة)</i>`);

      const fullHtml = lines.join('\n').slice(0, 4050);
      const sentMsg = await this.sendMessage(settings.botToken, settings.chatId, fullHtml);

      // On success, if the Runner captured a base64 proof screenshot, attach it as a reply right below the log
      if (
        params.status === 'success' &&
        params.screenshotUrl &&
        (params.screenshotUrl.startsWith('data:image/') ||
          params.screenshotUrl.startsWith('/9j/') ||
          params.screenshotUrl.startsWith('iVBORw'))
      ) {
        const proofCaption = `📸 <b>إثبات النشر</b> — ${this.escapeHtml(params.workflowName)}${platformBadge ? ` (${platformBadge})` : ''}`;
        await this.sendPhotoBase64(
          settings.botToken,
          settings.chatId,
          params.screenshotUrl,
          proofCaption,
          sentMsg?.message_id
        ).catch((photoErr: any) => {
          console.warn('[Telegram Service] Proof photo send failed (text log already delivered):', photoErr.message);
        });
      }

      return sentMsg;
    } catch (err: any) {
      console.error('[Telegram Service] Failed to send workflow log:', err.message);
      return null;
    }
  }

  private escapeHtml(str: string): string {
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }
}

export const telegramService = new TelegramService();

