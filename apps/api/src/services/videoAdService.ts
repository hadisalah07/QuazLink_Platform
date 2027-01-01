import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { execFile } from 'child_process';
import { promisify } from 'util';
import { GoogleGenerativeAI } from '@google/generative-ai';

const execFileAsync = promisify(execFile);
const AI_MODEL_NAME = 'gemini-3.8-flash';

export interface VideoAdOptions {
  enabled?: boolean;
  videoOnly?: boolean;
  showBadge?: boolean;
  showBrandHeader?: boolean;
  showPrice?: boolean;
  showDiscount?: boolean;
  showFeatures?: boolean;
  showCtaButton?: boolean;
  showWebsite?: boolean;
  showMusic?: boolean;
  musicMood?: 'auto' | 'warm' | 'luxury' | 'tech' | 'upbeat' | 'lofi' | 'piano' | 'oriental';
  musicTrackId?: string;
  musicTrackUrl?: string;
  brandName?: string;
  brandLogoUrl?: string;
  ctaText?: string;
  website?: string;
  accentColor?: string; // 'auto' or hex like '#f59e0b'
}

export interface VideoAdScript {
  badge: string;
  hookTitle: string;
  productName: string;
  subtitle: string;
  oldPrice: string;
  newPrice: string;
  discountLabel: string;
  features: string[];
  ctaHeadline: string;
  ctaText: string;
  brandName: string;
  brandLogoUrl?: string;
  website: string;
  accentColor: string;
  productImage: string;
  showBadge: boolean;
  showBrandHeader: boolean;
  showPrice: boolean;
  showDiscount: boolean;
  showFeatures: boolean;
  showCtaButton: boolean;
  showWebsite: boolean;
  showMusic: boolean;
  musicMood: 'warm' | 'luxury' | 'tech' | 'upbeat' | 'lofi' | 'piano' | 'oriental';
  musicTrackId?: string;
  musicTrackUrl?: string;
}

export interface VideoAdProductInput {
  title: string;
  description?: string;
  price?: number | string | null;
  compareAtPrice?: number | string | null;
  currency?: string;
  imageUrl?: string;
}

function formatPrice(val: number | string | null | undefined, currency: string): string {
  if (val === null || val === undefined || val === '') return '';
  const num = Number(String(val).replace(/[^\d.]/g, ''));
  if (!isFinite(num) || num <= 0) return '';
  const formatted = num.toLocaleString('en-US', { maximumFractionDigits: 2 });
  const curLabel = currency.toUpperCase() === 'EGP' ? 'ج.م' : currency;
  return `${formatted} ${curLabel}`;
}

export async function generateVideoAdScript(
  product: VideoAdProductInput,
  options: VideoAdOptions = {}
): Promise<VideoAdScript> {
  const currency = String(product.currency || 'EGP');
  const showPrice = options.showPrice !== false;
  const showDiscount = options.showDiscount !== false;
  const showFeatures = options.showFeatures !== false;
  const showBadge = options.showBadge !== false;
  const showBrandHeader = options.showBrandHeader !== false;
  const showCtaButton = options.showCtaButton !== false;
  const showWebsite = options.showWebsite !== false;
  const showMusic = options.showMusic !== false;
  const validMood = (m?: string): 'warm' | 'luxury' | 'tech' | 'upbeat' | 'lofi' | 'piano' | 'oriental' =>
    m === 'warm' || m === 'luxury' || m === 'tech' || m === 'upbeat' || m === 'lofi' || m === 'piano' || m === 'oriental'
      ? m
      : 'warm';
  const requestedMood =
    options.musicMood && options.musicMood !== 'auto' ? validMood(options.musicMood) : null;
  const inferFallbackMood = (t: string): 'warm' | 'luxury' | 'tech' | 'upbeat' | 'lofi' | 'piano' | 'oriental' => {
    const hay = t.toLowerCase();
    if (/عطر|برفان|ساع|ذهب|فض|اكسسوار|ميك|جلد|فستان|perfume|watch|luxury|gold|silver|fashion/.test(hay)) return 'luxury';
    if (/موبايل|سماعة|شاحن|لابتوب|كمبيوتر|ذكي|تكنولوجي|tech|gadget|usb|bluetooth|smart|led/.test(hay)) return 'tech';
    if (/شرقي|عود|بخور|تراث|رمضان|فانوس|عربي|arab|oriental|oud|brass/.test(hay)) return 'oriental';
    if (/قهوة|مج|كوب|شاي|شمعة|كوزي|هدايا|coffee|mug|cup|cozy|candle/.test(hay)) return 'lofi';
    if (/خصم|تخفيض|فلاش|عرض|مفاج|العاب|ألعاب|رياض|kids|sport|flash|sale/.test(hay)) return 'upbeat';
    return 'warm';
  };

  const newPriceStr = showPrice ? formatPrice(product.price, currency) : '';
  const oldPriceStr =
    showPrice && showDiscount ? formatPrice(product.compareAtPrice, currency) : '';

  let discountLabel = '';
  if (showDiscount && product.compareAtPrice && product.price) {
    const oldN = Number(product.compareAtPrice);
    const newN = Number(product.price);
    if (oldN > newN && oldN > 0) {
      discountLabel = `خصم ${Math.round(((oldN - newN) / oldN) * 100)}%`;
    }
  }

  const brandName = (options.brandName || '').trim() || 'QuazLink Store';
  const website = (options.website || '').trim() || 'app.quazlink.site';
  const fallbackCta = (options.ctaText || '').trim() || 'اطلب الآن عبر واتساب';
  const requestedColor =
    options.accentColor && options.accentColor !== 'auto' && /^#[0-9a-f]{6}$/i.test(options.accentColor)
      ? options.accentColor
      : '';

  const fallback: VideoAdScript = {
    badge: showBadge ? '🔥 عرض لفترة محدودة' : '',
    hookTitle: String(product.title || 'عرض مميز اليوم!').slice(0, 46),
    productName: String(product.title || 'منتج مميز').slice(0, 56),
    subtitle: String(product.description || 'جودة عالية وتصميم أنيق • اطلبه الآن').slice(0, 64),
    oldPrice: oldPriceStr,
    newPrice: newPriceStr,
    discountLabel: discountLabel || (showDiscount && oldPriceStr ? 'عرض خاص' : ''),
    features: showFeatures ? ['✓ جودة مضمونة', '✓ شحن سريع', '✓ معاينة قبل الاستلام'] : [],
    ctaHeadline: 'لا تفوّت العرض قبل نفاذ الكمية!',
    ctaText: fallbackCta,
    brandName,
    brandLogoUrl: options.brandLogoUrl ? String(options.brandLogoUrl) : undefined,
    website,
    accentColor: requestedColor || '#10b981',
    productImage: product.imageUrl || 'logo.png',
    showBadge,
    showBrandHeader,
    showPrice,
    showDiscount,
    showFeatures,
    showCtaButton,
    showWebsite,
    showMusic,
    musicMood: requestedMood || inferFallbackMood(`${product.title || ''} ${product.description || ''}`),
    musicTrackId: options.musicTrackId ? String(options.musicTrackId) : undefined,
    musicTrackUrl: options.musicTrackUrl ? String(options.musicTrackUrl) : undefined,
  };

  if (!process.env.GEMINI_API_KEY) {
    return fallback;
  }

  try {
    const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
    const model = genAI.getGenerativeModel({ model: AI_MODEL_NAME });
    const prompt = [
      'أنت مخرج إعلانات ريلز عمودية (10 ثواني) محترف للسوق المصري.',
      `المنتج: ${product.title}`,
      product.description ? `الوصف: ${String(product.description).slice(0, 220)}` : '',
      showPrice && newPriceStr ? `السعر الحالي: ${newPriceStr}` : 'تنبيه: لا تذكر أي سعر في النص لأن عرض السعر مغلق.',
      showDiscount && oldPriceStr ? `السعر قبل الخصم: ${oldPriceStr} (${discountLabel})` : '',
      brandName ? `المتجر: ${brandName}` : '',
      'أرجع JSON فقط بدون أي markdown أو شرح بهذه المفاتيح بالضبط:',
      '{"badge":"شارة قصيرة مع ايموجي","hookTitle":"هوك قوي 4-6 كلمات","productName":"اسم تسويقي مختصر","subtitle":"وصف قصير 5-8 كلمات","discountLabel":"خصم خاص","features":["✓ ميزة 1 قصيرة","✓ ميزة 2 قصيرة","✓ ميزة 3 قصيرة"],"ctaHeadline":"جملة ختامية حماسية قصيرة","ctaText":"نص زرار الطلب","accentColor":"#f59e0b","musicMood":"warm"}',
      'قيم musicMood المسموحة فقط: warm (أدوات منزلية/زجاج/مطبخ)، luxury (عطور/ساعات/مجوهرات/أزياء)، tech (إلكترونيات/أجهزة)، upbeat (عروض سريعة/ألعاب/رياضة)، lofi (أكواب/قهوة/شموع/هدايا)، piano (راقي وهادئ جداً)، oriental (عود/بخور/ديكور شرقي/تراث).',
    ]
      .filter(Boolean)
      .join('\n');

    const result = await model.generateContent(prompt);
    const raw = result.response
      .text()
      .trim()
      .replace(/^```json\s*/i, '')
      .replace(/```$/i, '')
      .trim();
    const parsed = JSON.parse(raw);

    return {
      ...fallback,
      badge: showBadge ? String(parsed.badge || fallback.badge) : '',
      hookTitle: String(parsed.hookTitle || fallback.hookTitle),
      productName: String(parsed.productName || fallback.productName),
      subtitle: String(parsed.subtitle || fallback.subtitle),
      discountLabel:
        showDiscount
          ? String(discountLabel || parsed.discountLabel || fallback.discountLabel)
          : '',
      features: showFeatures && Array.isArray(parsed.features)
        ? parsed.features.slice(0, 3).map((x: any) => String(x))
        : fallback.features,
      ctaHeadline: String(parsed.ctaHeadline || fallback.ctaHeadline),
      ctaText: (options.ctaText || '').trim() || String(parsed.ctaText || fallback.ctaText),
      accentColor:
        requestedColor ||
        (typeof parsed.accentColor === 'string' && /^#[0-9a-f]{6}$/i.test(parsed.accentColor)
          ? parsed.accentColor
          : fallback.accentColor),
      musicMood: requestedMood || validMood(parsed.musicMood) || fallback.musicMood,
    };
  } catch (err: any) {
    console.warn(`[VideoAdService] Gemini fallback used: ${err?.message || err}`);
    return fallback;
  }
}

function findRemotionDir(): string | null {
  const candidates = [
    process.env.REMOTION_APP_DIR || '',
    path.resolve(process.cwd(), '../remotion-video'),
    path.resolve(process.cwd(), 'apps/remotion-video'),
    '/app/apps/remotion-video',
  ].filter(Boolean);

  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, 'src/index.ts')) && fs.existsSync(path.join(dir, 'node_modules'))) {
      return dir;
    }
  }
  return null;
}

export async function generateAndRenderVideoAd(
  product: VideoAdProductInput,
  options: VideoAdOptions = {}
): Promise<{
  success: boolean;
  rendered: boolean;
  videoUrl?: string;
  filename?: string;
  sizeBytes?: number;
  durationSec: number;
  script: VideoAdScript;
  code?: string;
  error?: string;
}> {
  const script = await generateVideoAdScript(product, options);
  const remotionDir = findRemotionDir();

  if (!remotionDir) {
    return {
      success: true,
      rendered: false,
      durationSec: 10,
      script,
      code: 'REMOTION_UNAVAILABLE',
      error: 'Remotion renderer is not installed in this runtime — AI script generated successfully.',
    };
  }

  const outDir =
    process.env.VIDEO_OUT_DIR ||
    (fs.existsSync('/data/downloads')
      ? '/data/downloads/videos'
      : path.join(remotionDir, 'out'));
  fs.mkdirSync(outDir, { recursive: true });

  const id = crypto.randomBytes(6).toString('hex');
  const filename = `reel-${Date.now()}-${id}.mp4`;
  const outPath = path.join(outDir, filename);
  const propsPath = path.join(outDir, `props-${id}.json`);

  fs.writeFileSync(propsPath, JSON.stringify(script), 'utf8');

  try {
    const npxBin = process.platform === 'win32' ? 'npx.cmd' : 'npx';
    await execFileAsync(
      npxBin,
      [
        'remotion',
        'render',
        'src/index.ts',
        'ProductAd10s',
        outPath,
        `--props=${propsPath}`,
        '--codec=h264',
        '--concurrency=2',
      ],
      { cwd: remotionDir, timeout: 180_000 }
    );

    const stats = fs.statSync(outPath);
    const baseUrl = (process.env.PUBLIC_APP_URL || 'https://app.quazlink.site').replace(/\/+$/, '');
    const videoUrl = `${baseUrl}/downloads/videos/${filename}`;

    return {
      success: true,
      rendered: true,
      videoUrl,
      filename,
      sizeBytes: stats.size,
      durationSec: 10,
      script,
    };
  } catch (err: any) {
    console.warn(`[VideoAdService] Remotion render failed: ${err?.message || err}`);
    return {
      success: true,
      rendered: false,
      durationSec: 10,
      script,
      code: 'RENDER_FAILED',
      error: err?.message || String(err),
    };
  } finally {
    try {
      if (fs.existsSync(propsPath)) fs.unlinkSync(propsPath);
    } catch {}
  }
}
