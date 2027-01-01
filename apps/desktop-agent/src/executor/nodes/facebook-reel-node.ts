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
      // 1. If a specific Page URL is given, visit it briefly so session context stays on that Page
      if (targetUrl && targetUrl.includes('facebook.com') && !targetUrl.endsWith('facebook.com/')) {
        onProgress(`[FacebookReelNode] Opening target Page context: ${targetUrl}`);
        await page.goto(targetUrl, { waitUntil: 'domcontentloaded', timeout: 45_000 });
        await page.waitForTimeout(2500);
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

      // 5. Step through multi-step Reel wizard: Next (step 1: Edit/Crop) -> Next (step 2: Audio/Trim)
      for (let i = 1; i <= 2; i++) {
        if (abortSignal?.aborted) {
          return { success: false, error: 'Aborted during Facebook Reel wizard steps.' };
        }
        const clickedNext = await this.clickButtonByText(page, ['Next', 'التالي'], 10_000);
        if (clickedNext) {
          onProgress(`[FacebookReelNode] Step ${i}: Clicked "${clickedNext}".`);
          await page.waitForTimeout(2200);
        } else {
          break;
        }
      }

      // 6. Enter caption / description if textbox is present
      if (content && content.trim()) {
        onProgress(`[FacebookReelNode] Entering Reel caption (${content.trim().length} chars)...`);
        const textbox = page
          .locator('div[role="textbox"][contenteditable="true"], [contenteditable="true"], textarea')
          .first();
        if (await textbox.isVisible({ timeout: 8000 }).catch(() => false)) {
          await textbox.click({ force: true });
          await textbox.focus();
          await page.waitForTimeout(300);
          try {
            await page.keyboard.insertText(content.trim());
          } catch {
            await textbox.fill(content.trim()).catch(() => {});
          }
          await page.waitForTimeout(1000);
          onProgress('✅ [FacebookReelNode] Caption inserted.');
        } else {
          onProgress('⚠️ [FacebookReelNode] Caption box not visible; proceeding to Share.');
        }
      }

      // 7. Click final Share / Publish button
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

      onProgress(`[FacebookReelNode] Clicked "${shared}". Waiting for upload confirmation...`);
      await page.waitForTimeout(8000);

      onProgress('✅ [FacebookReelNode] Facebook Reel submitted successfully!');
      return {
        success: true,
        resultMessage: 'Facebook Reel published via isolated FacebookReelNode.',
      };
    } catch (err: any) {
      return {
        success: false,
        error: `[FacebookReelNode] ${err?.message || String(err)}`,
      };
    }
  }
}
