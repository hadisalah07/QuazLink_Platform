import { Page } from 'playwright';
import { IPlatformNode, NodeExecutionParams, NodeExecutionResult } from './base-node';

/**
 * Isolated Facebook Reels Publishing Node (`facebook_reel`).
 * Strictly decoupled from `facebook-node.ts` (regular feed posts),
 * `instagram-node.ts`, `whatsapp-node.ts`, and `tiktok-node.ts`.
 *
 * Dedicated flow:
 * 1. Opens Facebook Reels Creator (`https://www.facebook.com/reels/create`) directly
 *    (or the target Page first if provided).
 * 2. Injects the `.mp4` vertical video into the video `<input type="file">`.
 * 3. Verifies `<video>` preview rendered (NOT just `<img>`).
 * 4. Steps through Facebook's multi-step wizard: Next -> Next -> Caption -> Share / Publish.
 */
export class FacebookReelNode implements IPlatformNode {
  public readonly platform = 'facebook_reel';

  private async clickButtonByText(
    page: Page,
    labels: string[],
    timeoutMs = 8000
  ): Promise<string | null> {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      const clicked = await page.evaluate((targetLabels: string[]) => {
        const lowerTargets = targetLabels.map((l) => l.toLowerCase());
        const candidates = Array.from(
          document.querySelectorAll('div[role="button"], button, [aria-label]')
        ) as HTMLElement[];

        for (const el of candidates) {
          const rect = el.getBoundingClientRect();
          const style = window.getComputedStyle(el);
          if (
            rect.width < 24 ||
            rect.height < 20 ||
            style.display === 'none' ||
            style.visibility === 'hidden' ||
            el.getAttribute('aria-disabled') === 'true'
          ) {
            continue;
          }

          const txt = (el.innerText || '').trim().toLowerCase();
          const aria = (el.getAttribute('aria-label') || '').trim().toLowerCase();

          if (lowerTargets.some((t) => txt === t || aria === t)) {
            el.scrollIntoView({ block: 'center' });
            el.click();
            return el.innerText?.trim() || el.getAttribute('aria-label') || 'button';
          }
        }
        return null;
      }, labels);

      if (clicked) return clicked;
      await page.waitForTimeout(600);
    }
    return null;
  }

  private async dismissPopups(page: Page, onProgress: (msg: string) => void): Promise<boolean> {
    const clicked = await page.evaluate(() => {
      const dismissLabels = [
        'not now',
        'ليس الآن',
        'maybe later',
        'لاحقاً',
        'skip',
        'تخطي',
        'close',
        'إغلاق',
      ];
      const dialogs = Array.from(document.querySelectorAll('div[role="dialog"]'));
      for (const dialog of dialogs.reverse()) {
        const dRect = dialog.getBoundingClientRect();
        const dStyle = window.getComputedStyle(dialog);
        if (dRect.width < 100 || dRect.height < 80 || dStyle.display === 'none' || dStyle.visibility === 'hidden') {
          continue;
        }
        const text = (dialog.textContent || '').toLowerCase();
        // Only dismiss upsell / contact / boost popups (never the main Create Reel dialog)
        const isUpsellPopup =
          text.includes('add a whatsapp button') ||
          text.includes('make it easier to contact you') ||
          text.includes('whatsapp') ||
          text.includes('boost') ||
          text.includes('ترويج') ||
          text.includes('not now') ||
          text.includes('ليس الآن');
        if (!isUpsellPopup) continue;

        const buttons = Array.from(
          dialog.querySelectorAll('div[role="button"], button, [aria-label]')
        ) as HTMLElement[];
        for (const btn of buttons) {
          const r = btn.getBoundingClientRect();
          if (r.width < 16 || r.height < 16) continue;
          const txt = (btn.innerText || '').trim().toLowerCase();
          const aria = (btn.getAttribute('aria-label') || '').trim().toLowerCase();
          if (dismissLabels.some((lbl) => txt === lbl || aria === lbl)) {
            btn.click();
            return btn.innerText?.trim() || btn.getAttribute('aria-label') || 'Not now';
          }
        }
      }
      return null;
    });

    if (clicked) {
      onProgress(`[FacebookReelNode] Dismissed Facebook popup via "${clicked}".`);
      await page.waitForTimeout(1200);
      return true;
    }
    return false;
  }

  public async execute(params: NodeExecutionParams): Promise<NodeExecutionResult> {
    const { page, content, images, targetUrl, onProgress, abortSignal } = params;

    if (abortSignal?.aborted) {
      return { success: false, error: 'Aborted before FacebookReelNode execution.' };
    }

    const videoFiles = (images || []).filter((f) => /\.mp4($|\?)/i.test(f));
    if (videoFiles.length === 0) {
      return {
        success: false,
        error: '[FacebookReelNode] No .mp4 video file provided for Facebook Reel publishing.',
      };
    }
    const videoFile = videoFiles[0];

    try {
      // 1. If a specific Page URL is given, visit its /reels/ tab briefly to:
      //    (a) keep session context on that Page, and
      //    (b) snapshot existing Reel IDs so our Execution Proof ONLY opens the NEW Reel (never an old one!).
      const cleanBase =
        targetUrl && targetUrl.includes('facebook.com') && !targetUrl.endsWith('facebook.com/')
          ? targetUrl.split('?')[0].replace(/\/+$/, '')
          : '';
      const existingReelIds = new Set<string>();
      if (cleanBase) {
        const reelsTabUrl = `${cleanBase}/reels/`;
        onProgress(`[FacebookReelNode] Snapshotting existing Reels on ${reelsTabUrl}`);
        await page.goto(reelsTabUrl, { waitUntil: 'domcontentloaded', timeout: 45_000 });
        await page.waitForTimeout(3000);
        const ids = await page.evaluate(() => {
          const out: string[] = [];
          const links = Array.from(document.querySelectorAll('a[href*="/reel/"]')) as HTMLAnchorElement[];
          for (const a of links) {
            const m = a.href.match(/\/reel\/(\d+)/);
            if (m && m[1]) out.push(m[1]);
          }
          return Array.from(new Set(out));
        });
        for (const id of ids) existingReelIds.add(id);
        onProgress(`[FacebookReelNode] Captured ${existingReelIds.size} existing Reel ID(s) before upload.`);
      }

      // 2. Open dedicated Reels Creator directly
      onProgress('[FacebookReelNode] Navigating to Facebook Reels Creator (/reels/create)...');
      await page.goto('https://www.facebook.com/reels/create', {
        waitUntil: 'domcontentloaded',
        timeout: 45_000,
      });
      await page.waitForTimeout(3500);

      // 3. Attach MP4 video file
      onProgress(`[FacebookReelNode] Uploading Reel MP4: ${videoFile}`);
      const fileInput = page.locator('input[type="file"][accept*="video"], input[type="file"]').first();
      await fileInput.waitFor({ state: 'attached', timeout: 15_000 });
      await fileInput.setInputFiles(videoFile);

      // 4. Verify <video> preview element rendered (crucial for Reels, NOT just <img>)
      onProgress('[FacebookReelNode] Waiting for <video> preview to render...');
      const videoVerified = await page
        .waitForFunction(
          () => {
            const vids = Array.from(document.querySelectorAll('video'));
            return vids.some((v) => {
              const r = v.getBoundingClientRect();
              return r.width > 40 && r.height > 40;
            });
          },
          { timeout: 25_000 }
        )
        .then(() => true)
        .catch(() => false);

      if (!videoVerified) {
        onProgress('⚠️ [FacebookReelNode] <video> element not detected yet; checking Next button readiness...');
      } else {
        onProgress('✅ [FacebookReelNode] <video> preview verified.');
      }

      await page.waitForTimeout(2000);

      // 5. Enter caption & hashtags RIGHT HERE on the "Edit" step ("Describe your reel..." sits ABOVE Uploaded media!)
      //    Facebook's new Create Reel UI places the caption box on Edit BEFORE clicking Next -> Settings.
      const enterCaption = async (): Promise<boolean> => {
        if (!content || !content.trim()) return true;
        const cleanCaption = content.trim();
        await this.dismissPopups(page, onProgress);

        const captionCandidates = [
          page.locator('div[role="textbox"][aria-label*="Describe" i]:visible'),
          page.locator('div[role="textbox"][aria-label*="وصف" i]:visible'),
          page.locator('[aria-placeholder*="Describe" i]:visible'),
          page.locator('[aria-placeholder*="وصف" i]:visible'),
          page.locator('[placeholder*="Describe" i]:visible'),
          page.locator('[placeholder*="وصف" i]:visible'),
          page.locator('div[role="textbox"][contenteditable="true"]:visible'),
          page.locator('[contenteditable="true"]:visible'),
          page.locator('textarea:visible'),
        ];

        let targetBox = null as any;
        for (const loc of captionCandidates) {
          const count = await loc.count().catch(() => 0);
          if (count > 0) {
            const candidate = loc.first();
            if (await candidate.isVisible({ timeout: 2000 }).catch(() => false)) {
              targetBox = candidate;
              break;
            }
          }
        }

        if (!targetBox) return false;

        onProgress(`[FacebookReelNode] Typing caption & hashtags (${cleanCaption.length} chars) into "Describe your reel..."`);
        await targetBox.scrollIntoViewIfNeeded().catch(() => {});
        await targetBox.click({ force: true });
        await targetBox.focus().catch(() => {});
        await page.waitForTimeout(350);

        try {
          await page.keyboard.insertText(cleanCaption);
        } catch {
          await targetBox.fill(cleanCaption).catch(() => {});
        }
        await page.waitForTimeout(700);

        let typedLen = (await targetBox.innerText().catch(() => '')).trim().length;
        if (typedLen < Math.min(10, cleanCaption.length)) {
          await page.evaluate((text: string) => {
            const el = document.activeElement as HTMLElement | null;
            if (el && (el.isContentEditable || el.getAttribute('role') === 'textbox')) {
              document.execCommand('insertText', false, text);
            } else {
              const boxes = Array.from(
                document.querySelectorAll('div[role="textbox"][contenteditable="true"], [aria-placeholder*="Describe" i]')
              ) as HTMLElement[];
              const vis = boxes.find((b) => b.getBoundingClientRect().width > 80);
              if (vis) {
                vis.focus();
                document.execCommand('insertText', false, text);
              }
            }
          }, cleanCaption);
          await page.waitForTimeout(700);
          typedLen = (await targetBox.innerText().catch(() => '')).trim().length;
        }

        if (typedLen > 0) {
          onProgress(`✅ [FacebookReelNode] Caption & hashtags verified inside box (${typedLen} chars).`);
          return true;
        }
        return false;
      };

      let captionEntered = await enterCaption();

      // 6. Step through Reel wizard: Edit -> Settings (clicking Next)
      for (let i = 1; i <= 2; i++) {
        if (abortSignal?.aborted) {
          return { success: false, error: 'Aborted during Facebook Reel wizard steps.' };
        }
        await this.dismissPopups(page, onProgress);
        const clickedNext = await this.clickButtonByText(page, ['Next', 'التالي'], 10_000);
        if (clickedNext) {
          onProgress(`[FacebookReelNode] Step ${i}: Clicked "${clickedNext}".`);
          await page.waitForTimeout(2200);
        } else {
          break;
        }
      }

      // Dismiss any "Add WhatsApp button" / upsell modal right after landing on Settings step
      await this.dismissPopups(page, onProgress);

      // Fallback: if caption box wasn't found on Edit step, try entering it on Settings step
      if (!captionEntered && content && content.trim()) {
        onProgress('[FacebookReelNode] Retrying caption entry on Settings step...');
        captionEntered = await enterCaption();
        if (!captionEntered) {
          onProgress('⚠️ [FacebookReelNode] Caption box stayed empty on both Edit & Settings steps!');
        }
      }

      // 7. Click final Share / Publish button (dismissing any late upsell popup first)
      await this.dismissPopups(page, onProgress);
      onProgress('[FacebookReelNode] Clicking Share / Publish Reel button...');
      const shared = await this.clickButtonByText(
        page,
        ['Share', 'Share reel', 'Publish', 'Post', 'مشاركة', 'نشر', 'مشاركة المقطع'],
        15_000
      );
      if (!shared) {
        return {
          success: false,
          error: '[FacebookReelNode] Could not find final Share/Publish button on Facebook Reels Creator.',
        };
      }

      onProgress(`[FacebookReelNode] Clicked "${shared}". Waiting for upload confirmation & dismissing popups...`);

      // 8. Actively verify publication (up to 45s) instead of returning success blindly
      const confirmDeadline = Date.now() + 45_000;
      let confirmed = false;
      let retriedShare = false;

      while (Date.now() < confirmDeadline) {
        if (abortSignal?.aborted) {
          return { success: false, error: 'Aborted while waiting for Facebook Reel publish confirmation.' };
        }

        // Handle post-click popups (e.g. "Make it easier to contact you -> Add WhatsApp button / Not now")
        const dismissed = await this.dismissPopups(page, onProgress);
        if (dismissed && !retriedShare) {
          retriedShare = true;
          const retryBtn = await this.clickButtonByText(
            page,
            ['Share', 'Share reel', 'Publish', 'Post', 'مشاركة', 'نشر', 'مشاركة المقطع'],
            4000
          );
          if (retryBtn) {
            onProgress(`[FacebookReelNode] Re-clicked "${retryBtn}" after dismissing popup.`);
          }
        }

        const state = await page.evaluate(() => {
          const url = window.location.href;
          const bodyText = (document.body?.innerText || '').toLowerCase();
          const leftCreator = !url.includes('/reels/create');
          const hasConfirmToast =
            bodyText.includes('your reel is shared') ||
            bodyText.includes('reel has been shared') ||
            bodyText.includes('reel posted') ||
            bodyText.includes('video is processing') ||
            bodyText.includes('تمت مشاركة') ||
            bodyText.includes('تم نشر') ||
            bodyText.includes('جاري معالجة');
          return { leftCreator, hasConfirmToast, url };
        });

        if (state.leftCreator || state.hasConfirmToast) {
          confirmed = true;
          onProgress(
            state.leftCreator
              ? `✅ [FacebookReelNode] Confirmed: left /reels/create -> ${state.url}`
              : '✅ [FacebookReelNode] Confirmed: Facebook Reel publish/processing toast detected.'
          );
          break;
        }

        await page.waitForTimeout(1500);
      }

      if (!confirmed) {
        return {
          success: false,
          error:
            '[FacebookReelNode] Still on /reels/create after 45s without confirmation toast (popup or copyright check may have blocked publish).',
        };
      }

      // 9. Before-vs-After Reel ID Diff: poll <page>/reels/ up to 60s for a BRAND-NEW Reel ID
      //    NOT present in existingReelIds. NEVER open an old Reel as fake proof!
      let screenshotBase64: string | undefined;
      let newReelUrl: string | null = null;
      try {
        if (cleanBase) {
          const reelsTabUrl = `${cleanBase}/reels/`;
          const pollDeadline = Date.now() + 60_000;
          let attempt = 0;

          while (Date.now() < pollDeadline) {
            if (abortSignal?.aborted) break;
            attempt++;
            onProgress(`[FacebookReelNode] Checking ${reelsTabUrl} for new Reel ID (attempt ${attempt})...`);
            await page.goto(reelsTabUrl, { waitUntil: 'domcontentloaded', timeout: 30_000 });
            await page.waitForTimeout(4500);
            await page.evaluate(() => window.scrollBy(0, 380)).catch(() => {});
            await page.waitForTimeout(1000);

            const foundNew = await page.evaluate((knownIds: string[]) => {
              const known = new Set(knownIds);
              const links = Array.from(document.querySelectorAll('a[href*="/reel/"]')) as HTMLAnchorElement[];
              for (const a of links) {
                const m = a.href.match(/\/reel\/(\d+)/);
                if (m && m[1] && !known.has(m[1])) {
                  return { id: m[1], href: `https://www.facebook.com/reel/${m[1]}/` };
                }
              }
              return null;
            }, Array.from(existingReelIds));

            if (foundNew) {
              newReelUrl = foundNew.href;
              onProgress(`✅ [FacebookReelNode] Found BRAND-NEW Reel ${foundNew.href} — opening for exact proof!`);
              await page.goto(foundNew.href, { waitUntil: 'domcontentloaded', timeout: 30_000 });
              await page.waitForTimeout(4500);
              break;
            }

            if (Date.now() + 7000 < pollDeadline) {
              await page.waitForTimeout(3500);
            }
          }
        }
        const buf = await page.screenshot({ type: 'jpeg', quality: 75, fullPage: false });
        screenshotBase64 = `data:image/jpeg;base64,${buf.toString('base64')}`;
      } catch {
        // Non-fatal: publish already succeeded
      }

      return {
        success: true,
        resultMessage: newReelUrl
          ? `Facebook Reel published & verified: ${newReelUrl}`
          : 'Facebook Reel uploaded & confirmed (still processing on Facebook — Reels grid captured without opening an older Reel).',
        screenshotBase64,
      };
    } catch (err: any) {
      return {
        success: false,
        error: `[FacebookReelNode] ${err?.message || String(err)}`,
      };
    }
  }
}
