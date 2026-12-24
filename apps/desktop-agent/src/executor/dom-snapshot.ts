import { Page } from 'playwright';

export interface InteractiveElementInfo {
  index: number;
  tag: string;
  role?: string;
  type?: string;
  ariaLabel?: string;
  placeholder?: string;
  text?: string;
  inDialog?: boolean;
  x: number;
  y: number;
  w: number;
  h: number;
  selector: string;
}

export interface DomSnapshot {
  url: string;
  title: string;
  viewport: { width: number; height: number };
  dialogs: string[];
  elements: InteractiveElementInfo[];
}

export interface DriverActionResult {
  handled: boolean;
  resolvedSelector?: string;
}

/**
 * Captures a compact, ranked snapshot of visible interactive elements in the active page.
 * Elements inside visible `role="dialog"` modals are prioritized FIRST so popups
 * (e.g. "Turn on Notifications", "Not Now", "Next", "Share") are never cut off.
 */
export async function captureInteractiveDomSnapshot(
  page: Page,
  maxElements = 65
): Promise<DomSnapshot> {
  const url = page.url();
  const title = await page.title().catch(() => '');
  const viewport = page.viewportSize() || { width: 1280, height: 800 };

  try {
    const result = await page.evaluate((limit: number) => {
      const vw = window.innerWidth || 1280;
      const vh = window.innerHeight || 800;

      const escapeAttr = (val: string) => val.replace(/\\/g, '\\\\').replace(/"/g, '\\"');

      const buildSelector = (el: Element): string => {
        const tag = el.tagName.toLowerCase();
        const aria = el.getAttribute('aria-label')?.trim();
        if (aria && aria.length <= 60) {
          return `${tag}[aria-label="${escapeAttr(aria)}"]`;
        }
        const testId = el.getAttribute('data-testid')?.trim();
        if (testId) {
          return `[data-testid="${escapeAttr(testId)}"]`;
        }
        const placeholder = el.getAttribute('placeholder')?.trim() || el.getAttribute('aria-placeholder')?.trim();
        if (placeholder && placeholder.length <= 50) {
          const attr = el.hasAttribute('placeholder') ? 'placeholder' : 'aria-placeholder';
          return `${tag}[${attr}="${escapeAttr(placeholder)}"]`;
        }
        const role = el.getAttribute('role')?.trim();
        const name = el.getAttribute('name')?.trim();
        if (name && tag === 'input') {
          return `input[name="${escapeAttr(name)}"]`;
        }
        if (tag === 'input' && el.getAttribute('type') === 'file') {
          return 'input[type="file"]';
        }
        const text = (el.textContent || '').replace(/\s+/g, ' ').trim();
        if (text && text.length <= 35 && (tag === 'button' || tag === 'a' || role === 'button' || role === 'menuitem')) {
          const rolePart = role && tag !== 'button' && tag !== 'a' ? `[role="${role}"]` : '';
          return `${tag}${rolePart}:has-text("${escapeAttr(text)}")`;
        }
        return role ? `${tag}[role="${role}"]` : tag;
      };

      const isTrulyVisible = (el: Element): DOMRect | null => {
        const style = window.getComputedStyle(el);
        if (style.display === 'none' || style.visibility === 'hidden' || parseFloat(style.opacity || '1') === 0) {
          return null;
        }
        const rect = el.getBoundingClientRect();
        if (rect.width < 8 || rect.height < 8) return null;
        if (rect.bottom < 0 || rect.right < 0 || rect.top > vh + 50 || rect.left > vw + 50) return null;
        return rect;
      };

      // Capture visible modal dialogs
      const dialogEls = Array.from(document.querySelectorAll('div[role="dialog"], div[aria-modal="true"]')).filter(
        (d) => isTrulyVisible(d) !== null
      );
      const dialogs = dialogEls
        .map((d) => (d.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 180))
        .filter(Boolean)
        .slice(0, 4);

      const candidateSelectors = [
        'button',
        'a[href]',
        'a[role="link"]',
        '[role="button"]',
        '[role="menuitem"]',
        '[role="textbox"]',
        '[contenteditable="true"]',
        'input',
        'textarea',
        'svg[aria-label]',
      ].join(', ');

      const rawEls = Array.from(document.querySelectorAll(candidateSelectors));
      const seenCoords = new Set<string>();

      interface RawItem {
        inDialog: boolean;
        score: number;
        tag: string;
        role?: string;
        type?: string;
        ariaLabel?: string;
        placeholder?: string;
        text?: string;
        x: number;
        y: number;
        w: number;
        h: number;
        selector: string;
      }

      const items: RawItem[] = [];

      for (const el of rawEls) {
        const tag = el.tagName.toLowerCase();
        // Always include file inputs even if hidden (needed for upload)
        const isFileInput = tag === 'input' && el.getAttribute('type') === 'file';
        let rect: DOMRect | null = isFileInput ? el.getBoundingClientRect() : isTrulyVisible(el);
        if (!rect && !isFileInput) continue;

        const inDialog = dialogEls.some((d) => d.contains(el));
        const ariaLabel = el.getAttribute('aria-label')?.replace(/\s+/g, ' ').trim().slice(0, 60) || undefined;
        const placeholder =
          (el.getAttribute('placeholder') || el.getAttribute('aria-placeholder'))?.trim().slice(0, 60) || undefined;
        const role = el.getAttribute('role')?.trim() || undefined;
        const type = el.getAttribute('type')?.trim() || undefined;
        const rawText = tag === 'svg' ? '' : (el.textContent || '').replace(/\s+/g, ' ').trim();
        const text = rawText ? rawText.slice(0, 50) : undefined;

        // Skip noisy empty wrappers without label, placeholder, text, or file input
        if (!isFileInput && !ariaLabel && !placeholder && !text && tag !== 'input' && tag !== 'textarea') {
          continue;
        }

        const x = rect ? Math.round(rect.left + rect.width / 2) : 0;
        const y = rect ? Math.round(rect.top + rect.height / 2) : 0;
        const w = rect ? Math.round(rect.width) : 0;
        const h = rect ? Math.round(rect.height) : 0;

        // Deduplicate nearly identical overlapping hits (unless file input)
        if (!isFileInput) {
          const coordKey = `${Math.round(x / 10)}_${Math.round(y / 10)}_${ariaLabel || text || ''}`;
          if (seenCoords.has(coordKey)) continue;
          seenCoords.add(coordKey);
        }

        // Priority scoring: dialogs > file inputs > labeled action buttons > nav icons
        let score = 0;
        if (inDialog) score += 100;
        if (isFileInput) score += 80;
        if (ariaLabel) score += 40;
        if (placeholder) score += 35;
        if (role === 'textbox' || tag === 'textarea' || el.getAttribute('contenteditable') === 'true') score += 30;
        if (tag === 'button' || role === 'button' || role === 'menuitem') score += 20;
        if (x < 120) score += 15; // Left navigation rail (Instagram / Facebook / TikTok)

        items.push({
          inDialog,
          score,
          tag,
          role,
          type,
          ariaLabel,
          placeholder,
          text,
          x,
          y,
          w,
          h,
          selector: buildSelector(el),
        });
      }

      items.sort((a, b) => b.score - a.score);
      const selected = items.slice(0, limit).map((item, idx) => ({
        index: idx + 1,
        ...item,
      }));

      return { dialogs, elements: selected };
    }, maxElements);

    return {
      url,
      title,
      viewport,
      dialogs: result.dialogs,
      elements: result.elements,
    };
  } catch {
    return { url, title, viewport, dialogs: [], elements: [] };
  }
}

/**
 * Executes an AI Driver instruction using exact coordinates (`elementIndex` or `click_at`)
 * whenever provided — eliminating hidden-element and bad CSS selector failures!
 * Returns `{ handled: false }` if the instruction should fall back to selector-based execution.
 */
export async function tryExecuteSnapshotAction(
  page: Page,
  instruction: any,
  snapshot: DomSnapshot | null,
  content: string,
  onProgress?: (msg: string) => void
): Promise<DriverActionResult> {
  if (!instruction) return { handled: false };

  const action = String(instruction.action || '').toLowerCase();
  const idx = typeof instruction.elementIndex === 'number' ? instruction.elementIndex : null;
  const matched = idx && snapshot ? snapshot.elements.find((e) => e.index === idx) : undefined;

  if (action === 'click_at' && typeof instruction.x === 'number' && typeof instruction.y === 'number') {
    onProgress?.(`[AI Driver] Clicking exact coordinates (${Math.round(instruction.x)}, ${Math.round(instruction.y)})`);
    await page.mouse.click(instruction.x, instruction.y);
    await page.waitForTimeout(1800);
    return { handled: true, resolvedSelector: instruction.selector || undefined };
  }

  if (matched && action === 'click') {
    onProgress?.(
      `[AI Driver] Clicking element [#${matched.index}] ${matched.tag}${matched.ariaLabel ? ` aria-label="${matched.ariaLabel}"` : ''}${matched.text ? ` "${matched.text}"` : ''} @ (${matched.x}, ${matched.y})`
    );
    await page.mouse.click(matched.x, matched.y);
    await page.waitForTimeout(1800);
    return { handled: true, resolvedSelector: matched.selector };
  }

  if (matched && action === 'type') {
    const textToType = content || instruction.value || '';
    if (!textToType.trim()) return { handled: true, resolvedSelector: matched.selector };
    onProgress?.(`[AI Driver] Typing into element [#${matched.index}] ${matched.selector} @ (${matched.x}, ${matched.y})`);
    await page.mouse.click(matched.x, matched.y);
    await page.waitForTimeout(350);
    try {
      await page.keyboard.insertText(textToType);
    } catch {
      await page.keyboard.type(textToType, { delay: 10 });
    }
    await page.waitForTimeout(1000);
    return { handled: true, resolvedSelector: matched.selector };
  }

  return { handled: false };
}
