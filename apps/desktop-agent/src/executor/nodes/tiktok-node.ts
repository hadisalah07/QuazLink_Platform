import fs from 'fs';
import { Page } from 'playwright';
import { IPlatformNode, NodeExecutionParams, NodeExecutionResult } from './base-node';
import { MacroCache, MacroAction } from '../macro-cache';
import { captureInteractiveDomSnapshot, tryExecuteSnapshotAction } from '../dom-snapshot';

const DEFAULT_TIKTOK_UPLOAD_URL = 'https://www.tiktok.com/tiktokstudio/upload';
const FALLBACK_TIKTOK_UPLOAD_URL = 'https://www.tiktok.com/upload';

function sanitizeTikTokUrl(rawUrl?: string): string {
  if (!rawUrl) return DEFAULT_TIKTOK_UPLOAD_URL;
  try {
    const parsed = new URL(rawUrl);
    if (
      parsed.protocol === 'https:' &&
      (parsed.hostname === 'tiktok.com' || parsed.hostname.endsWith('.tiktok.com'))
    ) {
      return parsed.toString();
    }
  } catch {}
  return DEFAULT_TIKTOK_UPLOAD_URL;
}

function validateMediaFiles(files: string[]): string[] {
  const valid: string[] = [];
  for (const filePath of files || []) {
    if (typeof filePath !== 'string' || !filePath.trim()) continue;
    try {
      const stats = fs.statSync(filePath);
      if (stats.isFile() && stats.size > 0) {
        valid.push(filePath);
      }
    } catch {}
  }
  return valid;
}

export class TikTokNode implements IPlatformNode {
  readonly platform = 'tiktok';
  private macroCache: MacroCache;

  constructor(macroCache: MacroCache) {
    this.macroCache = macroCache;
  }

  async execute(params: NodeExecutionParams): Promise<NodeExecutionResult> {
    const { page, content, images, targetUrl, onProgress, requestDriverAction } = params;
    const dest = sanitizeTikTokUrl(targetUrl);
    const validMedia = validateMediaFiles(images);
    const goal = `Publish a new post on TikTok with the provided caption and ${validMedia.length} media file(s).`;

    if (validMedia.length === 0) {
      throw new Error(
        'TikTok requires at least one valid local video or image file to publish a post.'
      );
    }

    // 1. Static Macro Execution (Fast Path)
    const macro = this.macroCache.getMacro(this.platform);
    if (macro && macro.steps.length > 0) {
      onProgress(`[TikTokNode] Found cached macro (v${macro.version}). Executing statically...`);
      try {
        for (const step of macro.steps) {
          if (step.action === 'done') break;
          await this.executeActionOnPage(page, step, content, validMedia, onProgress);
        }

        await this.waitForPostConfirmation(page, onProgress);
        const proofBuffer = await page.screenshot({ type: 'jpeg', quality: 65 }).catch(() => null);
        onProgress('✅ [TikTokNode] Post published successfully to TikTok.');
        return {
          success: true,
          resultMessage: 'Published to TikTok via cached macro.',
          screenshotBase64: proofBuffer ? proofBuffer.toString('base64') : undefined,
        };
      } catch (e: any) {
        onProgress(
          `[TikTokNode] Cached macro failed (${e.message}). Falling back to native TikTok flow...`
        );
      }
    }

    // 2. Direct Built-In Native TikTok Studio Automation Flow
    try {
      onProgress('[TikTokNode] Executing native TikTok Studio posting engine...');
      const result = await this.runNativeTikTokFlow(page, content, validMedia, dest, onProgress);
      return result;
    } catch (nativeErr: any) {
      if (nativeErr?.isAuthError) {
        throw nativeErr;
      }
      onProgress(
        `[TikTokNode] Native flow encountered issue: ${nativeErr.message}. Falling back to AI Driver...`
      );
    }

    // 3. Autonomous AI Driver Mode (Self-Healing Fallback)
    if (!requestDriverAction) {
      throw new Error('Native TikTok flow failed and AI Driver Mode is unavailable.');
    }

    onProgress(`[TikTokNode] Engaging Autonomous AI Driver for ${this.platform}...`);
    await page.goto(dest, { waitUntil: 'domcontentloaded', timeout: 45000 });
    await page.waitForTimeout(3000);

    const history: any[] = [];
    let stepIndex = 0;
    const MAX_STEPS = 15;

    while (stepIndex < MAX_STEPS) {
      onProgress(`[TikTokNode:Driver] Step ${stepIndex + 1}: Capturing DOM snapshot & screenshot for AI...`);
      const snapshot = await captureInteractiveDomSnapshot(page);
      const buffer = await page.screenshot({ type: 'jpeg', quality: 50 });
      const base64 = buffer.toString('base64');

      const instruction = await requestDriverAction(base64, goal, stepIndex, history, snapshot);

      onProgress(`[TikTokNode:Driver] AI Thought: ${instruction.thought || 'N/A'}`);
      onProgress(
        `[TikTokNode:Driver] AI Action: ${instruction.action}${instruction.elementIndex ? ` [#${instruction.elementIndex}]` : ''} ${instruction.selector || ''}`
      );

      if (instruction.action === 'done') {
        history.push(instruction);
        onProgress('[TikTokNode:Driver] AI reported goal achieved. Saving sanitized macro...');

        const sanitizedHistory = history.map((h) => (h.action === 'type' ? { ...h, value: '' } : h));
        const stepsToSave: MacroAction[] = [{ action: 'navigate', url: dest }, ...sanitizedHistory];
        this.macroCache.saveMacro(this.platform, stepsToSave);

        const proofBuffer = await page.screenshot({ type: 'jpeg', quality: 65 }).catch(() => null);
        return {
          success: true,
          resultMessage: 'Published to TikTok via AI Driver.',
          screenshotBase64: proofBuffer ? proofBuffer.toString('base64') : undefined,
        };
      }

      if (instruction.action === 'fail') {
        throw new Error(`AI Driver gave up: ${instruction.reason || 'Unknown error'}`);
      }

      try {
        const snapExec = await tryExecuteSnapshotAction(page, instruction, snapshot, content, onProgress);
        if (!snapExec.handled) {
          await this.executeActionOnPage(page, instruction, content, validMedia, onProgress);
        }
        history.push({ ...instruction, selector: snapExec.resolvedSelector || instruction.selector });
      } catch (stepErr: any) {
        onProgress(`[TikTokNode:Driver] Action failed: ${stepErr.message}`);
        history.push({ ...instruction, error: stepErr.message });
      }

      stepIndex++;
      await page.waitForTimeout(1200);
    }

    throw new Error('TikTok publishing reached maximum AI Driver steps without confirmation.');
  }

  private async runNativeTikTokFlow(
    page: Page,
    content: string,
    mediaFiles: string[],
    dest: string,
    onProgress: (msg: string) => void
  ): Promise<NodeExecutionResult> {
    onProgress(`[TikTokNode:Native] Navigating to ${dest}...`);
    await page.goto(dest, { waitUntil: 'domcontentloaded', timeout: 45000 });
    await page.waitForTimeout(3500);

    // If TikTok Studio redirects or 404s, try legacy /upload endpoint
    if (!page.url().includes('tiktok.com')) {
      throw new Error(`Unexpected redirect away from TikTok: ${page.url()}`);
    }

    if (page.url().includes('/login')) {
      const authErr: any = new Error(
        'TikTok session is not logged in. Please reconnect your TikTok account from Accounts.'
      );
      authErr.isAuthError = true;
      throw authErr;
    }

    // Dismiss common cookie / onboarding overlays safely
    await page.keyboard.press('Escape').catch(() => {});
    for (const dismissSel of [
      'button:has-text("Got it")',
      'button:has-text("Not now")',
      'button:has-text("Skip")',
      'button:has-text("Allow all")',
      'button:has-text("حسناً")',
    ]) {
      const btn = page.locator(dismissSel).first();
      if (await btn.isVisible({ timeout: 600 }).catch(() => false)) {
        await btn.click({ timeout: 1500 }).catch(() => {});
      }
    }

    // Locate file input (main frame or embedded iframe)
    onProgress('[TikTokNode:Native] Locating media upload input...');
    let fileInput = page.locator('input[type="file"]').first();
    let foundInput = (await fileInput.count().catch(() => 0)) > 0;

    if (!foundInput) {
      for (const frame of page.frames()) {
        const fi = frame.locator('input[type="file"]').first();
        if ((await fi.count().catch(() => 0)) > 0) {
          fileInput = fi;
          foundInput = true;
          break;
        }
      }
    }

    if (!foundInput && dest !== FALLBACK_TIKTOK_UPLOAD_URL) {
      onProgress(`[TikTokNode:Native] Trying fallback upload page ${FALLBACK_TIKTOK_UPLOAD_URL}...`);
      await page.goto(FALLBACK_TIKTOK_UPLOAD_URL, { waitUntil: 'domcontentloaded', timeout: 45000 });
      await page.waitForTimeout(3500);
      if (page.url().includes('/login')) {
        const authErr: any = new Error(
          'TikTok session is not logged in. Please reconnect your TikTok account from Accounts.'
        );
        authErr.isAuthError = true;
        throw authErr;
      }
      fileInput = page.locator('input[type="file"]').first();
      foundInput = (await fileInput.count().catch(() => 0)) > 0;
    }

    if (!foundInput) {
      throw new Error('Could not locate TikTok file upload input on the page.');
    }

    onProgress(`[TikTokNode:Native] Attaching ${mediaFiles.length} media file(s)...`);
    await fileInput.setInputFiles(mediaFiles.length === 1 ? mediaFiles[0] : mediaFiles);
    await page.waitForTimeout(4500);

    // Wait for caption editor and fill caption safely
    if (content && content.trim()) {
      onProgress('[TikTokNode:Native] Locating caption editor...');
      const captionSelector =
        'div[contenteditable="true"][role="combobox"], div.public-DraftEditor-content[contenteditable="true"], div[contenteditable="true"]';
      let captionBox = page.locator(captionSelector).first();
      let hasCaption = await captionBox.isVisible({ timeout: 25000 }).catch(() => false);

      if (!hasCaption) {
        for (const frame of page.frames()) {
          const fb = frame.locator(captionSelector).first();
          if (await fb.isVisible({ timeout: 3000 }).catch(() => false)) {
            captionBox = fb;
            hasCaption = true;
            break;
          }
        }
      }

      if (!hasCaption) {
        throw new Error('Caption editor did not appear after uploading media.');
      }

      onProgress('[TikTokNode:Native] Writing caption text...');
      await captionBox.click({ timeout: 5000 });
      await page.keyboard.press('Control+A').catch(() => {});
      await page.keyboard.press('Backspace').catch(() => {});
      await page.keyboard.insertText(content.trim());
      await page.waitForTimeout(1200);
    }

    // Locate Post button and wait until enabled (media processing finished)
    onProgress('[TikTokNode:Native] Waiting for Post button to become ready...');
    const postBtnSelector =
      'button[data-e2e="post_video_button"], button:has-text("Post"), button:has-text("نشر")';
    let postBtn = page.locator(postBtnSelector).last();

    const deadline = Date.now() + 90_000;
    let readyToPost = false;
    while (Date.now() < deadline) {
      const visible = await postBtn.isVisible({ timeout: 1000 }).catch(() => false);
      const disabled = visible
        ? await postBtn.isDisabled({ timeout: 1000 }).catch(() => true)
        : true;
      if (visible && !disabled) {
        readyToPost = true;
        break;
      }
      await page.waitForTimeout(1500);
    }

    if (!readyToPost) {
      throw new Error('TikTok Post button did not become enabled within 90 seconds.');
    }

    onProgress('[TikTokNode:Native] Clicking Post button...');
    await postBtn.scrollIntoViewIfNeeded().catch(() => {});
    await postBtn.click({ timeout: 8000 });

    await this.waitForPostConfirmation(page, onProgress);

    const proofBuffer = await page.screenshot({ type: 'jpeg', quality: 65 }).catch(() => null);
    onProgress('✅ [TikTokNode:Native] Post published and verified on TikTok!');

    return {
      success: true,
      resultMessage: 'Published to TikTok via native TikTok Studio engine.',
      screenshotBase64: proofBuffer ? proofBuffer.toString('base64') : undefined,
    };
  }

  private async waitForPostConfirmation(page: Page, onProgress: (msg: string) => void): Promise<void> {
    onProgress('[TikTokNode] Waiting for TikTok publication confirmation...');
    const successSelectors = [
      'text=/your video is being uploaded/i',
      'text=/your post has been uploaded/i',
      'text=/manage your posts/i',
      'text=/view profile/i',
      'text=/upload another video/i',
      'text=/تم نشر/i',
      'text=/تم الرفع/i',
    ];

    const deadline = Date.now() + 45_000;
    while (Date.now() < deadline) {
      if (page.url().includes('/content') || page.url().includes('/manage')) {
        return;
      }
      for (const sel of successSelectors) {
        if (await page.locator(sel).first().isVisible({ timeout: 400 }).catch(() => false)) {
          return;
        }
      }
      await page.waitForTimeout(1200);
    }
    throw new Error('Timed out waiting for TikTok publication confirmation.');
  }

  private async executeActionOnPage(
    page: Page,
    step: MacroAction,
    content: string,
    mediaFiles: string[],
    onProgress: (msg: string) => void
  ): Promise<void> {
    switch (step.action) {
      case 'navigate':
        if (step.url) {
          await page.goto(sanitizeTikTokUrl(step.url), {
            waitUntil: 'domcontentloaded',
            timeout: 45000,
          });
        }
        break;
      case 'click':
        if (step.selector) {
          await page.locator(step.selector).first().click({ timeout: 8000 });
        }
        break;
      case 'type':
        if (step.selector) {
          const el = page.locator(step.selector).first();
          await el.click({ timeout: 8000 });
          await page.keyboard.insertText(step.value || content);
        }
        break;
      case 'upload':
        if (step.selector && mediaFiles.length > 0) {
          await page
            .locator(step.selector)
            .first()
            .setInputFiles(mediaFiles.length === 1 ? mediaFiles[0] : mediaFiles);
        }
        break;
      case 'wait':
        await page.waitForTimeout(Math.min(Number(step.value) || 2000, 15000));
        break;
      default:
        onProgress(`[TikTokNode] Skipping unsupported macro action: ${step.action}`);
    }
  }
}
