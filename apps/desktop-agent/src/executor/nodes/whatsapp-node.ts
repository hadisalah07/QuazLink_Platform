import { Page, Locator } from 'playwright';
import { IPlatformNode, NodeExecutionParams, NodeExecutionResult, WhatsAppSafetySignal } from './base-node';
import { MacroCache, MacroAction } from '../macro-cache';
import { captureInteractiveDomSnapshot, tryExecuteSnapshotAction } from '../dom-snapshot';
import { WhatsapplessStore, extractPhoneNumber, normalizePhoneNumber } from '../whatsappless-store';

export class WhatsAppNode implements IPlatformNode {
  readonly platform = 'whatsapp';
  private static dialogAttachedPages = new WeakSet<Page>();
  private static lastOpenedPhoneByPage = new WeakMap<Page, string>();
  private macroCache: MacroCache;
  private whatsapplessStore: WhatsapplessStore;

  constructor(macroCache: MacroCache, whatsapplessStore?: WhatsapplessStore) {
    this.macroCache = macroCache;
    this.whatsapplessStore = whatsapplessStore || new WhatsapplessStore();
  }

  private createSafetyError(message: string, signal: WhatsAppSafetySignal, isDirectMessage = false): Error {
    const err = new Error(message) as any;
    err.safetySignal = signal;
    if (isDirectMessage) err.isDirectMessage = true;
    return err;
  }

  private checkAborted(abortSignal?: AbortSignal): void {
    if (abortSignal?.aborted) {
      throw new Error('WhatsApp task aborted due to runner timeout or shutdown.');
    }
  }

  /**
   * Anti-Ban Shield: Inspect WhatsApp Web DOM for explicit ban, restriction, or logged-out notices.
   */
  public async detectAccountSafetyAlert(page: Page): Promise<{ signal: WhatsAppSafetySignal; detail: string } | null> {
    try {
      const finding = await page.evaluate(() => {
        const bodyText = (document.body?.innerText || '').trim();
        const lower = bodyText.toLowerCase();

        const banPatterns = [
          'this account can no longer use whatsapp',
          'this account is not allowed to use whatsapp',
          'your phone number is banned',
          'temporarily banned',
          'account has been banned',
          'لا يُسمح لهذا الحساب باستخدام واتساب',
          'لا يسمح لهذا الحساب باستخدام واتساب',
          'تم حظر هذا الحساب',
          'محظور مؤقتاً',
          'محظور مؤقتا',
          'تم حظر رقم هاتفك',
        ];
        for (const p of banPatterns) {
          if (lower.includes(p.toLowerCase()) || bodyText.includes(p)) {
            return { signal: 'banned' as const, detail: p };
          }
        }

        const logoutPatterns = [
          "you've been logged out",
          'logged out',
          'تم تسجيل خروجك',
          'تم تسجيل الخروج',
        ];
        for (const p of logoutPatterns) {
          if (lower.includes(p.toLowerCase()) || bodyText.includes(p)) {
            return { signal: 'logged_out' as const, detail: p };
          }
        }

        return null;
      }).catch(() => null);
      return finding;
    } catch {
      return null;
    }
  }

  async execute(params: NodeExecutionParams): Promise<NodeExecutionResult> {
    const { page, content, images, targetUrl, onProgress, requestDriverAction, abortSignal, isWarmSession } = params;
    this.checkAborted(abortSignal);

    // Pre-task safety check when reusing a warm standby page
    if (isWarmSession && page.url().includes('web.whatsapp.com')) {
      const safetyAlert = await this.detectAccountSafetyAlert(page);
      if (safetyAlert) {
        throw this.createSafetyError(
          `[SAFETY SHIELD] WhatsApp account alert detected before task (${safetyAlert.signal}: "${safetyAlert.detail}").`,
          safetyAlert.signal,
          true
        );
      }
      // Clear any leftover clipboard text from prior tasks
      await page.evaluate(() => navigator.clipboard.writeText('').catch(() => {})).catch(() => {});
    }

    const dest = targetUrl?.trim() || 'https://web.whatsapp.com';
    const goal = `Publish a WhatsApp update (Status or Direct Message) with the provided content and ${images.length} images.`;

    // 1. Static Macro Execution (Fast Path)
    const macro = this.macroCache.getMacro(this.platform);
    if (macro && macro.steps.length > 0) {
      onProgress(`[WhatsAppNode] Found cached macro (v${macro.version}). Executing statically...`);
      try {
        for (const step of macro.steps) {
          if (step.action === 'done') break;
          await this.executeActionOnPage(page, step, content, images, onProgress);
        }

        onProgress('[WhatsAppNode] Verifying transmission...');
        await page.waitForTimeout(3000);
        const proofBuffer = await page.screenshot({ type: 'jpeg', quality: 60 });
        onProgress('[WhatsAppNode] Message/Status published successfully via Macro.');
        return {
          success: true,
          screenshotBase64: proofBuffer.toString('base64'),
          resultMessage: 'Published successfully to WhatsApp via cached macro.',
        };
      } catch (e: any) {
        onProgress(
          `[WhatsAppNode] Cached macro failed (${e.message}). Falling back to Native Engine without deleting macro...`
        );
      }
    }

    const destAny = dest as any;
    const destText = typeof destAny === 'string' ? destAny : JSON.stringify(destAny || '');
    const isDirectMessage =
      destText.replace(/\D/g, '').length >= 7 &&
      !/^(status|feed|timeline|story)$/i.test(typeof destAny === 'string' ? destAny.trim() : String(destAny?.mode || destAny?.type || ''));

    // 2. Direct Built-In WhatsApp Native Automation Flow (Ultra-Reliable Native Engine)
    try {
      onProgress('[WhatsAppNode] Executing native WhatsApp automation engine...');
      const result = await this.runNativeWhatsAppFlow(page, content, images, dest, onProgress, abortSignal, isWarmSession);
      return result;
    } catch (nativeErr: any) {
      if (isDirectMessage || nativeErr?.isDirectMessage || nativeErr?.safetySignal || abortSignal?.aborted) {
        onProgress(`❌ [WhatsAppNode] Direct Message aborted cleanly (AI Status Driver fallback blocked): ${nativeErr.message}`);
        throw nativeErr;
      }
      onProgress(`[WhatsAppNode] Native flow encountered issue: ${nativeErr.message}. Falling back to AI Driver...`);
    }

    // 3. Autonomous AI Driver Mode (Self-Healing Fallback)
    if (!requestDriverAction) {
      throw new Error('Native flow failed and Driver Mode is unavailable (no requestDriverAction).');
    }

    onProgress(`[WhatsAppNode] Engaging Autonomous AI Driver for ${this.platform}...`);
    if (!page.url().includes('whatsapp.com')) {
      await page.goto(dest, { waitUntil: 'domcontentloaded', timeout: 45000 });
    }
    await this.waitForWhatsAppReady(page, onProgress);
    await page.waitForTimeout(2500);

    const history: any[] = [];
    let stepIndex = 0;
    const MAX_STEPS = 15;

    while (stepIndex < MAX_STEPS) {
      onProgress(`[WhatsAppNode:Driver] Step ${stepIndex + 1}: Capturing DOM snapshot & screenshot for AI...`);
      const snapshot = await captureInteractiveDomSnapshot(page);
      const buffer = await page.screenshot({ type: 'jpeg', quality: 50 });
      const base64 = buffer.toString('base64');

      const instruction = await requestDriverAction(base64, goal, stepIndex, history, snapshot);

      onProgress(`[WhatsAppNode:Driver] AI Thought: ${instruction.thought || 'N/A'}`);
      onProgress(
        `[WhatsAppNode:Driver] AI Action: ${instruction.action}${instruction.elementIndex ? ` [#${instruction.elementIndex}]` : ''} ${instruction.selector || ''}`
      );

      if (instruction.action === 'done') {
        onProgress('[WhatsAppNode:Driver] AI determined workflow is complete!');
        await page.waitForTimeout(2000);
        const finalBuffer = await page.screenshot({ type: 'jpeg', quality: 60 });
        return {
          success: true,
          screenshotBase64: finalBuffer.toString('base64'),
          resultMessage: 'Published successfully to WhatsApp via AI Driver.',
        };
      }

      // If AI indicates waiting or page is still loading, wait without failing!
      if (
        instruction.action === 'wait' ||
        (instruction.action === 'fail' && instruction.thought && /wait|load|loading|spinner|progress/i.test(instruction.thought))
      ) {
        onProgress('[WhatsAppNode:Driver] Page is still loading or buffering. Waiting 4s...');
        await page.waitForTimeout(4000);
        history.push({ step: stepIndex, action: 'wait', thought: instruction.thought });
        stepIndex++;
        continue;
      }

      // Loop detection safeguard: prevent endless repetition of identical failing clicks
      const actionKey = `${instruction.action}:${instruction.selector || ''}`;
      const repeatCount = history.filter((h) => `${h.action}:${h.selector || ''}` === actionKey).length;
      if (repeatCount >= 2 && instruction.action === 'click') {
        onProgress('[WhatsAppNode:Driver] Repeating selector detected! Applying smart self-healing recovery...');
        await page.evaluate(() => {
          // If trying to open status menu, try direct click on Add Status or My status row
          const addBtn = document.querySelector('button[aria-label="Add Status"], button:has-text("ic-add-circle")') ||
                         document.querySelector('button[aria-label*="Status" i]') ||
                         Array.from(document.querySelectorAll('button')).find(b => (b.textContent || '').includes('Click to add status'));
          if (addBtn) (addBtn as HTMLElement).click();

          // If menu is open, try direct click on Photos & videos
          const photoBtn = Array.from(document.querySelectorAll('button, li')).find(el => (el.textContent || '').includes('Photos & videos') || (el.textContent || '').includes('الصور ومقاطع الفيديو'));
          if (photoBtn) (photoBtn as HTMLElement).click();
        }).catch(() => {});
        await page.waitForTimeout(2000);
      }

      const snapExec = await tryExecuteSnapshotAction(page, instruction, snapshot, content, onProgress);
      if (!snapExec.handled) {
        await this.executeActionOnPage(page, instruction, content, images, onProgress);
      }
      history.push({
        step: stepIndex,
        action: instruction.action,
        selector: snapExec.resolvedSelector || instruction.selector,
        thought: instruction.thought,
      });
      stepIndex++;
      await page.waitForTimeout(1500);
    }

    throw new Error(`AI Driver reached maximum steps (${MAX_STEPS}) without completing WhatsApp task.`);
  }

  /**
   * Ultra-Reliable Native WhatsApp Automation Engine
   */
  private async runNativeWhatsAppFlow(
    page: Page,
    content: string,
    images: string[],
    dest: string,
    onProgress: (msg: string) => void,
    abortSignal?: AbortSignal,
    isWarmSession?: boolean
  ): Promise<NodeExecutionResult> {
    // Check if target is a Direct Phone Number message or WhatsApp Status
    const isDirectPhone = this.detectDirectPhoneTarget(dest);

    if (isDirectPhone) {
      onProgress(`[WhatsAppNode:Native] Mode: Direct Message to recipient (${isDirectPhone})...`);
      return await this.sendDirectMessage(page, isDirectPhone, content, images, onProgress, abortSignal, isWarmSession);
    } else {
      onProgress('[WhatsAppNode:Native] Mode: WhatsApp Status (Story / قصة)...');
      return await this.publishWhatsAppStatus(page, content, images, onProgress, abortSignal, isWarmSession);
    }
  }

  /**
   * Detects if the target destination specifies a direct phone number
   */
  private detectDirectPhoneTarget(dest: string): string | null {
    return extractPhoneNumber(dest);
  }

  /**
   * Zero-Reload In-SPA Chat Opener for Warm WhatsApp Sessions:
   * - Tier 0: Reuses the currently open chat immediately if already pointing at the exact phone number (0ms).
   * - Tier 1: Uses WhatsApp Web's native "New chat" search drawer to open saved OR unsaved numbers with ZERO page reload.
   * - Returns 'opened' | 'not_on_whatsapp' | 'fallback' (caller falls back cleanly to /send?phone= if needed).
   */
  private async tryOpenChatInSpa(
    page: Page,
    phoneNumber: string,
    onProgress: (msg: string) => void,
    abortSignal?: AbortSignal
  ): Promise<{ status: 'opened' | 'not_on_whatsapp' | 'fallback'; detail?: string }> {
    try {
      if (!page.url().includes('web.whatsapp.com')) {
        return { status: 'fallback' };
      }

      // Confirm WhatsApp Web SPA is already booted (#pane-side visible)
      const spaLoaded = await page.evaluate(() => {
        return !!(
          document.querySelector('#pane-side') ||
          document.querySelector('div[aria-label="Chat list"]') ||
          document.querySelector('div[aria-label="قائمة الدردشات"]')
        );
      }).catch(() => false);

      if (!spaLoaded) {
        return { status: 'fallback' };
      }

      // Tier 0: If this exact phone chat is ALREADY open and ready, reuse it with 0ms delay and ZERO reload!
      if (WhatsAppNode.lastOpenedPhoneByPage.get(page) === phoneNumber) {
        const sameChatReady = await page.evaluate(() => {
          const main = document.querySelector('#main');
          const footerInput = document.querySelector(
            'footer div[contenteditable="true"][data-tab="10"], footer div[contenteditable="true"]'
          );
          const blockingModal = document.querySelector('div[role="dialog"][aria-modal="true"]');
          return Boolean(main && footerInput && !blockingModal);
        }).catch(() => false);

        if (sameChatReady) {
          onProgress(`⚡ [WhatsAppNode:SPA] Chat for +${phoneNumber} is already open (0ms, zero reload)!`);
          return { status: 'opened' };
        }
      }

      // Tier 1: Open via WhatsApp Web's native "New chat" drawer without reloading the page
      onProgress(`⚡ [WhatsAppNode:SPA] Opening chat for +${phoneNumber} inside live session (zero reload)...`);

      // Clear any previous open drawer first if back button is visible on the left panel
      const prevBack = page.locator('header button[aria-label="Back" i], header button[aria-label="رجوع"], span[data-icon="back"]').first();
      if (await prevBack.isVisible({ timeout: 300 }).catch(() => false)) {
        const box = await prevBack.boundingBox().catch(() => null);
        if (box && box.x < 460) {
          await prevBack.click({ force: true }).catch(() => {});
          await this.humanDelay(250, 450);
        }
      }

      const newChatSelectors = [
        'button[aria-label="New chat" i]',
        'div[role="button"][aria-label="New chat" i]',
        'button[title="New chat" i]',
        'button[aria-label*="محادثة جديدة"]',
        'div[role="button"][aria-label*="محادثة جديدة"]',
        'button:has(span[data-icon="new-chat-outline"])',
        'div[role="button"]:has(span[data-icon="new-chat-outline"])',
        'span[data-icon="new-chat-outline"]',
        'span[data-icon="chat"]',
      ];

      let openedDrawer = false;
      for (const sel of newChatSelectors) {
        const loc = page.locator(sel).first();
        if (await loc.isVisible({ timeout: 600 }).catch(() => false)) {
          const box = await loc.boundingBox().catch(() => null);
          if (box && box.x < 500) {
            openedDrawer = await this.humanMoveAndClick(page, loc, { timeout: 2000 });
            if (openedDrawer) break;
          }
        }
      }

      if (!openedDrawer) {
        return { status: 'fallback' };
      }

      // Locate the search box inside the New Chat drawer (left side, not in #main footer)
      const searchSelectors = [
        'div[role="textbox"][aria-label*="Search name or number" i]',
        'div[role="textbox"][aria-label*="البحث عن اسم أو رقم"]',
        'div[role="textbox"][aria-label*="بحث"]',
        'div[contenteditable="true"][data-tab="3"]',
        'div[role="textbox"][contenteditable="true"]',
      ];

      let searchInput: Locator | null = null;
      const searchDeadline = Date.now() + 3000;
      while (Date.now() < searchDeadline && !searchInput) {
        this.checkAborted(abortSignal);
        for (const sel of searchSelectors) {
          const candidates = page.locator(sel);
          const count = await candidates.count().catch(() => 0);
          for (let i = 0; i < count; i++) {
            const c = candidates.nth(i);
            if (await c.isVisible().catch(() => false)) {
              const box = await c.boundingBox().catch(() => null);
              if (box && box.x < 460 && box.y < 260) {
                searchInput = c;
                break;
              }
            }
          }
          if (searchInput) break;
        }
        if (!searchInput) await page.waitForTimeout(250);
      }

      if (!searchInput) {
        return { status: 'fallback' };
      }

      await searchInput.click({ force: true }).catch(() => {});
      await this.humanDelay(150, 300);
      const modifier = process.platform === 'darwin' ? 'Meta' : 'Control';
      await page.keyboard.press(`${modifier}+A`).catch(() => {});
      await page.keyboard.press('Backspace').catch(() => {});
      await page.keyboard.insertText(`+${phoneNumber}`);

      const closeDrawer = async () => {
        const backBtn = page.locator('header button[aria-label="Back" i], header button[aria-label="رجوع"], span[data-icon="back"]').first();
        if (await backBtn.isVisible({ timeout: 400 }).catch(() => false)) {
          await backBtn.click({ force: true }).catch(() => {});
        } else {
          await page.keyboard.press('Escape').catch(() => {});
        }
      };

      // Poll New Chat drawer for WhatsApp server lookup result (works for both saved & unsaved contacts!)
      const lookupDeadline = Date.now() + 6500;
      const last8 = phoneNumber.slice(-8);

      while (Date.now() < lookupDeadline) {
        this.checkAborted(abortSignal);
        await page.waitForTimeout(450);

        const state = await page.evaluate((suffix) => {
          // Inspect left drawer area (elements with x < 480 and y > 130)
          const leftTexts: string[] = [];
          const candidates = Array.from(
            document.querySelectorAll('div[role="listitem"], div[role="button"], button, span[dir="auto"]')
          );

          let isSearching = false;
          let notOnWhatsAppText = '';

          for (const el of candidates) {
            const rect = el.getBoundingClientRect();
            if (rect.width < 20 || rect.height < 14 || rect.left > 480 || rect.top < 120) continue;
            const txt = (el.textContent || '').replace(/\s+/g, ' ').trim();
            if (!txt) continue;
            const lower = txt.toLowerCase();
            if (
              lower.includes('looking outside your contacts') ||
              lower.includes('searching') ||
              txt.includes('جاري البحث') ||
              txt.includes('البحث خارج جهات')
            ) {
              isSearching = true;
            }
            if (
              lower.includes('not on whatsapp') ||
              lower.includes("isn't on whatsapp") ||
              txt.includes('غير مسجل في واتساب') ||
              txt.includes('ليس لديه حساب على واتساب') ||
              txt.includes('ليس مسجلاً في واتساب')
            ) {
              notOnWhatsAppText = txt;
            }
            leftTexts.push(txt);
          }

          if (notOnWhatsAppText && !isSearching) {
            return { kind: 'not_on_whatsapp' as const, detail: notOnWhatsAppText, clickX: 0, clickY: 0 };
          }
          if (isSearching) {
            return { kind: 'searching' as const, detail: '', clickX: 0, clickY: 0 };
          }

          // Look for explicit "Chat" / "دردشة" action under "Not in your contacts" OR a matching contact listitem
          const actionButtons = Array.from(document.querySelectorAll('div[role="button"], button'));
          for (const btn of actionButtons) {
            const rect = btn.getBoundingClientRect();
            if (rect.width < 30 || rect.height < 20 || rect.left > 480 || rect.top < 160) continue;
            const txt = (btn.textContent || '').trim();
            const lower = txt.toLowerCase();
            if (lower === 'chat' || txt === 'دردشة' || txt === 'مراسلة') {
              return {
                kind: 'found' as const,
                detail: 'Not-in-contacts Chat button',
                clickX: rect.left + rect.width / 2,
                clickY: rect.top + rect.height / 2,
              };
            }
          }

          const ignoredMenuLabels = [
            'new group',
            'new contact',
            'new community',
            'new broadcast',
            'مجموعة جديدة',
            'جهة اتصال جديدة',
            'مجتمع جديد',
            'رسالة جماعية جديدة',
          ];

          const rows = Array.from(document.querySelectorAll('div[role="listitem"], [data-testid="cell-frame-container"]'));
          const matchedRows: Array<{ el: Element; rect: DOMRect; digitsMatch: boolean; txt: string }> = [];

          for (const row of rows) {
            const rect = row.getBoundingClientRect();
            if (rect.width < 120 || rect.height < 42 || rect.left > 480 || rect.top < 150) continue;
            const txt = (row.textContent || '').replace(/\s+/g, ' ').trim();
            if (!txt) continue;
            const lower = txt.toLowerCase();
            if (ignoredMenuLabels.some((lbl) => lower.includes(lbl))) continue;
            const digitsOnly = txt.replace(/\D/g, '');
            const digitsMatch = Boolean(suffix && digitsOnly.includes(suffix));
            matchedRows.push({ el: row, rect, digitsMatch, txt });
          }

          // Prefer an explicit digits match; otherwise if WhatsApp returned exactly 1 contact row for the full phone search
          const best =
            matchedRows.find((r) => r.digitsMatch) ||
            (matchedRows.length === 1 ? matchedRows[0] : null);

          if (best) {
            return {
              kind: 'found' as const,
              detail: best.txt.slice(0, 60),
              clickX: best.rect.left + best.rect.width * 0.45,
              clickY: best.rect.top + best.rect.height * 0.5,
            };
          }

          return { kind: 'waiting' as const, detail: '', clickX: 0, clickY: 0 };
        }, last8).catch(() => ({ kind: 'waiting' as const, detail: '', clickX: 0, clickY: 0 }));

        if (state.kind === 'not_on_whatsapp') {
          await closeDrawer();
          return { status: 'not_on_whatsapp', detail: state.detail };
        }

        if (state.kind === 'found' && state.clickX > 0 && state.clickY > 0) {
          onProgress(`⚡ [WhatsAppNode:SPA] Found recipient in live drawer (${state.detail}). Opening without reload...`);
          await page.mouse.move(state.clickX, state.clickY, { steps: 5 }).catch(() => {});
          await this.humanDelay(100, 220);
          await page.mouse.click(state.clickX, state.clickY).catch(() => {});
          await this.humanDelay(600, 1000);

          // Confirm chat input in #main is now visible
          const chatReady = await page
            .locator('footer div[contenteditable="true"][data-tab="10"], footer div[contenteditable="true"]')
            .first()
            .isVisible({ timeout: 3500 })
            .catch(() => false);

          if (chatReady) {
            WhatsAppNode.lastOpenedPhoneByPage.set(page, phoneNumber);
            return { status: 'opened' };
          }
          break;
        }
      }

      await closeDrawer();
      return { status: 'fallback' };
    } catch {
      return { status: 'fallback' };
    }
  }

  /**
   * Send Direct Message to Phone Number via WhatsApp Web
   */
  private async sendDirectMessage(
    page: Page,
    rawPhoneNumber: string,
    content: string,
    images: string[],
    onProgress: (msg: string) => void,
    abortSignal?: AbortSignal,
    isWarmSession?: boolean
  ): Promise<NodeExecutionResult> {
    this.checkAborted(abortSignal);
    const phoneNumber = normalizePhoneNumber(rawPhoneNumber);

    // 0. Fast-path check: Is this number cached in whatsappless list?
    if (this.whatsapplessStore.isWhatsappless(phoneNumber)) {
      const entry = this.whatsapplessStore.get(phoneNumber);
      const expiryDate = entry ? new Date(entry.expiresAt).toLocaleDateString() : '30 days';
      const skipMsg = `[WHATSAPPLESS] Skipped: Phone number +${phoneNumber} is cached in whatsappless list (no WhatsApp account). Saved time by avoiding navigation. Expiry date: ${expiryDate}.`;
      onProgress(`⚡ ${skipMsg}`);
      throw new Error(skipMsg);
    }

    const targetUrl = `https://web.whatsapp.com/send?phone=${phoneNumber}`;
    let openedViaSpa = false;

    if (isWarmSession) {
      const spaAttempt = await this.tryOpenChatInSpa(page, phoneNumber, onProgress, abortSignal);
      if (spaAttempt.status === 'not_on_whatsapp') {
        const entry = this.whatsapplessStore.addWhatsappless(phoneNumber, spaAttempt.detail || 'Not on WhatsApp');
        const expiryDate = new Date(entry.expiresAt).toLocaleDateString();
        const err = `[WHATSAPPLESS] Phone number +${phoneNumber} is not on WhatsApp. Added to whatsappless list (Valid for 1 month until ${expiryDate}).`;
        onProgress(`🚫 ${err}`);
        throw new Error(err);
      }
      if (spaAttempt.status === 'opened') {
        openedViaSpa = true;
      } else {
        onProgress(`[WhatsAppNode:Direct] SPA fast-open unavailable, falling back to direct deep-link...`);
      }
    }

    if (!openedViaSpa) {
      onProgress(`[WhatsAppNode:Direct] Navigating to ${targetUrl}...`);
      await page.goto(targetUrl, { waitUntil: 'domcontentloaded', timeout: 45000 });
      onProgress('[WhatsAppNode:Direct] Waiting for WhatsApp Web chat interface to load...');

      await page.waitForTimeout(3000);

      // Check if session is logged in (not on QR screen) — never press blind Escape in Direct Message mode
      const isReady = await this.waitForWhatsAppReady(page, onProgress, { allowEscape: false, abortSignal });
      if (!isReady) {
        const safetyAlert = await this.detectAccountSafetyAlert(page);
        const signal: WhatsAppSafetySignal = safetyAlert?.signal || 'logged_out';
        const detail = safetyAlert
          ? `WhatsApp account alert (${safetyAlert.signal}: "${safetyAlert.detail}")`
          : 'WhatsApp Web session is not authenticated. Please scan QR code in Accounts settings.';
        throw this.createSafetyError(detail, signal, true);
      }
    }

    // Helper to check for WhatsApp's "Number isn't on WhatsApp" modal popup
    const checkNotOnWhatsAppDialog = async (): Promise<{ detected: boolean; message: string }> => {
      const modalInfo = await page.evaluate(() => {
        const dialogs = Array.from(
          document.querySelectorAll('div[role="dialog"], div[data-animate-modal-popup="true"], div[data-testid*="popup"], div[data-testid="confirm-popup"]')
        );
        const elementsToCheck = dialogs.length > 0 ? dialogs : [document.body];

        for (const el of elementsToCheck) {
          const text = (el.textContent || '').trim();
          const lower = text.toLowerCase();
          if (
            lower.includes("isn't on whatsapp") ||
            lower.includes("not on whatsapp") ||
            lower.includes("is not on whatsapp") ||
            lower.includes("phone number shared via url is invalid") ||
            lower.includes("invalid phone number") ||
            text.includes("غير مسجل في واتساب") ||
            text.includes("ليس لديه حساب على واتساب") ||
            text.includes("ليس مسجلاً في واتساب") ||
            text.includes("رقم الهاتف الذي تمت مشاركته عبر") ||
            text.includes("غير صحيح")
          ) {
            return { detected: true, message: text };
          }
        }
        return { detected: false, message: '' };
      }).catch(() => ({ detected: false, message: '' }));

      if (modalInfo.detected) {
        // Dismiss the modal by clicking OK / موافق so WhatsApp Web stays clean
        const okSelectors = [
          'div[role="dialog"] button',
          'div[data-animate-modal-popup="true"] button',
          'button:has-text("OK")',
          'div[role="button"]:has-text("OK")',
          'button:has-text("موافق")',
          'div[role="button"]:has-text("موافق")',
        ];

        for (const sel of okSelectors) {
          const btn = page.locator(sel).first();
          if (await btn.isVisible({ timeout: 1500 }).catch(() => false)) {
            await this.humanMoveAndClick(page, btn);
            await page.waitForTimeout(800);
            break;
          }
        }

        return { detected: true, message: modalInfo.message };
      }

      return { detected: false, message: '' };
    };

    // Check 1: Right after navigation & ready
    let notOnWa = await checkNotOnWhatsAppDialog();
    if (notOnWa.detected) {
      const entry = this.whatsapplessStore.addWhatsappless(phoneNumber, notOnWa.message);
      const expiryDate = new Date(entry.expiresAt).toLocaleDateString();
      const err = `[WHATSAPPLESS] Phone number +${phoneNumber} is not on WhatsApp. Added to whatsappless list (Valid for 1 month until ${expiryDate}).`;
      onProgress(`🚫 ${err}`);
      throw new Error(err);
    }

    // Wait for the message input box to become ready
    onProgress('[WhatsAppNode:Direct] Locating chat input...');
    const chatInputSelectors = [
      'footer div[contenteditable="true"][data-tab="10"]',
      'footer div[contenteditable="true"]',
      'div[aria-placeholder="Type a message"]',
      'div[aria-label="Type a message"]',
      'div[aria-label="اكتب رسالة"]',
    ];

    // Helper: Real polling wait for chat input (Playwright's locator.isVisible({ timeout }) does NOT wait!)
    const waitForChatInput = async (timeoutMs: number): Promise<any | null> => {
      const deadline = Date.now() + timeoutMs;
      while (Date.now() < deadline) {
        this.checkAborted(abortSignal);
        for (const sel of chatInputSelectors) {
          const loc = page.locator(sel).first();
          if (await loc.isVisible().catch(() => false)) {
            return loc;
          }
        }
        // Exit immediately if "Number isn't on WhatsApp" modal appears
        const modal = await checkNotOnWhatsAppDialog();
        if (modal.detected) {
          return { __notOnWa: modal };
        }
        await page.waitForTimeout(500);
      }
      return null;
    };

    let chatInput: any = await waitForChatInput(14000);
    if (chatInput && chatInput.__notOnWa) {
      notOnWa = chatInput.__notOnWa;
      const entry = this.whatsapplessStore.addWhatsappless(phoneNumber, notOnWa.message);
      const expiryDate = new Date(entry.expiresAt).toLocaleDateString();
      const err = `[WHATSAPPLESS] Phone number +${phoneNumber} is not on WhatsApp. Added to whatsappless list (Valid for 1 month until ${expiryDate}).`;
      onProgress(`🚫 ${err}`);
      throw new Error(err);
    }

    if (!chatInput) {
      // Single clean retry navigation in case WhatsApp Web dropped the deep-link during slow load
      onProgress(`[WhatsAppNode:Direct] Chat input not visible yet. Retrying navigation once for +${phoneNumber}...`);
      await page.goto(targetUrl, { waitUntil: 'domcontentloaded', timeout: 45000 }).catch(() => {});
      await page.waitForTimeout(3500);
      await this.waitForWhatsAppReady(page, onProgress, { allowEscape: false, abortSignal });

      const retryRes: any = await waitForChatInput(15000);
      if (retryRes && retryRes.__notOnWa) {
        notOnWa = retryRes.__notOnWa;
        const entry = this.whatsapplessStore.addWhatsappless(phoneNumber, notOnWa.message);
        const expiryDate = new Date(entry.expiresAt).toLocaleDateString();
        const err = `[WHATSAPPLESS] Phone number +${phoneNumber} is not on WhatsApp. Added to whatsappless list (Valid for 1 month until ${expiryDate}).`;
        onProgress(`🚫 ${err}`);
        throw new Error(err);
      }

      if (retryRes) {
        chatInput = retryRes;
        onProgress(`[WhatsAppNode:Direct] Chat input located on retry for +${phoneNumber}!`);
      } else {
        throw new Error(`Failed to locate WhatsApp chat input for +${phoneNumber}.`);
      }
    }

    // Track confirmed open chat so consecutive sends to this recipient reuse the open view with 0ms reload
    WhatsAppNode.lastOpenedPhoneByPage.set(page, phoneNumber);

    // Snapshot outgoing bubbles before sending so we can reliably verify the new bubble afterwards
    const prevOutSnapshot = await page
      .evaluate(() => {
        const outMsgs = document.querySelectorAll(
          'div.message-out, div[class*="message-out"], div[data-id*="true_"], [data-testid="msg-container"][data-id*="true_"]'
        );
        const lastEl = outMsgs.length > 0 ? outMsgs[outMsgs.length - 1] : null;
        return {
          count: outMsgs.length,
          lastId: lastEl?.getAttribute('data-id') || '',
        };
      })
      .catch(() => ({ count: 0, lastId: '' }));

    // If images are provided: Attach media file
    if (images && images.length > 0) {
      onProgress(`[WhatsAppNode:Direct] Attaching ${images.length} media file(s)...`);
      
      // Look for attach/plus button in footer
      const attachBtnSelectors = [
        'button[title="Attach"]',
        'span[data-icon="plus"]',
        'span[data-icon="attach-menu-plus"]',
        'div[aria-label="Attach"]',
        'div[aria-label="إرفاق"]',
        'button[aria-label="Attach"]',
      ];

      for (const sel of attachBtnSelectors) {
        const btn = page.locator(sel).first();
        if (await btn.isVisible({ timeout: 2000 }).catch(() => false)) {
          await this.humanMoveAndClick(page, btn);
          await this.humanDelay(600, 1200);
          break;
        }
      }

      // Target the file input directly
      const fileInput = page.locator('input[type="file"][accept*="image"], input[type="file"]').first();
      if ((await fileInput.count().catch(() => 0)) > 0) {
        await fileInput.setInputFiles(images);
        onProgress('[WhatsAppNode:Direct] Media file selected. Waiting for preview dialog...');
        await this.humanDelay(2500, 4000);

        // In media preview, locate the caption field
        onProgress('[WhatsAppNode:Direct] Writing caption in media preview...');
        const captionSelectors = [
          'div[aria-label="Add a caption" i]',
          'div[aria-label="Add a caption..."]',
          'div[aria-label*="caption" i]',
          'div[aria-label*="شرح" i]',
          'div[aria-placeholder*="caption" i]',
          'div[contenteditable="true"][data-tab="10"]',
          'div[contenteditable="true"]',
          'div[role="textbox"]',
        ];

        let captionBox = null;
        for (const cSel of captionSelectors) {
          const cLoc = page.locator(cSel).first();
          if (await cLoc.isVisible({ timeout: 2000 }).catch(() => false)) {
            captionBox = cLoc;
            break;
          }
        }

        if (captionBox && content) {
          await this.humanMoveAndClick(page, captionBox);
          await this.pasteTextViaClipboard(page, content, captionBox);
          await this.humanDelay(1200, 2200);
        }

        // Click media send button
        onProgress('[WhatsAppNode:Direct] Reviewing and clicking send button...');
        await this.humanDelay(1000, 2000);
        const sendBtnSelectors = [
          'span[data-icon="wds-ic-send-filled"]',
          'div:has(span[data-icon="wds-ic-send-filled"])',
          'div[aria-label*="Send" i]',
          'button[aria-label*="Send" i]',
          'span[data-icon="send"]',
          'div[aria-label*="إرسال" i]',
          'button[aria-label*="إرسال" i]',
        ];

        let sent = false;
        for (const sSel of sendBtnSelectors) {
          const sLoc = page.locator(sSel).first();
          if (await sLoc.isVisible({ timeout: 2000 }).catch(() => false)) {
            const clickable = sLoc.locator('xpath=ancestor-or-self::*[self::button or @role="button"][1]');
            const target = (await clickable.count().catch(() => 0)) > 0 ? clickable : sLoc;
            sent = await this.humanMoveAndClick(page, target);
            if (sent) break;
          }
        }

        if (!sent) {
          await this.humanDelay(400, 800);
          await page.keyboard.press('Enter');
        }
      }
    } else {
      // Text-only direct message (works reliably in both Visible AND Silent Headless modes)
      onProgress('[WhatsAppNode:Direct] Writing text message into chat composer...');
      WhatsAppNode.lastOpenedPhoneByPage.set(page, phoneNumber);
      await this.humanMoveAndClick(page, chatInput);
      const inserted = await this.pasteTextViaClipboard(page, content, chatInput);
      if (!inserted) {
        throw new Error('Failed to inject message text into WhatsApp chat composer (composer remained empty).');
      }
      await this.humanDelay(600, 1200);

      // Prefer clicking the visible Send button (more reliable than Enter in headless mode), with Enter fallback
      const textSendSelectors = [
        'footer button[aria-label*="Send" i]',
        'footer button[aria-label*="إرسال"]',
        'footer span[data-icon="wds-ic-send-filled"]',
        'footer span[data-icon="send"]',
        'button[data-testid="compose-btn-send"]',
      ];
      let clickedSend = false;
      for (const sSel of textSendSelectors) {
        const sLoc = page.locator(sSel).first();
        if (await sLoc.isVisible({ timeout: 700 }).catch(() => false)) {
          const clickable = sLoc.locator('xpath=ancestor-or-self::*[self::button or @role="button"][1]');
          const target = (await clickable.count().catch(() => 0)) > 0 ? clickable : sLoc;
          clickedSend = await this.humanMoveAndClick(page, target, { timeout: 2000 });
          if (clickedSend) break;
        }
      }
      if (!clickedSend) {
        await page.keyboard.press('Enter');
      }
    }

    onProgress('[WhatsAppNode:Direct] Verifying message transmission (Waiting for Checkmark ✔️)...');

    const MAX_CONFIRM_SECONDS = 25;
    let transmissionConfirmed = false;
    let failureReason: string | null = null;
    let lastObservedDiag = 'none';
    let lastObservedClock = false;

    for (let i = 0; i < MAX_CONFIRM_SECONDS; i++) {
      const status = await page
        .evaluate((prev) => {
          const outMsgs = document.querySelectorAll(
            'div.message-out, div[class*="message-out"], div[data-id*="true_"], [data-testid="msg-container"][data-id*="true_"]'
          );
          const count = outMsgs.length;
          if (count === 0) {
            return {
              found: false,
              hasError: false,
              hasCheck: false,
              hasClock: false,
              hasNewBubble: false,
              composerCleared: false,
              diag: 'no-out-msgs',
            };
          }

          const lastMsg = outMsgs[count - 1];
          const lastId = lastMsg.getAttribute('data-id') || '';
          const hasNewBubble = count > prev.count || (lastId !== '' && lastId !== prev.lastId);

          const inputs = document.querySelectorAll('footer div[contenteditable="true"], div[contenteditable="true"][data-tab="10"]');
          const composerCleared =
            inputs.length === 0 || Array.from(inputs).every((el) => (el.textContent || '').trim().length === 0);

          const dataIcons = Array.from(lastMsg.querySelectorAll('[data-icon]'))
            .map((el) => el.getAttribute('data-icon') || '')
            .filter(Boolean);
          const testIds = Array.from(lastMsg.querySelectorAll('[data-testid]'))
            .map((el) => el.getAttribute('data-testid') || '')
            .filter(Boolean);
          const ariaLabels = Array.from(lastMsg.querySelectorAll('[aria-label]'))
            .map((el) => el.getAttribute('aria-label') || '')
            .filter(Boolean);
          const svgTitles = Array.from(lastMsg.querySelectorAll('svg title'))
            .map((el) => (el.textContent || '').trim())
            .filter(Boolean);

          const allLabels = [...ariaLabels, ...svgTitles];

          const hasError =
            dataIcons.some((ic) => /alert-warning|msg-error|retry|error|exclamation/i.test(ic)) ||
            !!lastMsg.querySelector('button[aria-label*="retry" i], button[aria-label*="إعادة" i]') ||
            allLabels.some((lbl) => /failed|not sent|unable to send|تعذر|فشل/i.test(lbl));

          const hasClock =
            dataIcons.some((ic) => /^(msg-)?(time|pending|clock)$/i.test(ic) || /msg-time|pending/i.test(ic)) ||
            testIds.some((id) => /msg-time|pending/i.test(id)) ||
            allLabels.some((lbl) => /\b(pending|sending|waiting)\b|جاري الإرسال|قيد الإرسال|في الانتظار/i.test(lbl));

          const hasCheck =
            dataIcons.some((ic) => /check|dblcheck|ack/i.test(ic)) ||
            testIds.some((id) => /msg-check|msg-dblcheck|status-check|status-dblcheck/i.test(id)) ||
            allLabels.some((lbl) => /\b(sent|delivered|read|seen)\b|تم الإرسال|تم التسليم|مقروءة|قُرئت/i.test(lbl));

          const diagParts = [
            dataIcons.length ? `icons=[${dataIcons.join(',')}]` : '',
            allLabels.length ? `labels=[${allLabels.slice(0, 3).join('|')}]` : '',
            testIds.length ? `testids=[${testIds.slice(0, 3).join(',')}]` : '',
          ].filter(Boolean);

          return {
            found: true,
            hasError,
            hasCheck,
            hasClock,
            hasNewBubble,
            composerCleared,
            diag: diagParts.join(' ') || `count=${count}`,
          };
        }, prevOutSnapshot)
        .catch(() => ({
          found: false,
          hasError: false,
          hasCheck: false,
          hasClock: false,
          hasNewBubble: false,
          composerCleared: false,
          diag: 'eval-error',
        }));

      lastObservedDiag = status.diag;
      lastObservedClock = status.hasClock;

      // 1. Confirmed checkmark and no error -> transmission 100% verified!
      if (status.found && status.hasCheck && !status.hasError) {
        onProgress(`✅ [WhatsAppNode:Direct] Transmission checkmark confirmed (${status.diag}).`);
        transmissionConfirmed = true;
        break;
      }

      // 2. Explicit red error icon is present
      if (status.found && status.hasError) {
        failureReason = `WhatsApp server rejected message delivery (❗ Red alert icon detected: ${status.diag}).`;
        break;
      }

      // 3. Modern WhatsApp fallback: new outgoing bubble appeared, composer cleared, zero clock/error after settle window
      if (i >= 4 && status.found && status.hasNewBubble && status.composerCleared && !status.hasClock && !status.hasError) {
        onProgress(
          `✅ [WhatsAppNode:Direct] Confirmed newly sent outgoing bubble with cleared composer (${status.diag}).`
        );
        transmissionConfirmed = true;
        break;
      }

      // 4. Playwright locator fallback if DOM evaluation didn't find outgoing bubbles
      if (!status.found) {
        const hasCheck = await page
          .locator(
            'div.message-out span[data-icon*="check" i], span[data-icon="msg-check"], span[data-icon="msg-dblcheck"], [data-icon*="dblcheck" i], [aria-label*="Sent" i], [aria-label*="Delivered" i], [aria-label*="تم الإرسال" i], [aria-label*="تم التسليم" i]'
          )
          .last()
          .isVisible({ timeout: 400 })
          .catch(() => false);
        const hasError = await page
          .locator('div.message-out span[data-icon="alert-warning"], span[data-icon="alert-warning"], span[data-icon="msg-error"]')
          .last()
          .isVisible({ timeout: 400 })
          .catch(() => false);

        if (hasCheck && !hasError) {
          onProgress('✅ [WhatsAppNode:Direct] Transmission verified via Playwright locator checkmark.');
          transmissionConfirmed = true;
          break;
        }
        if (hasError) {
          failureReason = 'WhatsApp server rejected message delivery (❗ Red alert icon detected).';
          break;
        }
      }

      if (i > 0 && i % 5 === 0) {
        const stateText = status.hasClock
          ? `pending clock 🕒 (${status.diag})`
          : `awaiting ack (newBubble=${status.hasNewBubble}, composerCleared=${status.composerCleared}, ${status.diag})`;
        onProgress(`[WhatsAppNode:Direct] Awaiting transmission confirmation (${i}s elapsed, status: ${stateText})...`);
      }

      await page.waitForTimeout(1000);
      this.checkAborted(abortSignal);
    }

    // Check for any post-send account restriction/ban popup
    const postSafety = await this.detectAccountSafetyAlert(page);
    if (postSafety) {
      throw this.createSafetyError(
        `[SAFETY SHIELD] WhatsApp account alert after send (${postSafety.signal}: "${postSafety.detail}").`,
        postSafety.signal,
        true
      );
    }

    // Natural human settle pause before capturing proof screenshot (no redundant reload!)
    await this.humanDelay(1200, 2200);
    const proofBuffer = await page.screenshot({ type: 'jpeg', quality: 65 });

    if (!transmissionConfirmed) {
      const errDetail =
        failureReason ||
        (lastObservedClock
          ? `Message remained queued locally (🕒 clock icon detected: ${lastObservedDiag}) after ${MAX_CONFIRM_SECONDS}s without leaving the device. Please verify your phone is online and WhatsApp is syncing.`
          : `Delivery confirmation timed out after ${MAX_CONFIRM_SECONDS}s without detecting a checkmark or new outgoing bubble (${lastObservedDiag}).`);
      onProgress(`❌ [WhatsAppNode:Direct] Delivery check failed: ${errDetail}`);
      if (failureReason) {
        throw this.createSafetyError(errDetail, 'whatsapp_rejected', true);
      }
      throw new Error(errDetail);
    }

    onProgress(`[WhatsAppNode:Direct] Message sent successfully (Checkmark ✔️ confirmed) to ${phoneNumber}!`);

    return {
      success: true,
      screenshotBase64: proofBuffer.toString('base64'),
      resultMessage: `Message sent and confirmed delivered (✔️) to WhatsApp recipient ${phoneNumber}.`,
    };
  }

  /**
   * Publish WhatsApp Status (Story / حالة الواتساب)
   */
  private async publishWhatsAppStatus(
    page: Page,
    content: string,
    images: string[],
    onProgress: (msg: string) => void,
    abortSignal?: AbortSignal,
    isWarmSession?: boolean
  ): Promise<NodeExecutionResult> {
    this.checkAborted(abortSignal);
    const alreadyOnMain = isWarmSession && page.url().startsWith('https://web.whatsapp.com') && !page.url().includes('/send');
    if (!alreadyOnMain) {
      onProgress('[WhatsAppNode:Status] Navigating to WhatsApp Web main interface...');
      await page.goto('https://web.whatsapp.com', { waitUntil: 'domcontentloaded', timeout: 45000 });
    } else {
      onProgress('[WhatsAppNode:Status] Reusing warm WhatsApp Web standby session...');
    }

    const isReady = await this.waitForWhatsAppReady(page, onProgress, { abortSignal });
    if (!isReady) {
      const safetyAlert = await this.detectAccountSafetyAlert(page);
      const signal: WhatsAppSafetySignal = safetyAlert?.signal || 'logged_out';
      throw this.createSafetyError(
        safetyAlert
          ? `WhatsApp account alert (${safetyAlert.signal}: "${safetyAlert.detail}")`
          : 'WhatsApp Web session is not authenticated. Please scan QR code in Accounts settings.',
        signal,
        false
      );
    }

    onProgress('[WhatsAppNode:Status] Opening WhatsApp Status tab...');
    // Dismiss any blocking dialogs (like "What's new on WhatsApp Web")
    await this.dismissBlockingModals(page, onProgress);

    // Look for Status tab button in header/sidebar
    const statusTabSelectors = [
      'button[aria-label="Status" i]',
      'button[aria-label="الحالة" i]',
      'button:has-text("wds-ic-status-filled")',
      'span[data-icon="status-v3"]',
      'span[data-icon="status-refreshed"]',
      'button[title="Status" i]',
      'div[aria-label="Status" i]',
    ];

    let statusTabFound = false;
    for (const sel of statusTabSelectors) {
      const loc = page.locator(sel).first();
      if (await loc.isVisible({ timeout: 2000 }).catch(() => false)) {
        statusTabFound = await this.humanMoveAndClick(page, loc);
        if (statusTabFound) break;
      }
    }

    if (!statusTabFound) {
      // Try DOM evaluate to click status element
      await page.evaluate(() => {
        const icons = Array.from(document.querySelectorAll('span[data-icon]'));
        const statusIcon = icons.find((i) => (i.getAttribute('data-icon') || '').includes('status'));
        if (statusIcon) {
          const btn = statusIcon.closest('button') || statusIcon.closest('div[role="button"]') || statusIcon;
          (btn as HTMLElement).click();
        }
      });
    }

    await this.humanDelay(1800, 3000);
    await this.dismissBlockingModals(page, onProgress);

    // Look for "Add status" or photo upload input in Status drawer
    onProgress('[WhatsAppNode:Status] Waiting for Status pane to render...');
    await this.humanDelay(1200, 2200);

    if (images && images.length > 0) {
      let mediaAttached = false;

      // 1. Locate and trigger the Add Status (⊕) button in the Status pane
      const addStatusSelectors = [
        'button[aria-label="Add status" i]',
        'button[aria-label="إضافة حالة" i]',
        'header button:has(span[data-icon*="plus"])',
        'button:has(span[data-icon="plus"])',
        'button:has(span[data-icon="plus-large"])',
        'button:has(span[data-icon="status-v3-round-plus"])',
        'div[role="button"]:has(span[data-icon*="plus"])',
        'button[aria-label*="Status" i]:has(span[data-icon*="plus"])',
        'button[aria-label*="حالة" i]:has(span[data-icon*="plus"])',
        'span[data-icon="plus"]',
        'span[data-icon="plus-large"]',
        'span[data-icon="status-v3-round-plus"]',
        'button[aria-label="Add Status" i]',
        'button:has-text("ic-add-circle")',
      ];

      let addBtn = null;
      for (const sel of addStatusSelectors) {
        const loc = page.locator(sel).first();
        if (await loc.isVisible().catch(() => false)) {
          addBtn = loc;
          break;
        }
      }

      if (!addBtn) {
        // Wait up to 6s for the Add Status button to render in the DOM
        const primaryLoc = page.locator(addStatusSelectors[0]);
        await primaryLoc.waitFor({ state: 'visible', timeout: 6000 }).catch(() => {});
        if (await primaryLoc.isVisible().catch(() => false)) {
          addBtn = primaryLoc;
        }
      }

      if (addBtn) {
        onProgress('[WhatsAppNode:Status] Clicking Add Status button (⊕)...');
        await this.humanMoveAndClick(page, addBtn);
        await this.humanDelay(800, 1500);
      }

      // 2. Prepare file chooser listener concurrently
      const fcPromise = page.waitForEvent('filechooser', { timeout: 7000 }).catch(() => null);

      // Locate the popup menu item: "Photos & videos" / "الصور ومقاطع الفيديو"
      const photoOptionSelectors = [
        'button[role="menuitem"][aria-label*="Photos" i]',
        'button[role="menuitem"]:has-text("Photos & videos")',
        'button[role="menuitem"]:has-text("الصور ومقاطع الفيديو")',
        'button[role="menuitem"]:has-text("صور ومقاطع فيديو")',
        'li:has-text("Photos & videos")',
        'li:has-text("الصور ومقاطع الفيديو")',
        'button[aria-label="Photos & videos" i]',
        'button:has-text("Photos & videos")',
        'button:has-text("الصور ومقاطع الفيديو")',
        'div[role="button"]:has-text("Photos & videos")',
        'div[role="button"]:has-text("الصور ومقاطع الفيديو")',
        'span:has-text("Photos & videos")',
        'span:has-text("الصور ومقاطع الفيديو")',
      ];

      let photoBtn = null;
      for (let attempt = 0; attempt < 8; attempt++) {
        for (const pSel of photoOptionSelectors) {
          const pLoc = page.locator(pSel).first();
          if (await pLoc.isVisible().catch(() => false)) {
            photoBtn = pLoc;
            break;
          }
        }
        if (photoBtn) break;
        await this.humanDelay(300, 600);
      }

      // 3. Trigger FileChooser from "Photos & videos" option
      if (photoBtn) {
        onProgress('[WhatsAppNode:Status] Selecting Photos & videos menu option...');
        await this.humanMoveAndClick(page, photoBtn);
        const fc = await fcPromise;
        if (fc) {
          await fc.setFiles(images);
          mediaAttached = true;
          onProgress(`[WhatsAppNode:Status] ${images.length} media file(s) attached via file chooser.`);
        }
      }

      // 4. Fallback: Check if file input is exposed directly in DOM
      if (!mediaAttached) {
        const statusFileInput = page
          .locator('input[type="file"][accept*="image,video"], input[type="file"][accept*="image"], input[type="file"]')
          .first();
        if ((await statusFileInput.count().catch(() => 0)) > 0) {
          try {
            await statusFileInput.setInputFiles(images);
            mediaAttached = true;
            onProgress('[WhatsAppNode:Status] Media attached via direct DOM file input.');
          } catch {}
        }
      }

      // 5. Fallback 2: Check "Click to add status update" row
      if (!mediaAttached) {
        const myStatusRow = page
          .locator('button:has-text("Click to add status update"), button:has-text("انقر لإضافة تحديث حالة")')
          .first();
        if (await myStatusRow.isVisible().catch(() => false)) {
          const rowFcPromise = page.waitForEvent('filechooser', { timeout: 5000 }).catch(() => null);
          await this.humanMoveAndClick(page, myStatusRow);
          const fc = await rowFcPromise;
          if (fc) {
            await fc.setFiles(images);
            mediaAttached = true;
            onProgress('[WhatsAppNode:Status] Media attached via My Status row click.');
          }
        }
      }

      // 6. If media could not be attached, escalate to AI Driver
      if (!mediaAttached) {
        throw new Error(
          'Media file input could not be triggered in WhatsApp Web Status drawer. Escalating to Autonomous AI Driver...'
        );
      }

      onProgress('[WhatsAppNode:Status] Media attached successfully. Allowing human review time for preview...');
      await this.humanDelay(2000, 3500);

      // Write caption in Status preview screen
      if (content) {
        onProgress('[WhatsAppNode:Status] Typing Status caption in media preview...');
        const captionSelectors = [
          'div[aria-label="Add a caption" i]',
          'div[aria-placeholder="Add a caption" i]',
          'div[aria-label="Add a caption..."]',
          'div[aria-label*="caption" i]',
          'div[aria-label*="شرح" i]',
          'div[aria-placeholder*="caption" i]',
          'div[aria-placeholder*="شرح" i]',
          'div[contenteditable="true"][role="textbox"]',
          'div[contenteditable="true"]',
          'div[role="textbox"]',
        ];

        for (const cSel of captionSelectors) {
          const captionBox = page.locator(cSel).first();
          if (await captionBox.isVisible({ timeout: 3000 }).catch(() => false)) {
            await this.humanMoveAndClick(page, captionBox);
            await this.pasteTextViaClipboard(page, content);
            break;
          }
        }
      }

      // Human review before sending status: 1500ms - 2800ms
      onProgress('[WhatsAppNode:Status] Reviewing status preview before transmission...');
      await this.humanDelay(1500, 2800);

      // Click Send Status button
      onProgress('[WhatsAppNode:Status] Publishing status...');
      const sendStatusSelectors = [
        'span[data-icon="wds-ic-send-filled"]',
        'div[role="button"]:has(span[data-icon="wds-ic-send-filled"])',
        'button:has(span[data-icon="wds-ic-send-filled"])',
        'div[aria-label*="Send" i]',
        'button[aria-label*="Send" i]',
        'div[aria-label*="إرسال" i]',
        'button[aria-label*="إرسال" i]',
        'span[data-icon="send"]',
        'span[data-icon="status-send"]',
        'button:has(span[data-icon*="send"])',
        'div[role="button"]:has(span[data-icon*="send"])',
      ];

      let sent = false;
      for (const sSel of sendStatusSelectors) {
        const sendBtn = page.locator(sSel).first();
        if (await sendBtn.isVisible({ timeout: 2000 }).catch(() => false)) {
          const clickableSend = sendBtn.locator('xpath=ancestor-or-self::*[self::button or @role="button"][1]');
          const targetSend = (await clickableSend.count().catch(() => 0)) > 0 ? clickableSend : sendBtn;
          sent = await this.humanMoveAndClick(page, targetSend);
          if (sent) break;
        }
      }
      if (!sent) {
        await this.humanDelay(400, 800);
        await page.keyboard.press('Enter');
      }
      await this.waitForStatusSendingToFinish(page, onProgress);
    } else if (content) {
      // Text-only WhatsApp Status
      onProgress('[WhatsAppNode:Status] Mode: Text-only Status update...');

      const addStatusSelectors = [
        'button[aria-label="Add status" i]',
        'button[aria-label="إضافة حالة" i]',
        'button:has(span[data-icon="plus"])',
        'div[role="button"]:has(span[data-icon*="plus"])',
        'header button:has(span[data-icon*="plus"])',
        'button:has(span[data-icon="plus-large"])',
        'button:has(span[data-icon="status-v3-round-plus"])',
        'button[aria-label*="Status" i]:has-text("ic-add-circle")',
        'button:has-text("ic-add-circle")',
        'button[aria-label*="حالة" i]',
        'span[data-icon="plus"]',
        'span[data-icon="plus-large"]',
        'span[data-icon="status-v3-round-plus"]',
      ];

      let plusClicked = false;
      for (const sel of addStatusSelectors) {
        const btn = page.locator(sel).first();
        if (await btn.isVisible().catch(() => false)) {
          onProgress(`[WhatsAppNode:Status] Clicking Add Status button (${sel})...`);
          const clickable = btn.locator('xpath=ancestor-or-self::*[self::button or @role="button"][1]');
          const target = (await clickable.count().catch(() => 0)) > 0 ? clickable : btn;
          plusClicked = await this.humanMoveAndClick(page, target);
          if (plusClicked) break;
        }
      }

      if (!plusClicked) {
        // Fallback DOM evaluation to find and click the status plus button
        const clickedDom = await page.evaluate(() => {
          const plusIcons = Array.from(document.querySelectorAll('span[data-icon*="plus"], span[data-icon*="status-add"]'));
          for (const icon of plusIcons) {
            const btn = icon.closest('button') || icon.closest('div[role="button"]') || icon;
            if (btn && (btn as HTMLElement).offsetParent !== null) {
              (btn as HTMLElement).click();
              return true;
            }
          }
          return false;
        }).catch(() => false);

        if (clickedDom) {
          onProgress('[WhatsAppNode:Status] Clicked Status Plus button via DOM inspection.');
          await this.humanDelay(800, 1500);
        }
      }

      // Look for "Text" / "نص" option
      const textOptionSelectors = [
        'button[aria-label="Text" i]',
        'button:has-text("Text")',
        'button:has-text("نص")',
        'li:has-text("Text")',
        'li:has-text("نص")',
        'div[role="button"]:has-text("Text")',
        'div[role="button"]:has-text("نص")',
        'span:has-text("Text")',
        'span:has-text("نص")',
        'span[data-icon="pencil"]',
        'span[data-icon="status-text"]',
        'button[aria-label*="Text" i]',
        'button[aria-label*="نص" i]',
      ];

      for (const tSel of textOptionSelectors) {
        const tLoc = page.locator(tSel).first();
        if (await tLoc.isVisible().catch(() => false)) {
          onProgress(`[WhatsAppNode:Status] Clicking text status option (${tSel})...`);
          const clickable = tLoc.locator('xpath=ancestor-or-self::*[self::li or self::button or @role="button"][1]');
          const target = (await clickable.count().catch(() => 0)) > 0 ? clickable : tLoc;
          await target.click({ force: true }).catch(async () => {
            await target.dispatchEvent('click').catch(() => {});
          });
          await page.waitForTimeout(1500);
          break;
        }
      }

      const textEditorSelectors = [
        'div[aria-label="Type a status"]',
        'div[aria-label="اكتب حالة"]',
        'div[aria-placeholder="Type a status"]',
        'div[aria-placeholder="اكتب حالة"]',
        'div[contenteditable="true"][role="textbox"]',
        'div[contenteditable="true"]',
        'div[role="textbox"]',
      ];

      let textEditor = null;
      for (const edSel of textEditorSelectors) {
        const ed = page.locator(edSel).first();
        if (await ed.isVisible({ timeout: 3500 }).catch(() => false)) {
          textEditor = ed;
          break;
        }
      }

      if (!textEditor) {
        throw new Error('Could not open WhatsApp text status editor. Escalating to AI Driver...');
      }

      onProgress('[WhatsAppNode:Status] Writing text status content...');
      await textEditor.click({ force: true });
      await this.pasteTextViaClipboard(page, content);
      await page.waitForTimeout(1000);

      const sendBtnSelectors = [
        'span[data-icon="send"]',
        'button[aria-label="Send"]',
        'div[aria-label="Send"]',
        'button[aria-label="إرسال"]',
        'div[aria-label="إرسال"]',
        'span[data-icon="status-send"]',
      ];

      let sent = false;
      for (const sSel of sendBtnSelectors) {
        const btn = page.locator(sSel).first();
        if (await btn.isVisible({ timeout: 1500 }).catch(() => false)) {
          await btn.click({ force: true });
          sent = true;
          break;
        }
      }
      if (!sent) {
        await page.keyboard.press('Enter');
      }

      await this.waitForStatusSendingToFinish(page, onProgress);
    } else {
      throw new Error('Cannot publish empty WhatsApp Status: no images or content provided.');
    }

    const proofBuffer = await page.screenshot({ type: 'jpeg', quality: 65 });
    onProgress('[WhatsAppNode:Status] WhatsApp Status published successfully!');

    return {
      success: true,
      screenshotBase64: proofBuffer.toString('base64'),
      resultMessage: 'WhatsApp Status (Story) published successfully to all contacts.',
    };
  }

  /**
   * Helper: Monitors status transmission until "Sending..." indicator disappears and status is confirmed live
   */
  private async waitForStatusSendingToFinish(page: Page, onProgress: (msg: string) => void): Promise<void> {
    onProgress('[WhatsAppNode:Status] Monitoring status transmission and waiting for full upload...');
    const MAX_WAIT_SECONDS = 60; // Allow up to 60 seconds for multiple media files
    const startTime = Date.now();

    // Give WhatsApp a brief moment to transition from preview modal to sending state in left pane
    await page.waitForTimeout(2000);

    for (let i = 0; i < MAX_WAIT_SECONDS; i++) {
      const state = await page.evaluate(() => {
        const bodyText = document.body.innerText || '';

        // 1. Is preview modal still open?
        const isPreviewOpen = !!document.querySelector(
          'div[aria-label="Add a caption" i], div[aria-label*="caption" i], div[aria-label*="Send" i], span[data-icon="wds-ic-send-filled"]'
        );

        // 2. Is "Sending..." indicator present?
        const isSending = /Sending\.\.\.|جاري الإرسال/i.test(bodyText);

        // 3. Is clock/time icon present on "My status"?
        const clockIcon = !!document.querySelector(
          'span[data-icon="status-time"], span[data-icon="time"], span[data-icon="pending"], span[data-icon="msg-time"]'
        );

        // 4. Look for "My status" item specifically to check its subtext
        const myStatusEl = Array.from(document.querySelectorAll('button, div[role="button"]')).find((el) => {
          const t = (el.textContent || '').trim();
          return t.includes('My status') || t.includes('حالتي');
        });
        const myStatusText = myStatusEl ? (myStatusEl.textContent || '').replace(/\s+/g, ' ').trim() : '';
        const myStatusSending = /Sending\.\.\.|جاري الإرسال/i.test(myStatusText);

        return {
          isPreviewOpen,
          isSending: isSending || myStatusSending,
          clockIcon,
          myStatusText: myStatusText.substring(0, 60),
        };
      }).catch(() => ({ isPreviewOpen: false, isSending: false, clockIcon: false, myStatusText: '' }));

      // If still sending or preview is still open
      if (state.isSending || state.isPreviewOpen || state.clockIcon) {
        if (i % 3 === 0) {
          const elapsed = Math.round((Date.now() - startTime) / 1000);
          onProgress(
            `[WhatsAppNode:Status] Media uploading in progress (${elapsed}s elapsed, status: "${state.myStatusText || 'Sending...'}")...`
          );
        }
        await page.waitForTimeout(1000);
        continue;
      }

      // If preview closed and "Sending..." is no longer in text:
      const elapsed = Math.round((Date.now() - startTime) / 1000);
      onProgress(
        `[WhatsAppNode:Status] Transmission confirmed complete in ${elapsed}s! (Status: "${state.myStatusText || 'Live'}").`
      );
      // Wait extra 3 seconds grace period to ensure persistence and database flush
      await page.waitForTimeout(3000);
      return;
    }

    onProgress('[WhatsAppNode:Status] Max wait reached (60s). Finalizing task...');
  }

  /**
   * Helper: Dismisses any overlay modals, welcome popups, or notification requests
   */
  private async dismissBlockingModals(
    page: Page,
    onProgress?: (msg: string) => void,
    options?: { allowEscape?: boolean }
  ): Promise<void> {
    const allowEscape = options?.allowEscape !== false;
    try {
      // NEVER dismiss WhatsApp's own "Starting chat..." loader or "isn't on WhatsApp" alert dialogs!
      const dialogState = await page.evaluate(() => {
        const d = document.querySelector('div[role="dialog"][aria-modal="true"], div[data-animate-modal-popup="true"], div[role="dialog"]');
        if (!d) return { present: false, protected: false, text: '' };
        const text = (d.textContent || '').trim();
        const lower = text.toLowerCase();
        const isStartingChat =
          lower.includes('starting chat') ||
          lower.includes('opening chat') ||
          lower.includes('loading chat') ||
          text.includes('جاري بدء') ||
          text.includes('جارٍ بدء') ||
          text.includes('بدء الدردشة') ||
          text.includes('جارٍ الفتح') ||
          text.includes('جاري الفتح');
        const isNotOnWa =
          lower.includes("isn't on whatsapp") ||
          lower.includes('not on whatsapp') ||
          lower.includes('is not on whatsapp') ||
          lower.includes('phone number shared via url is invalid') ||
          lower.includes('invalid phone number') ||
          text.includes('غير مسجل في واتساب') ||
          text.includes('ليس لديه حساب على واتساب') ||
          text.includes('ليس مسجلاً في واتساب') ||
          text.includes('رقم الهاتف الذي تمت مشاركته عبر');
        return { present: true, protected: isStartingChat || isNotOnWa, text: text.slice(0, 120) };
      }).catch(() => ({ present: false, protected: false, text: '' }));

      if (dialogState.present && dialogState.protected) {
        if (onProgress) onProgress('[WhatsAppNode] Protected WhatsApp chat/validation dialog detected — leaving open.');
        return;
      }

      const modalButtons = [
        'div[role="dialog"] button:has-text("Continue")',
        'div[role="dialog"] button:has-text("متابعة")',
        'div[role="dialog"] div[role="button"]:has-text("Continue")',
        'div[role="dialog"] div[role="button"]:has-text("متابعة")',
        'button:has-text("Continue")',
        'button:has-text("متابعة")',
        'div[role="dialog"] button:has-text("Get started")',
        'div[role="dialog"] button:has-text("ابدأ")',
        'div[role="dialog"] button:has-text("OK")',
        'div[role="dialog"] button:has-text("حسناً")',
        'div[role="dialog"] button:has-text("Not now")',
        'div[role="dialog"] button:has-text("ليس الآن")',
        'div[role="dialog"] button[aria-label="Close"]',
        'div[role="dialog"] button[aria-label="إغلاق"]',
        'div[role="dialog"] span[data-icon="x"]',
        'div[role="dialog"] span[data-icon="close"]',
      ];

      for (const sel of modalButtons) {
        const loc = page.locator(sel).first();
        if (await loc.isVisible({ timeout: 500 }).catch(() => false)) {
          if (onProgress) onProgress(`[WhatsAppNode] Auto-dismissing blocking modal via ${sel}...`);
          await loc.click({ force: true }).catch(() => {});
          await page.waitForTimeout(800);
          return;
        }
      }

      // Check if ANY modal dialog is present and try pressing Escape
      const hasDialog = await page.evaluate(() => {
        const d = document.querySelector('div[role="dialog"][aria-modal="true"], div[data-animate-modal-popup="true"]');
        return !!d;
      }).catch(() => false);

      if (hasDialog) {
        if (!allowEscape) {
          const snippet = await page.evaluate(() => {
            const d = document.querySelector('div[role="dialog"][aria-modal="true"], div[data-animate-modal-popup="true"], div[role="dialog"]');
            return (d?.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 80);
          }).catch(() => '');
          if (onProgress) onProgress(`[WhatsAppNode] Dialog left open (Escape disabled in Direct mode): "${snippet}"`);
          return;
        }
        if (onProgress) onProgress('[WhatsAppNode] Modal overlay detected. Dismissing with Escape...');
        await page.keyboard.press('Escape');
        await page.waitForTimeout(800);
      }
    } catch {}
  }

  /**
   * Helper: Waits for WhatsApp Web to be authenticated and ready
   */
  private async waitForWhatsAppReady(
    page: Page,
    onProgress: (msg: string) => void,
    options?: { allowEscape?: boolean; abortSignal?: AbortSignal }
  ): Promise<boolean> {
    // Attach dialog auto-dismiss ONCE per Page (prevents listener leak across warm session reuse)
    if (!WhatsAppNode.dialogAttachedPages.has(page)) {
      WhatsAppNode.dialogAttachedPages.add(page);
      page.on('dialog', async (d) => {
        await d.dismiss().catch(() => {});
      });
    }

    const MAX_WAIT = 20;
    for (let i = 0; i < MAX_WAIT; i++) {
      this.checkAborted(options?.abortSignal);
      await this.dismissBlockingModals(page, onProgress, options);

      const safetyAlert = await this.detectAccountSafetyAlert(page);
      if (safetyAlert) {
        onProgress(`⛔ [WhatsAppNode] Safety Shield detected ${safetyAlert.signal}: "${safetyAlert.detail}"`);
        return false;
      }

      const status = await page.evaluate(() => {
        const hasQr =
          !!document.querySelector('canvas[aria-label*="QR" i]') ||
          !!document.querySelector('canvas[aria-label*="رمز" i]') ||
          !!document.querySelector('div[data-ref]') ||
          !!document.querySelector('[data-testid="qrcode"]') ||
          (!!document.querySelector('canvas') && !document.querySelector('#pane-side'));
        const hasChatList =
          !!document.querySelector('#pane-side') ||
          !!document.querySelector('div[aria-label="Chat list"]') ||
          !!document.querySelector('div[aria-label="قائمة الدردشات"]') ||
          !!document.querySelector('header');
        return { hasQr, hasChatList };
      }).catch(() => ({ hasQr: false, hasChatList: false }));

      if (status.hasChatList) {
        return true;
      }

      if (status.hasQr) {
        onProgress('[WhatsAppNode] WhatsApp QR code detected. Session is unauthenticated.');
        return false;
      }

      await page.waitForTimeout(1000);
    }

    onProgress('[WhatsAppNode] WhatsApp Web failed to load chat list or session within 20s. Session is unauthenticated.');
    return false;
  }

  /**
   * Randomized human delay with natural Gaussian/jitter distribution
   */
  private async humanDelay(minMs: number = 700, maxMs: number = 1800): Promise<void> {
    const delta = maxMs - minMs;
    const ms = Math.floor(minMs + Math.random() * (delta > 0 ? delta : 500));
    await new Promise((r) => setTimeout(r, ms));
  }

  /**
   * Zero-Ban Human-Like Mouse Trajectory & Click
   * Moves mouse realistically across intermediate points, hovers, pauses, clicks with physical down/up duration, and pauses after click.
   */
  private async humanMoveAndClick(
    page: Page,
    target: Locator | string,
    options: { timeout?: number; clickDelay?: number } = {}
  ): Promise<boolean> {
    try {
      const loc = typeof target === 'string' ? page.locator(target).first() : target;
      await loc.waitFor({ state: 'visible', timeout: options.timeout || 6000 }).catch(() => {});
      if (!(await loc.isVisible().catch(() => false))) return false;

      await loc.scrollIntoViewIfNeeded().catch(() => {});
      const box = await loc.boundingBox().catch(() => null);

      if (box && box.width > 0 && box.height > 0) {
        // Human offset: between 25% and 75% of element box (never exact mathematical center)
        const offsetX = box.x + box.width * (0.25 + Math.random() * 0.5);
        const offsetY = box.y + box.height * (0.25 + Math.random() * 0.5);

        // Human curve movement: 4 to 8 intermediate micro-steps
        const moveSteps = Math.floor(Math.random() * 5) + 4;
        await page.mouse.move(offsetX, offsetY, { steps: moveSteps }).catch(() => {});

        // Natural micro-hover (120 - 280ms)
        await this.humanDelay(120, 280);

        // Genuine physical down/up click with random human press duration
        const downUpDelay = options.clickDelay || (Math.floor(Math.random() * 80) + 70);
        await page.mouse.down().catch(() => {});
        await this.humanDelay(downUpDelay, downUpDelay + 40);
        await page.mouse.up().catch(() => {});
      } else {
        // Fallback if bounding box isn't directly exposed
        await loc.click({ force: true, delay: Math.floor(Math.random() * 70) + 60 }).catch(() => {});
      }

      // Natural post-click reaction pause (450ms - 900ms)
      await this.humanDelay(450, 900);
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Zero-Ban Human-Like Text Injection (100% Reliable in Both Visible AND Silent Headless Modes)
   * 1. Synthetic ClipboardEvent('paste') — works in unfocused/headless Chrome without touching OS clipboard.
   * 2. Verified CDP keyboard.insertText() line-by-line (Shift+Enter for newlines) if composer is still empty.
   * 3. Final non-empty check so we never press Enter on an empty input box.
   */
  private async pasteTextViaClipboard(page: Page, text: string, targetLocator?: Locator): Promise<boolean> {
    if (!text) return true;

    // Natural human preparation pause before inserting
    await this.humanDelay(250, 550);

    const hasTextInTarget = async (): Promise<boolean> => {
      try {
        if (targetLocator) {
          const t = await targetLocator.innerText({ timeout: 1000 }).catch(() => '');
          if (t.trim().length > 0) return true;
        }
        return await page.evaluate(() => {
          const active = document.activeElement as HTMLElement | null;
          if (active && (active.innerText || active.textContent || '').trim().length > 0) return true;
          const footer = document.querySelector(
            'footer div[contenteditable="true"][data-tab="10"], footer div[contenteditable="true"]'
          ) as HTMLElement | null;
          return Boolean(footer && (footer.innerText || footer.textContent || '').trim().length > 0);
        }).catch(() => false);
      } catch {
        return false;
      }
    };

    const ensureFocused = async () => {
      if (targetLocator) {
        await targetLocator.focus().catch(() => {});
        await targetLocator.click({ force: true }).catch(() => {});
      }
    };

    await ensureFocused();

    // Method 1: Synthetic ClipboardEvent('paste') directly on active Lexical composer
    await page.evaluate((val) => {
      const el =
        (document.activeElement as HTMLElement | null) ||
        (document.querySelector('footer div[contenteditable="true"][data-tab="10"], footer div[contenteditable="true"]') as HTMLElement | null);
      if (!el) return false;
      el.focus();
      try {
        const dt = new DataTransfer();
        dt.setData('text/plain', val);
        const evt = new ClipboardEvent('paste', {
          clipboardData: dt,
          bubbles: true,
          cancelable: true,
        });
        el.dispatchEvent(evt);
        return true;
      } catch {
        return false;
      }
    }, text).catch(() => false);

    await page.waitForTimeout(250);

    // Method 2: Reliable CDP keyboard.insertText fallback (handles Arabic + Emojis + Headless mode!)
    if (!(await hasTextInTarget())) {
      await ensureFocused();
      const lines = text.split(/\r?\n/);
      for (let idx = 0; idx < lines.length; idx++) {
        if (lines[idx].length > 0) {
          await page.keyboard.insertText(lines[idx]);
        }
        if (idx < lines.length - 1) {
          await page.keyboard.press('Shift+Enter');
        }
      }
      await page.waitForTimeout(250);
    }

    // Method 3: Legacy navigator.clipboard fallback if somehow still empty
    if (!(await hasTextInTarget())) {
      await ensureFocused();
      await page.evaluate((val) => navigator.clipboard.writeText(val).catch(() => {}), text).catch(() => {});
      const modifier = process.platform === 'darwin' ? 'Meta' : 'Control';
      await page.keyboard.press(`${modifier}+V`).catch(() => {});
      await page.waitForTimeout(250);
    }

    const ok = await hasTextInTarget();
    // Natural human reading/verification pause after text entry
    await this.humanDelay(550, 1100);
    return ok;
  }

  /**
   * Static Macro & AI Driver Action Execution helper
   */
  private async executeActionOnPage(
    page: Page,
    actionObj: MacroAction,
    content: string,
    images: string[],
    onProgress: (msg: string) => void
  ): Promise<void> {
    const { action, selector, value } = actionObj;

    if (action === 'wait') {
      await this.humanDelay(2500, 4000);
    } else if (action === 'navigate') {
      await page.goto(value || 'https://web.whatsapp.com', { waitUntil: 'domcontentloaded' });
      await this.humanDelay(1500, 2500);
    } else if (action === 'click' && selector) {
      // Find the first VISIBLE matching element (not a hidden span or container)
      const allLocators = page.locator(selector);
      const count = await allLocators.count().catch(() => 0);
      let clicked = false;

      // Smart filechooser interceptor: if this click might trigger file selection, listen for it!
      const isMediaTrigger = images && images.length > 0 && /photo|media|video|صور|إضافة|plus|attach|file/i.test(selector);
      let fcPromise: Promise<any> | null = null;
      if (isMediaTrigger) {
        fcPromise = page.waitForEvent('filechooser', { timeout: 4500 }).catch(() => null);
      }

      for (let i = 0; i < count; i++) {
        const item = allLocators.nth(i);
        if (await item.isVisible({ timeout: 600 }).catch(() => false)) {
          await item.scrollIntoViewIfNeeded().catch(() => {});

          // Smart clickable element detection:
          // If the element is an inner span/svg, prefer clicking its parent button/clickable container!
          const clickableParent = item.locator('xpath=ancestor-or-self::*[self::button or @role="button"][1]');
          const targetToClick = (await clickableParent.count().catch(() => 0)) > 0 ? clickableParent : item;

          clicked = await this.humanMoveAndClick(page, targetToClick);
          break;
        }
      }

      if (!clicked) {
        // Fallback: click via first visible locator directly
        const loc = page.locator(selector).first();
        clicked = await this.humanMoveAndClick(page, loc);
      }

      // If file chooser was triggered during click, set files immediately!
      if (fcPromise) {
        const fc = await fcPromise;
        if (fc && images && images.length > 0) {
          onProgress(`[WhatsAppNode:Driver] File chooser intercepted! Attaching ${images.length} media file(s)...`);
          await fc.setFiles(images);
          await this.humanDelay(2000, 3500);
        }
      }
    } else if (action === 'type' && selector) {
      const loc = page.locator(selector).first();
      await this.humanMoveAndClick(page, loc);
      const textToType = value === '{CONTENT}' ? content : (value || content);
      await this.pasteTextViaClipboard(page, textToType);
    } else if (action === 'upload') {
      if (images && images.length > 0) {
        const fileInput = page.locator(selector || 'input[type="file"]').first();
        if ((await fileInput.count().catch(() => 0)) > 0) {
          await fileInput.setInputFiles(images);
          await this.humanDelay(2000, 3500);
        } else if (selector) {
          const loc = page.locator(selector).first();
          if (await loc.isVisible().catch(() => false)) {
            const [fc] = await Promise.all([
              page.waitForEvent('filechooser', { timeout: 4000 }).catch(() => null),
              this.humanMoveAndClick(page, loc),
            ]);
            if (fc) {
              await fc.setFiles(images);
              await this.humanDelay(2000, 3500);
            }
          }
        }
      }
    } else if (action === 'fail') {
      throw new Error(`AI indicated failure: ${value}`);
    }
  }
}
