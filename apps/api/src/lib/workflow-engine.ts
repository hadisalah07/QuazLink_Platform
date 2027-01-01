import crypto from 'crypto';
import prisma from '../prisma';
import { fetchProducts } from './catalog/fetchProducts';
import { generateAdCopyForProduct, type AdCopyOptions } from '../routes/ai';
import { reelVideoNode } from '../services/nodes/reel-video-node';
import { generateVideoAdScript } from '../services/videoAdService';
import { dispatchRenderToLocalRunner, findOnlineRenderRunner } from '../ws/gateway';
import { dispatchJobToLocalRunner } from '../ws/gateway';
import { liveHub } from '../ws/liveHub';
import { telegramService } from '../services/telegramService';

const runningWorkflows = new Set<string>();
const workflowLiveStatus = new Map<
  string,
  { stage: string; percent?: number; updatedAt: number; logs: string[] }
>();
let schedulerStarted = false;

export function isWorkflowRunning(workflowId: string): boolean {
  return runningWorkflows.has(workflowId);
}

export function setWorkflowLiveStatus(workflowId: string, stage: string, percent?: number): void {
  const prev = workflowLiveStatus.get(workflowId);
  const timeStr = new Date().toLocaleTimeString('en-GB', {
    timeZone: 'Africa/Cairo',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
  const logs = prev ? [...prev.logs] : [];
  const lastRaw = logs[logs.length - 1] || '';
  if (!lastRaw.endsWith(`] ${stage}`)) {
    logs.push(`[${timeStr}] ${stage}`);
  }
  const trimmed = logs.length > 8 ? logs.slice(-8) : logs;
  workflowLiveStatus.set(workflowId, { stage, percent, updatedAt: Date.now(), logs: trimmed });
}

export function getWorkflowLiveStatus(
  workflowId: string
): { stage: string; percent?: number; updatedAt: number; logs: string[] } | null {
  return workflowLiveStatus.get(workflowId) || null;
}

export function clearWorkflowLiveStatus(workflowId: string): void {
  workflowLiveStatus.delete(workflowId);
}

async function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<T>((_, reject) => {
        timer = setTimeout(() => reject(new Error(`${label} timed out after ${Math.round(ms / 1000)}s`)), ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export function normalizeProductTitle(title: string): string {
  return String(title || '')
    .replace(/^[\s/\\-]+|[\s/\\-]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

export function getPrimaryProductImage(product: any): string {
  if (Array.isArray(product?.images)) {
    for (const img of product.images) {
      if (typeof img === 'string' && img.trim()) return img.trim();
    }
  }
  if (typeof product?.imageUrl === 'string' && product.imageUrl.trim()) {
    return product.imageUrl.trim();
  }
  return '';
}

export function normalizeImageSignature(imageUrl: string): string {
  const raw = String(imageUrl || '').trim();
  if (!raw) return '';
  try {
    const parsed = new URL(raw);
    return `${parsed.origin}${parsed.pathname}`.toLowerCase();
  } catch {
    return raw.split('?')[0].split('#')[0].trim().toLowerCase();
  }
}

export function buildProductKey(product: any): string {
  const normTitle = normalizeProductTitle(product?.title || '');
  const idStr = product?.id ? String(product.id).trim() : '';
  const imgSig = normalizeImageSignature(getPrimaryProductImage(product));

  // Distinguish primarily by image/shape so same-ID or same-title variants with different images are never ignored
  if (imgSig) {
    const imgHash = crypto.createHash('sha1').update(imgSig).digest('hex').slice(0, 12);
    return `${normTitle || 'item'}::img:${imgHash}`;
  }
  if (idStr) {
    return `${normTitle || 'item'}::id:${idStr}`;
  }
  return normTitle || 'unknown-product';
}

export async function syncWorkflowNewArrivals(workflow: {
  id: string;
  knownProductKeys?: unknown;
  priorityQueueKeys?: unknown;
}, products: any[]): Promise<{ knownProductKeys: string[]; priorityQueueKeys: string[]; newlyDiscoveredCount: number }> {
  if (!Array.isArray(products) || products.length === 0) {
    const existingKnown = Array.isArray(workflow.knownProductKeys)
      ? workflow.knownProductKeys.filter((k): k is string => typeof k === 'string')
      : [];
    const existingPriority = Array.isArray(workflow.priorityQueueKeys)
      ? workflow.priorityQueueKeys.filter((k): k is string => typeof k === 'string')
      : [];
    return { knownProductKeys: existingKnown, priorityQueueKeys: existingPriority, newlyDiscoveredCount: 0 };
  }

  const catalogKeys: string[] = [];
  const catalogKeySet = new Set<string>();
  for (const p of products) {
    const key = buildProductKey(p);
    if (!catalogKeySet.has(key)) {
      catalogKeySet.add(key);
      catalogKeys.push(key);
    }
  }

  // First-time baseline initialization for existing/new workflows: treat current catalog as known
  if (!Array.isArray(workflow.knownProductKeys)) {
    await prisma.workflow.update({
      where: { id: workflow.id },
      data: {
        knownProductKeys: catalogKeys,
        priorityQueueKeys: [],
      },
    }).catch(() => {});
    return { knownProductKeys: catalogKeys, priorityQueueKeys: [], newlyDiscoveredCount: 0 };
  }

  const knownSet = new Set<string>(
    workflow.knownProductKeys.filter((k): k is string => typeof k === 'string')
  );
  const existingPriority = Array.isArray(workflow.priorityQueueKeys)
    ? workflow.priorityQueueKeys.filter((k): k is string => typeof k === 'string' && catalogKeySet.has(k))
    : [];
  const prioritySet = new Set<string>(existingPriority);

  const newlyDiscovered: string[] = [];
  for (const key of catalogKeys) {
    if (!knownSet.has(key)) {
      knownSet.add(key);
      if (!prioritySet.has(key)) {
        prioritySet.add(key);
        existingPriority.push(key);
      }
      newlyDiscovered.push(key);
    }
  }

  const updatedKnown = Array.from(knownSet);
  const prevPriorityArr = Array.isArray(workflow.priorityQueueKeys)
    ? workflow.priorityQueueKeys.filter((k): k is string => typeof k === 'string')
    : [];
  const priorityChanged =
    existingPriority.length !== prevPriorityArr.length ||
    existingPriority.some((k, idx) => prevPriorityArr[idx] !== k);

  if (newlyDiscovered.length > 0 || priorityChanged) {
    await prisma.workflow.update({
      where: { id: workflow.id },
      data: {
        knownProductKeys: updatedKnown,
        priorityQueueKeys: existingPriority,
      },
    }).catch(() => {});
    if (newlyDiscovered.length > 0) {
      console.log(`🆕 [WorkflowEngine] Queued ${newlyDiscovered.length} new product(s) as Up Next for workflow ${workflow.id}`);
    }
  }

  return {
    knownProductKeys: updatedKnown,
    priorityQueueKeys: existingPriority,
    newlyDiscoveredCount: newlyDiscovered.length,
  };
}

export async function pickNextUnpublishedProduct(workflow: {
  id: string;
  currentCycle: number;
  lastProductIndex: number;
  selectionMode: string;
  priorityQueueKeys?: unknown;
}, products: any[]) {
  const currentCycle = workflow.currentCycle || 1;
  const history = await prisma.workflowPublishedProduct.findMany({
    where: { workflowId: workflow.id, cycle: currentCycle },
    select: { productKey: true, productId: true, productTitle: true, imageUrl: true },
  });

  const doneKeys = new Set<string>();
  const doneImageSigs = new Set<string>();
  const doneImagelessIds = new Set<string>();
  const doneImagelessTitles = new Set<string>();

  for (const h of history) {
    if (h.productKey) doneKeys.add(h.productKey);
    const hImgSig = normalizeImageSignature(h.imageUrl || '');
    if (hImgSig) {
      doneImageSigs.add(hImgSig);
    } else {
      if (h.productId) doneImagelessIds.add(String(h.productId).trim());
      if (h.productTitle) doneImagelessTitles.add(normalizeProductTitle(h.productTitle));
    }
  }

  const isPublished = (p: any) => {
    const key = buildProductKey(p);
    if (doneKeys.has(key)) return true;

    const imgSig = normalizeImageSignature(getPrimaryProductImage(p));
    if (imgSig) {
      // Visual-first dedup: same image is deduped even across IDs; different image/shape is never skipped even if ID/title matches
      return doneImageSigs.has(imgSig);
    }

    const idStr = p?.id ? String(p.id).trim() : '';
    const normTitle = normalizeProductTitle(p?.title || '');
    return (idStr ? doneImagelessIds.has(idStr) : false) || (normTitle ? doneImagelessTitles.has(normTitle) : false);
  };

  let activeCycle = currentCycle;
  let unpublished = products.filter((p) => !isPublished(p));

  // If 100% of catalog products have been published in this cycle, automatically roll to next cycle!
  if (unpublished.length === 0 && products.length > 0) {
    activeCycle = currentCycle + 1;
    unpublished = products;
  }

  const unpublishedSet = new Set(unpublished);
  const unpublishedByKey = new Map<string, { product: any; index: number }>();
  for (let i = 0; i < products.length; i++) {
    const p = products[i];
    if (unpublishedSet.has(p)) {
      const k = buildProductKey(p);
      if (!unpublishedByKey.has(k)) {
        unpublishedByKey.set(k, { product: p, index: i });
      }
    }
  }

  const rawPriority = Array.isArray(workflow.priorityQueueKeys) ? workflow.priorityQueueKeys : [];
  const activePriorityKeys = rawPriority.filter(
    (k): k is string => typeof k === 'string' && unpublishedByKey.has(k)
  );

  let selectedProduct: any;
  let selectedIdx = 0;
  let nextIndex = 0;
  let isNewArrival = false;

  if (activePriorityKeys.length > 0) {
    const pickedNew = unpublishedByKey.get(activePriorityKeys[0])!;
    selectedProduct = pickedNew.product;
    selectedIdx = pickedNew.index;
    // Keep normal rotation pointer untouched so regular queue resumes seamlessly after new arrivals!
    nextIndex = products.length > 0 ? (workflow.lastProductIndex || 0) % products.length : 0;
    isNewArrival = true;
  } else if (workflow.selectionMode === 'random') {
    const rIdx = Math.floor(Math.random() * unpublished.length);
    selectedProduct = unpublished[rIdx];
    selectedIdx = Math.max(0, products.indexOf(selectedProduct));
    nextIndex = (selectedIdx + 1) % products.length;
  } else {
    const startIdx = (workflow.lastProductIndex || 0) % products.length;
    for (let offset = 0; offset < products.length; offset++) {
      const idx = (startIdx + offset) % products.length;
      if (unpublishedSet.has(products[idx])) {
        selectedProduct = products[idx];
        selectedIdx = idx;
        break;
      }
    }
    if (!selectedProduct) {
      selectedProduct = unpublished[0];
      selectedIdx = Math.max(0, products.indexOf(selectedProduct));
    }
    nextIndex = (selectedIdx + 1) % products.length;
  }

  return {
    selectedProduct,
    selectedIndex: selectedIdx,
    nextIndex,
    activeCycle,
    isNewArrival,
    newArrivalsQueued: activePriorityKeys.length,
    publishedCountInCycle: activeCycle > currentCycle ? 0 : history.length,
    remainingInCycle: unpublished.length,
    totalProducts: products.length,
  };
}

function getCairoNowParts(date = new Date()) {
  const fmt = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Cairo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  const parts = fmt.formatToParts(date);
  const get = (t: string) => parts.find((p) => p.type === t)?.value || '00';
  const ymd = `${get('year')}-${get('month')}-${get('day')}`;
  const hour = parseInt(get('hour'), 10) % 24;
  const minute = parseInt(get('minute'), 10);
  return { ymd, hour, minute, minutesOfDay: hour * 60 + minute };
}

function addDaysToYmd(ymd: string, days: number): string {
  const [y, m, d] = ymd.split('-').map((n) => parseInt(n, 10));
  const dt = new Date(Date.UTC(y, (m || 1) - 1, (d || 1) + days));
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${dt.getUTCFullYear()}-${pad(dt.getUTCMonth() + 1)}-${pad(dt.getUTCDate())}`;
}

function formatMinutesHHMM(totalMin: number): string {
  const clamped = ((totalMin % 1440) + 1440) % 1440;
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function parseRandomTimeWindow(raw?: string): {
  startMin: number;
  endMin: number;
  startStr: string;
  endStr: string;
} {
  const m = String(raw || '').match(/^(\d{2}):(\d{2})-(\d{2}):(\d{2})$/);
  if (!m) {
    return { startMin: 10 * 60, endMin: 22 * 60, startStr: '10:00', endStr: '22:00' };
  }
  const sH = Math.min(23, Math.max(0, parseInt(m[1], 10)));
  const sM = Math.min(59, Math.max(0, parseInt(m[2], 10)));
  const eH = Math.min(23, Math.max(0, parseInt(m[3], 10)));
  const eM = Math.min(59, Math.max(0, parseInt(m[4], 10)));
  let startMin = sH * 60 + sM;
  let endMin = eH * 60 + eM;
  if (endMin < startMin) {
    // Swap if user entered end before start so window stays valid within the day
    const tmp = startMin;
    startMin = endMin;
    endMin = tmp;
  }
  return {
    startMin,
    endMin,
    startStr: formatMinutesHHMM(startMin),
    endStr: formatMinutesHHMM(endMin),
  };
}

/**
 * Deterministic-per-day randomized minute within [startMin, endMin].
 * Produces a fresh unpredictable time every Cairo calendar day while staying
 * stable across API restarts and matching the UI countdown to the exact minute.
 */
export function computeDailyRandomSlot(
  workflowId: string,
  cairoYmd: string,
  scheduleTime: string
): { minutesOfDay: number; timeStr: string; windowStart: string; windowEnd: string } {
  const win = parseRandomTimeWindow(scheduleTime);
  const span = Math.max(1, win.endMin - win.startMin + 1);
  const hash = crypto
    .createHash('sha256')
    .update(`ql-rand-daily:${workflowId}:${cairoYmd}:${win.startStr}-${win.endStr}`)
    .digest();
  const offset = hash.readUInt32BE(0) % span;
  const minutesOfDay = win.startMin + offset;
  return {
    minutesOfDay,
    timeStr: formatMinutesHHMM(minutesOfDay),
    windowStart: win.startStr,
    windowEnd: win.endStr,
  };
}

export function getNextRandomDailySchedule(
  wf: { id: string; scheduleTime: string; lastScheduledRunAt?: Date | null },
  now = new Date()
) {
  const cairoNow = getCairoNowParts(now);
  const todaySlot = computeDailyRandomSlot(wf.id, cairoNow.ymd, wf.scheduleTime);
  const lastSched = wf.lastScheduledRunAt ? getCairoNowParts(new Date(wf.lastScheduledRunAt)) : null;
  const alreadyRanToday = lastSched !== null && lastSched.ymd === cairoNow.ymd;
  const diff = cairoNow.minutesOfDay - todaySlot.minutesOfDay;

  if (!alreadyRanToday && diff >= 0 && diff <= 5) {
    return {
      targetYmd: cairoNow.ymd,
      targetMinutes: todaySlot.minutesOfDay,
      targetTime: todaySlot.timeStr,
      isToday: true,
      isDueNow: true,
      windowStart: todaySlot.windowStart,
      windowEnd: todaySlot.windowEnd,
    };
  }

  if (!alreadyRanToday && cairoNow.minutesOfDay < todaySlot.minutesOfDay) {
    return {
      targetYmd: cairoNow.ymd,
      targetMinutes: todaySlot.minutesOfDay,
      targetTime: todaySlot.timeStr,
      isToday: true,
      isDueNow: false,
      windowStart: todaySlot.windowStart,
      windowEnd: todaySlot.windowEnd,
    };
  }

  const tomorrowYmd = addDaysToYmd(cairoNow.ymd, 1);
  const tomorrowSlot = computeDailyRandomSlot(wf.id, tomorrowYmd, wf.scheduleTime);
  return {
    targetYmd: tomorrowYmd,
    targetMinutes: tomorrowSlot.minutesOfDay,
    targetTime: tomorrowSlot.timeStr,
    isToday: false,
    isDueNow: false,
    windowStart: tomorrowSlot.windowStart,
    windowEnd: tomorrowSlot.windowEnd,
  };
}

function getDefaultTargetUrl(platform: string, destinations: any): string {
  if (Array.isArray(destinations) && destinations.length > 0 && destinations[0]?.url) {
    return String(destinations[0].url);
  }
  const p = platform.toLowerCase();
  if (p === 'instagram') return 'https://www.instagram.com/';
  if (p === 'tiktok') return 'https://www.tiktok.com/upload';
  if (p === 'whatsapp') return 'https://web.whatsapp.com/';
  return 'https://www.facebook.com/';
}

export async function executeWorkflow(workflowId: string, trigger: 'manual' | 'schedule' = 'manual') {
  if (runningWorkflows.has(workflowId)) {
    throw new Error('Workflow is already executing.');
  }
  runningWorkflows.add(workflowId);

  let workflowUserId: string | null = null;
  let workflowName: string | undefined;

  try {
    const workflow = await prisma.workflow.findUnique({ where: { id: workflowId } });
    if (!workflow) throw new Error('Workflow not found');
    workflowUserId = workflow.userId;
    workflowName = workflow.name;

    liveHub.broadcastWorkflowUpdate(workflow.userId, {
      workflowId: workflow.id,
      workflowName: workflow.name,
      event: 'started',
      trigger,
    });

    const catalog = await prisma.catalog.findFirst({
      where: { id: workflow.catalogId, userId: workflow.userId },
    });
    if (!catalog) throw new Error('Linked catalog not found');

    const accounts = await prisma.socialAccount.findMany({
      where: {
        id: { in: workflow.socialAccountIds },
        userId: workflow.userId,
      },
    });
    if (accounts.length === 0) {
      throw new Error('No valid connected social accounts selected for this workflow.');
    }

    const products = await fetchProducts(catalog);
    if (!products || products.length === 0) {
      throw new Error(`Catalog "${catalog.name}" returned 0 products.`);
    }
    setWorkflowLiveStatus(workflow.id, `Selecting next product from ${catalog.name}...`, 12);

    // Detect any newly added catalog products and queue them as Up Next
    const syncedArrivals = await syncWorkflowNewArrivals(workflow, products);

    // Choose next unpublished product (new arrivals first, guaranteed zero repeats within cycle!)
    const picked = await pickNextUnpublishedProduct(
      { ...workflow, priorityQueueKeys: syncedArrivals.priorityQueueKeys },
      products
    );
    const selectedProduct = picked.selectedProduct;
    const nextIndex = picked.nextIndex;
    const activeCycle = picked.activeCycle;

    // Generate AI ad copy using the exact same pipeline as /compose (with 18s hang guard!)
    setWorkflowLiveStatus(workflow.id, 'Writing AI ad copy (Gemini)...', 22);
    const copyOptions = (workflow.copyOptions || {}) as AdCopyOptions;
    let generated: { copy: string; source?: string };
    try {
      generated = await withTimeout(
        generateAdCopyForProduct({
          userId: workflow.userId,
          product: selectedProduct,
          presetKey: workflow.presetKey || 'fb_ig_feed',
          options: copyOptions,
        }),
        18_000,
        'Gemini ad copy'
      );
      setWorkflowLiveStatus(workflow.id, 'AI ad copy ready ✓', 28);
    } catch (copyErr: any) {
      const reason = copyErr?.message || 'timeout';
      console.warn(`[WorkflowEngine] ${reason} — using instant smart fallback copy.`);
      setWorkflowLiveStatus(workflow.id, `Gemini slow (${reason}) — using smart fallback copy`, 28);
      const priceLine =
        copyOptions.includePrice !== false && selectedProduct.price
          ? `\n💰 السعر: ${selectedProduct.price} ${selectedProduct.currency || 'EGP'}`
          : '';
      const fixedTags = copyOptions.fixedHashtags ? `\n\n${copyOptions.fixedHashtags}` : '';
      const webLine =
        copyOptions.includeWebsiteLink && copyOptions.websiteUrl
          ? `\n🌐 ${copyOptions.websiteUrl}`
          : '';
      const waLine =
        copyOptions.includeWhatsappChannel && copyOptions.whatsappChannelUrl
          ? `\n📢 ${copyOptions.whatsappChannelUrl}`
          : '';
      generated = {
        copy: `✨ ${selectedProduct.title || 'منتج مميز'}${selectedProduct.description ? `\n${String(selectedProduct.description).slice(0, 180)}` : ''}${priceLine}${webLine}${waLine}${fixedTags}`,
        source: 'fallback',
      };
    }

    // Gather media attachments
    const mediaUrls: string[] = [];
    if (Array.isArray(selectedProduct.images)) {
      for (const img of selectedProduct.images) {
        if (typeof img === 'string' && img.trim()) mediaUrls.push(img.trim());
      }
    }
    if (mediaUrls.length === 0 && typeof selectedProduct.imageUrl === 'string' && selectedProduct.imageUrl.trim()) {
      mediaUrls.push(selectedProduct.imageUrl.trim());
    }

    // Optional AI 10s Vertical Reel Video Generation via isolated ReelVideoNode
    // Local-first: offload heavy MP4 render to user's Desktop Runner when capable & online,
    // keeping GEMINI_API_KEY strictly on the VPS. Gracefully falls back to cloud render.
    if (copyOptions.videoOptions?.enabled) {
      try {
        const videoProduct = {
          title: selectedProduct.title || 'منتج مميز',
          description: selectedProduct.description || undefined,
          price: selectedProduct.price ?? null,
          compareAtPrice: selectedProduct.compareAtPrice ?? null,
          currency: selectedProduct.currency || 'EGP',
          imageUrl: mediaUrls[0] || undefined,
        };
        const videoOpts = {
          ...copyOptions.videoOptions,
          website: copyOptions.videoOptions.website || copyOptions.websiteUrl || undefined,
        };

        let renderedUrl: string | undefined;
        if (findOnlineRenderRunner(workflow.userId)) {
          setWorkflowLiveStatus(workflow.id, 'Directing AI Reel script & music mood...', 32);
          const script = await withTimeout(
            generateVideoAdScript(videoProduct, videoOpts),
            18_000,
            'Gemini Reel script'
          ).catch(() => ({
            badge: videoOpts.showBadge !== false ? '🔥 عرض لفترة محدودة' : '',
            hookTitle: String(videoProduct.title || 'عرض مميز اليوم!').slice(0, 46),
            productName: String(videoProduct.title || 'منتج مميز').slice(0, 56),
            subtitle: String(videoProduct.description || 'جودة عالية وتصميم أنيق').slice(0, 64),
            oldPrice: '',
            newPrice: videoOpts.showPrice !== false && videoProduct.price ? `${videoProduct.price} ${videoProduct.currency || 'EGP'}` : '',
            discountLabel: '',
            features: videoOpts.showFeatures !== false ? ['✓ جودة مضمونة', '✓ شحن سريع', '✓ معاينة قبل الاستلام'] : [],
            ctaHeadline: 'اطلبه الآن قبل نفاذ الكمية!',
            ctaText: videoOpts.ctaText || 'اطلب الآن عبر واتساب',
            brandName: videoOpts.brandName || 'QuazLink Store',
            brandLogoUrl: videoOpts.brandLogoUrl || undefined,
            website: videoOpts.website || 'app.quazlink.site',
            accentColor: videoOpts.accentColor && videoOpts.accentColor !== 'auto' ? videoOpts.accentColor : '#f59e0b',
            productImage: videoProduct.imageUrl || '',
            showBadge: videoOpts.showBadge !== false,
            showBrandHeader: videoOpts.showBrandHeader !== false,
            showPrice: videoOpts.showPrice !== false,
            showDiscount: videoOpts.showDiscount !== false,
            showFeatures: videoOpts.showFeatures !== false,
            showCtaButton: videoOpts.showCtaButton !== false,
            showWebsite: videoOpts.showWebsite !== false,
            showMusic: videoOpts.showMusic !== false,
            musicMood: videoOpts.musicMood && videoOpts.musicMood !== 'auto' ? videoOpts.musicMood : 'warm',
          }));
          setWorkflowLiveStatus(workflow.id, 'Sending Reel job to Desktop Runner...', 38);
          const localRes = await dispatchRenderToLocalRunner(
            workflow.userId,
            script,
            (msg, pct) => {
              const cleanMsg = String(msg || '').replace(/^\[ReelVideoWorker\]\s*/i, '');
              const mappedPct =
                typeof pct === 'number' ? Math.round(38 + (pct / 100) * 52) : undefined;
              setWorkflowLiveStatus(workflow.id, cleanMsg || 'Rendering MP4...', mappedPct);
            }
          );
          if (localRes.rendered && localRes.videoUrl) {
            renderedUrl = localRes.videoUrl;
          } else {
            console.warn(
              `[WorkflowEngine] Local reel_video render fallback (${localRes.code || 'UNKNOWN'}): ${localRes.error || ''}`
            );
          }
        }

        if (!renderedUrl) {
          const videoRes = await reelVideoNode.execute({
            product: videoProduct,
            options: videoOpts,
            context: {
              workflowId: workflow.id,
              userId: workflow.userId,
              source: 'workflow',
            },
          });
          if (videoRes.rendered && videoRes.videoUrl) {
            renderedUrl = videoRes.videoUrl;
          }
        }

        if (renderedUrl) {
          if (videoOpts.videoOnly) {
            // Reels / Video Only mode: strip regular product photos completely
            mediaUrls.length = 0;
            mediaUrls.push(renderedUrl);
          } else {
            // Publish rendered MP4 Reel as primary media attachment
            mediaUrls.unshift(renderedUrl);
          }
        } else if (videoOpts.videoOnly) {
          console.warn(`[WorkflowEngine] Reels-only workflow ${workflow.id} skipped: no MP4 rendered.`);
          return {
            success: false,
            error:
              'تم إيقاف النشر لأن وضع "ريلز/فيديو فقط" مفعّل ولم يتم تصيير الفيديو (تأكد إن الرانر v26.10.28 أونلاين وFFmpeg متاح).',
          };
        }
      } catch (videoErr: any) {
        console.warn(`[WorkflowEngine] ReelVideoNode skipped: ${videoErr?.message || videoErr}`);
      }
    }

    // Find or create workflow campaign
    const campaignName = `Workflow: ${workflow.name}`;
    let campaign = await prisma.campaign.findFirst({
      where: { userId: workflow.userId, name: campaignName },
    });
    if (!campaign) {
      campaign = await prisma.campaign.create({
        data: {
          userId: workflow.userId,
          name: campaignName,
          status: 'active',
        },
      });
    }

    // Create Post record
    const post = await prisma.post.create({
      data: {
        campaignId: campaign.id,
        content: generated.copy,
        mediaUrls,
        status: 'processing',
        scheduledAt: new Date(),
      },
    });

    // Create & immediately dispatch a Job for each selected social account
    const customDestMap = (workflow.targetDestinations || {}) as Record<string, string>;
    const createdJobs: Array<{ id: string; platform: string; targetUrl: string; dispatched: boolean }> = [];
    for (const acc of accounts) {
      const configuredUrl = typeof customDestMap[acc.id] === 'string' && customDestMap[acc.id].trim()
        ? customDestMap[acc.id].trim()
        : '';
      const targetUrl = configuredUrl || getDefaultTargetUrl(acc.platform, acc.destinations);
      const job = await prisma.job.create({
        data: {
          postId: post.id,
          socialAccountId: acc.id,
          status: 'pending',
          targetUrl,
          result: trigger === 'schedule' ? '[WORKFLOW:SCHEDULED]' : '[WORKFLOW:MANUAL]',
        },
      });

      const isFbReelOnly =
        acc.platform === 'facebook' &&
        mediaUrls.length === 1 &&
        /\.mp4($|\?)/i.test(mediaUrls[0]);
      const dispatchPlatform = isFbReelOnly ? 'facebook_reel' : acc.platform;
      setWorkflowLiveStatus(
        workflow.id,
        isFbReelOnly
          ? 'Publishing Reel to Facebook (/reels/create)...'
          : `Publishing to ${dispatchPlatform}...`,
        95
      );

      const dispatched = await dispatchJobToLocalRunner(workflow.userId, {
        id: job.id,
        postId: post.id,
        content: generated.copy,
        mediaUrls,
        targetUrl,
        platform: dispatchPlatform,
        socialAccountId: acc.id,
      }).catch(() => false);

      createdJobs.push({ id: job.id, platform: dispatchPlatform, targetUrl, dispatched });
    }

    // Update workflow telemetry & persist published product dedup record
    const now = new Date();
    const productSnapshot = {
      title: selectedProduct.title || 'Untitled Product',
      price: selectedProduct.price ?? null,
      currency: selectedProduct.currency || 'EGP',
      imageUrl: mediaUrls[0] || null,
      postId: post.id,
    };
    const productKey = buildProductKey(selectedProduct);
    await prisma.workflowPublishedProduct.upsert({
      where: {
        workflowId_cycle_productKey: {
          workflowId: workflow.id,
          cycle: activeCycle,
          productKey,
        },
      },
      update: {
        postId: post.id,
        imageUrl: mediaUrls[0] || null,
        publishedAt: now,
      },
      create: {
        workflowId: workflow.id,
        cycle: activeCycle,
        productKey,
        productId: selectedProduct.id ? String(selectedProduct.id) : null,
        productTitle: selectedProduct.title || 'Untitled Product',
        imageUrl: mediaUrls[0] || null,
        postId: post.id,
        publishedAt: now,
      },
    });

    const remainingPriorityKeys = syncedArrivals.priorityQueueKeys.filter((k) => k !== productKey);
    const updateData: any = {
      lastProductIndex: nextIndex,
      currentCycle: activeCycle,
      priorityQueueKeys: remainingPriorityKeys,
      lastProductSnapshot: productSnapshot,
      lastRunAt: now,
      lastStatus: 'success',
      lastError: null,
      runCount: { increment: 1 },
    };
    if (trigger === 'schedule') {
      updateData.lastScheduledRunAt = now;
    }
    const updatedWorkflow = await prisma.workflow.update({
      where: { id: workflow.id },
      data: updateData,
    });

    console.log(
      `✅ [WorkflowEngine] "${workflow.name}" (${trigger}) fired for product "${selectedProduct.title}" -> ${createdJobs.length} job(s), source=${generated.source}`
    );

    liveHub.broadcastWorkflowUpdate(workflow.userId, {
      workflowId: workflow.id,
      workflowName: workflow.name,
      event: 'completed',
      trigger,
      productTitle: selectedProduct.title,
      copySource: generated.source,
    });

    // If any job could not be dispatched immediately because Desktop Runner is offline, notify on Telegram right away
    const queuedJobs = createdJobs.filter((j) => !j.dispatched);
    if (queuedJobs.length > 0) {
      const priceLabel =
        selectedProduct.price !== undefined && selectedProduct.price !== null
          ? `${selectedProduct.price} ${selectedProduct.currency || 'EGP'}`
          : null;
      telegramService
        .notifyWorkflowRunResult({
          status: 'queued',
          workflowName: workflow.name,
          platform: queuedJobs.map((j) => j.platform).join(' + '),
          trigger,
          productTitle: selectedProduct.title,
          productPrice: priceLabel,
          runCount: updatedWorkflow.runCount,
          currentCycle: activeCycle,
          jobId: queuedJobs[0].id,
          captionPreview: generated.copy,
          logs: [
            `AI Copy generated via ${generated.source}`,
            `Created ${createdJobs.length} job(s); ${queuedJobs.length} waiting for Desktop Runner to come online`,
          ],
        })
        .catch(() => {});
    }

    return {
      success: true,
      workflowId: workflow.id,
      productTitle: selectedProduct.title,
      copySource: generated.source,
      postId: post.id,
      jobs: createdJobs,
    };
  } catch (err: any) {
    console.error(`❌ [WorkflowEngine] Workflow ${workflowId} failed:`, err.message);
    await prisma.workflow
      .update({
        where: { id: workflowId },
        data: {
          lastRunAt: new Date(),
          lastStatus: 'failed',
          lastError: err.message || 'Unknown error',
        },
      })
      .catch(() => {});
    if (workflowUserId) {
      liveHub.broadcastWorkflowUpdate(workflowUserId, {
        workflowId,
        workflowName,
        event: 'failed',
        trigger,
        error: err.message || 'Unknown error',
      });
    }
    telegramService
      .notifyWorkflowRunResult({
        status: 'failed',
        workflowName: workflowName || `Workflow #${workflowId.slice(0, 8)}`,
        trigger,
        errorMessage: err.message || 'Unknown workflow engine error',
        logs: [`Workflow engine aborted before runner dispatch (${trigger})`],
      })
      .catch(() => {});
    throw err;
  } finally {
    runningWorkflows.delete(workflowId);
    clearWorkflowLiveStatus(workflowId);
  }
}

export function startWorkflowScheduler() {
  if (schedulerStarted) return;
  schedulerStarted = true;
  console.log('⏱️  Workflow Scheduler started (tick every 60s, timezone: Africa/Cairo)');

  setInterval(async () => {
    try {
      const activeWorkflows = await prisma.workflow.findMany({
        where: { active: true, scheduleType: { in: ['daily', 'random_daily', 'interval'] } },
      });

      const now = new Date();
      const cairoNow = getCairoNowParts(now);

      for (const wf of activeWorkflows) {
        if (runningWorkflows.has(wf.id)) continue;

        let shouldRun = false;

        if (wf.scheduleType === 'daily') {
          const [hhStr, mmStr] = String(wf.scheduleTime || '12:00').split(':');
          const targetMinutes = (parseInt(hhStr, 10) || 0) * 60 + (parseInt(mmStr, 10) || 0);
          const diff = cairoNow.minutesOfDay - targetMinutes;
          // Fire within a 5-minute window starting at scheduleTime, ignoring manual Run Now tests!
          if (diff >= 0 && diff <= 5) {
            const lastSched = wf.lastScheduledRunAt ? getCairoNowParts(wf.lastScheduledRunAt) : null;
            const alreadyRanThisSlotToday =
              lastSched !== null &&
              lastSched.ymd === cairoNow.ymd &&
              lastSched.minutesOfDay >= targetMinutes;
            if (!alreadyRanThisSlotToday) {
              shouldRun = true;
            }
          }
        } else if (wf.scheduleType === 'random_daily') {
          const sched = getNextRandomDailySchedule(wf, now);
          if (sched.isDueNow) {
            shouldRun = true;
          }
        } else if (wf.scheduleType === 'interval') {
          const intervalMs = Math.max(15, wf.intervalMinutes || 60) * 60_000;
          if (!wf.lastRunAt || now.getTime() - wf.lastRunAt.getTime() >= intervalMs) {
            shouldRun = true;
          }
        }

        if (shouldRun) {
          executeWorkflow(wf.id, 'schedule').catch(() => {});
        }
      }
    } catch (err: any) {
      console.error('⚠️ [WorkflowScheduler] Tick error:', err.message);
    }
  }, 60_000);
}
