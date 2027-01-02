import { Router, Request, Response } from 'express';
import { GoogleGenerativeAI } from '@google/generative-ai';
import { generateVideoAdScript, type VideoAdOptions } from '../services/videoAdService';
import { reelVideoNode } from '../services/nodes/reel-video-node';
import { dispatchRenderToLocalRunner, findOnlineRenderRunner } from '../ws/gateway';
import prisma from '../prisma';

const router = Router();

// Pinned official AI model per system architecture
const AI_MODEL_NAME = 'gemini-3.8-flash';
const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY || '');

export interface DefaultPreset {
  presetKey: string;
  title: string;
  category: 'social' | 'video' | 'messaging' | 'urgency' | 'wholesale';
  systemPrompt: string;
  isDefault: boolean;
}

export const DEFAULT_PRESETS: DefaultPreset[] = [
  {
    presetKey: 'fb_ig_feed',
    title: 'Facebook & Instagram Feed (AIDA Hook & Close)',
    category: 'social',
    systemPrompt: `أنت خبير كتابة إعلانات تسويقية احترافية للفيسبوك وإنستجرام بالسوق المصري والعربي.
اكتب إعلان جذاب باستخدام صيغة AIDA (انتباه، اهتمام، رغبة، اتخاذ إجراء) للمنتج:
اسم المنتج: {title}
السعر: {price}
الوصف والمواصفات: {description}

القواعد:
1. ابدأ بهوك قوي جداً يلفت النظر من أول سطر.
2. اذكر أهم المميزات العملية اللي بتفرق مع العميل.
3. وضّح السعر والعرض بطريقة مشجعة للشراء.
4. أضف دعوة واضحة لاتخاذ القرار (Call To Action) مثل "اكتب تم في كومنت أو ابعتلنا رسالة".
5. استخدم لهجة مصرية بيعية شيك مع إيموجيز مناسبة ومنظمة بدون مبالغة.
6. لا تكتب أي مقدمات أو خاتمة خارج نص الإعلان.`,
    isDefault: true,
  },
  {
    presetKey: 'tiktok_reels',
    title: 'TikTok & Reels Viral Script (15s-30s)',
    category: 'video',
    systemPrompt: `أنت خبير سكريبتات فيديو ريلز وتيك توك للفيديوهات القصيرة سريعة الانتشار (Viral Short-Form).
اكتب سكريبت إعلاني سريع مدته 20-30 ثانية للمنتج:
اسم المنتج: {title}
السعر: {price}
الوصف: {description}

نسّق السكريبت بنظام المشاهد كالتالي:
⏱️ [0-3 ثواني - الهوك الخاطف]: حركة بصرية + جملة صادمة توقف السكرول.
🎬 [4-15 ثانية - التجربة العملية]: استعراض المنتج وهو بيحل مشكلة حقيقية.
⚡ [16-25 ثانية - العرض والسعر]: إبراز السعر {price} والعرض الخاص.
🚀 [26-30 ثانية - الطلب السريع]: دعوة واضحة للضغط على الرابط أو إرسال رسالة.

اللهجة: سريعة، حماسية، شبابية بيعية. أخرج النص جاهز للتصوير والإلقاء.`,
    isDefault: true,
  },
  {
    presetKey: 'whatsapp_direct',
    title: 'WhatsApp Direct Close & Quick Order',
    category: 'messaging',
    systemPrompt: `أنت خبير مبيعات ومحادثات واتساب متخصص في إتمام الصفقات وتأكيد الأوردرات بسرعة.
اكتب رسالة واتساب متكاملة وواضحة لعرض المنتج وإتمام الطلب:
اسم المنتج: {title}
السعر: {price}
الوصف: {description}

القواعد:
1. ترحيب ودود ومختصر.
2. تفاصيل المنتج وسعره بوضوح تام.
3. طمأنة العميل: (معاينة قبل الاستلام، دفع عند الاستلام، شحن سريع لجميع المحافظات).
4. نموذج إتمام الطلب جاهز لملء العميل: (الاسم - رقم الموبايل - العنوان بالتفصيل).
الأسلوب: مباشر، مريح، وموثوق.`,
    isDefault: true,
  },
  {
    presetKey: 'flash_sale',
    title: 'Flash Sale & Limited Stock (FOMO / Urgency)',
    category: 'urgency',
    systemPrompt: `أنت كاتب إعلانات متخصص في عروض التخفيضات الكبرى واستراتيجيات الـ FOMO (الخوف من فوات الفرصة).
اكتب إعلان عرض خاص وخصم قوي للمنتج:
اسم المنتج: {title}
السعر: {price}
الوصف: {description}

القواعد:
1. استخدم مفردات الاستعجال: "عرض الـ 24 ساعة فقط"، "الكمية المتبقية محدودة جداً"، "الحق الخصم قبل نفاد الكمية".
2. أبرز ميزة التوفير وقيمة العرض مقارنة بالسعر.
3. زرع إحساس السرعة والمبادرة الفورية.
4. إيموجيز قوية مثل 🔥، ⚡، ⏳، 🚨.`,
    isDefault: true,
  },
  {
    presetKey: 'b2b_wholesale',
    title: 'B2B Wholesale & Resellers (Bulk Deals)',
    category: 'wholesale',
    systemPrompt: `أنت مستشار مبيعات تجارية موجه لتجار التجزئة، أصحاب المحلات، والمسوقين أونلاين (B2B & Resellers).
اكتب عرض بيع تجاري وجملة للمنتج:
اسم المنتج: {title}
السعر: {price}
الوصف: {description}

القواعد:
1. ركز على هامش الربح العالي وسرعة تصريف المنتج في السوق.
2. وضح استعداد توريد كميات فورية وشحن لجميع المحافظات ومنافذ التوزيع.
3. اذكر أقل كمية للطلب ومزايا التعاقد التجاري.
4. دعوة مباشرة للتواصل لطلب لستة أسعار الجملة ونماذج العينات.
الأسلوب: جاد، تجاري، وبيزنس راقي.`,
    isDefault: true,
  },
];

// Helper: Normalize user-entered fixed/brand hashtags
function parseFixedHashtags(raw?: string): string[] {
  if (!raw || typeof raw !== 'string') return [];
  const tokens = raw
    .split(/[\s,،;|]+/)
    .map((t) => t.trim())
    .filter(Boolean);
  const out: string[] = [];
  const seen = new Set<string>();
  for (const tok of tokens) {
    const clean = tok.replace(/^#+/, '').replace(/[^\p{L}\p{N}_-]+/gu, '');
    if (!clean) continue;
    const tag = `#${clean}`;
    const key = tag.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(tag);
    }
  }
  return out;
}

function ensureFixedHashtags(copy: string, fixedTags: string[]): string {
  if (!fixedTags.length) return copy;
  const lowerCopy = copy.toLowerCase();
  const missing = fixedTags.filter((t) => !lowerCopy.includes(t.toLowerCase()));
  if (!missing.length) return copy;
  return `${copy.trim()}\n\n${missing.join(' ')}`.trim();
}

// Helper: Build relevant hashtags from product title
function buildProductHashtags(title: string, fixedTags: string[] = []): string {
  const cleanTitle = (title || '')
    .replace(/^[\s/\\-]+|[\s/\\-]+$/g, '')
    .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
    .trim();
  const words = cleanTitle
    .split(/\s+/)
    .filter((w) => w.length >= 2)
    .slice(0, 3);
  const tags: string[] = [];
  const seen = new Set<string>();
  const addTag = (t: string) => {
    const k = t.toLowerCase();
    if (!seen.has(k)) {
      seen.add(k);
      tags.push(t);
    }
  };
  for (const ft of fixedTags) addTag(ft);
  if (words.length >= 2) {
    addTag(`#${words.slice(0, 2).join('_')}`);
  }
  for (const w of words) {
    addTag(`#${w}`);
  }
  let addedDynamic = 0;
  for (const generic of ['#عروض_مصر', '#تسوق_اونلاين', '#أفضل_سعر', '#شحن_سريع']) {
    if (addedDynamic >= 4 && tags.length >= fixedTags.length + 4) break;
    const before = tags.length;
    addTag(generic);
    if (tags.length > before) addedDynamic++;
  }
  return tags.join(' ');
}

export interface AdCopyOptions {
  includePrice?: boolean;
  includeHashtags?: boolean;
  includeEmojis?: boolean;
  includeBullets?: boolean;
  includeShippingCod?: boolean;
  includeCta?: boolean;
  includeUrgency?: boolean;
  includeWebsiteLink?: boolean;
  includeWhatsappChannel?: boolean;
  includeCustomLink?: boolean;
  length?: 'short' | 'medium' | 'detailed';
  fixedHashtags?: string;
  websiteUrl?: string;
  whatsappChannelUrl?: string;
  videoOptions?: VideoAdOptions;
  customLinkLabel?: string;
  customLinkUrl?: string;
}

export function normalizeCopyOptions(raw?: AdCopyOptions): Required<AdCopyOptions> {
  return {
    includePrice: raw?.includePrice !== false,
    includeHashtags: raw?.includeHashtags !== false,
    includeEmojis: raw?.includeEmojis !== false,
    includeBullets: raw?.includeBullets !== false,
    includeShippingCod: raw?.includeShippingCod !== false,
    includeCta: raw?.includeCta !== false,
    includeUrgency: raw?.includeUrgency === true,
    includeWebsiteLink: raw?.includeWebsiteLink === true,
    includeWhatsappChannel: raw?.includeWhatsappChannel === true,
    includeCustomLink: raw?.includeCustomLink === true,
    length:
      raw?.length === 'short' || raw?.length === 'detailed'
        ? raw.length
        : 'medium',
    fixedHashtags: typeof raw?.fixedHashtags === 'string' ? raw.fixedHashtags.trim() : '',
    websiteUrl: typeof raw?.websiteUrl === 'string' ? raw.websiteUrl.trim() : '',
    whatsappChannelUrl: typeof raw?.whatsappChannelUrl === 'string' ? raw.whatsappChannelUrl.trim() : '',
    customLinkLabel: typeof raw?.customLinkLabel === 'string' ? raw.customLinkLabel.trim() : '',
    customLinkUrl: typeof raw?.customLinkUrl === 'string' ? raw.customLinkUrl.trim() : '',
    videoOptions: raw?.videoOptions || { enabled: false },
  };
}

interface ActiveFixedLink {
  emoji: string;
  label: string;
  url: string;
}

function normalizeLinkUrl(raw?: string): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

function buildActiveFixedLinks(opts: Required<AdCopyOptions>): ActiveFixedLink[] {
  const links: ActiveFixedLink[] = [];
  if (opts.includeWebsiteLink) {
    const url = normalizeLinkUrl(opts.websiteUrl);
    if (url) {
      links.push({ emoji: '🌐', label: 'الموقع الإلكتروني', url });
    }
  }
  if (opts.includeWhatsappChannel) {
    const url = normalizeLinkUrl(opts.whatsappChannelUrl);
    if (url) {
      links.push({ emoji: '📢', label: 'قناة الواتساب', url });
    }
  }
  if (opts.includeCustomLink) {
    const url = normalizeLinkUrl(opts.customLinkUrl);
    if (url) {
      links.push({ emoji: '🔗', label: opts.customLinkLabel || 'رابط مباشر', url });
    }
  }
  return links;
}

function urlPresentInText(copy: string, url: string): boolean {
  const lowerCopy = copy.toLowerCase();
  const normalized = url.toLowerCase().replace(/\/+$/, '');
  const bare = normalized.replace(/^https?:\/\//, '').replace(/^www\./, '');
  return (
    lowerCopy.includes(normalized) ||
    (bare.length >= 6 && lowerCopy.includes(bare))
  );
}

export function ensureFixedLinks(copy: string, opts: Required<AdCopyOptions>): string {
  const activeLinks = buildActiveFixedLinks(opts);
  if (!activeLinks.length) return copy;

  const missing = activeLinks.filter((l) => !urlPresentInText(copy, l.url));
  if (!missing.length) return copy;

  const linkLines = missing.map((l) =>
    opts.includeEmojis ? `${l.emoji} ${l.label}: ${l.url}` : `${l.label}: ${l.url}`
  );
  const linkBlock = linkLines.join('\n');

  // Insert links cleanly right before any trailing hashtag block
  const rawLines = copy.trim().split('\n');
  let trailingHashStart = rawLines.length;
  for (let i = rawLines.length - 1; i >= 0; i--) {
    const t = rawLines[i].trim();
    if (!t) {
      if (trailingHashStart < rawLines.length) {
        trailingHashStart = i;
      }
      continue;
    }
    if (/^(?:#[^\s#]+[\s,،]*)+$/.test(t)) {
      trailingHashStart = i;
    } else {
      break;
    }
  }

  if (trailingHashStart < rawLines.length) {
    const before = rawLines.slice(0, trailingHashStart).join('\n').trim();
    const after = rawLines.slice(trailingHashStart).join('\n').trim();
    return `${before}\n\n${linkBlock}\n\n${after}`.replace(/\n{3,}/g, '\n\n').trim();
  }

  return `${copy.trim()}\n\n${linkBlock}`.replace(/\n{3,}/g, '\n\n').trim();
}

export function buildOptionsPromptBlock(opts: Required<AdCopyOptions>): string {
  const fixedTags = parseFixedHashtags(opts.fixedHashtags);
  const activeLinks = buildActiveFixedLinks(opts);
  const rules: string[] = [];
  rules.push(
    opts.includePrice
      ? '- السعر: يجب ذكر السعر بوضوح داخل الإعلان.'
      : '- السعر: ممنوع تماماً ذكر أي سعر أو أرقام أسعار داخل الإعلان.'
  );
  if (fixedTags.length > 0 && opts.includeHashtags) {
    rules.push(
      `- الهاشتاجات: يجب إدراج هذه الهاشتاجات الثابتة الأساسية حرفياً في نهاية الإعلان بدون أي تعديل: ${fixedTags.join(' ')} ثم أضف معها 4 إلى 6 هاشتاجات إضافية مناسبة لنوع المنتج ومميزاته.`
    );
  } else if (fixedTags.length > 0 && !opts.includeHashtags) {
    rules.push(
      `- الهاشتاجات: أضف في نهاية الإعلان هذه الهاشتاجات الثابتة فقط بدون إضافة هاشتاجات أخرى: ${fixedTags.join(' ')}`
    );
  } else {
    rules.push(
      opts.includeHashtags
        ? '- الهاشتاجات: أضف في نهاية الإعلان 4 إلى 6 هاشتاجات عربية مناسبة ورائجة حسب نوع المنتج.'
        : '- الهاشتاجات: ممنوع إضافة أي هاشتاجات (#) في الإعلان.'
    );
  }
  rules.push(
    opts.includeEmojis
      ? '- الإيموجيز: استخدم إيموجيز مناسبة ومنظمة لتحسين القراءة.'
      : '- الإيموجيز: ممنوع تماماً استخدام أي إيموجيز؛ اكتب نصاً فقط بدون رموز تعبيرية.'
  );
  rules.push(
    opts.includeBullets
      ? '- التنسيق: اعرض أهم المميزات في شكل نقاط واضحة وسريعة القراءة.'
      : '- التنسيق: اكتب الإعلان في فقرات سلسة بدون نقاط تعداد.'
  );
  rules.push(
    opts.includeShippingCod
      ? '- الشحن والضمان: اذكر ميزة الشحن السريع والمعاينة قبل الاستلام والدفع عند الاستلام.'
      : '- الشحن والضمان: لا تذكر تفاصيل الشحن أو المعاينة أو الدفع عند الاستلام.'
  );
  rules.push(
    opts.includeCta
      ? '- الدعوة للطلب (CTA): اختم بدعوة واضحة ومباشرة للطلب أو إرسال رسالة.'
      : '- الدعوة للطلب (CTA): بدون جملة طلب أو تواصل في النهاية.'
  );
  if (opts.includeUrgency) {
    rules.push('- الاستعجال (FOMO): أضف إحساساً بعرض محدود والكمية محدودة لتحفيز الشراء الفوري.');
  }
  if (activeLinks.length > 0) {
    const formattedLinks = activeLinks
      .map((l) => (opts.includeEmojis ? `${l.emoji} ${l.label}: ${l.url}` : `${l.label}: ${l.url}`))
      .join(' | ');
    rules.push(
      `- الروابط الثابتة (إلزامي إدراجها حرفياً كما هي قبل الهاشتاجات بدون أي اختصار أو تعديل): ${formattedLinks}`
    );
  } else {
    rules.push('- الروابط: لا تضف أي روابط مواقع إلكترونية أو قنوات واتساب أو روابط وهمية في الإعلان.');
  }
  if (opts.length === 'short') {
    rules.push('- الطول: قصير جداً ومختصر في 2 إلى 4 سطور فقط.');
  } else if (opts.length === 'detailed') {
    rules.push('- الطول: مفصل وشامل يوضح كل المواصفات والقيمة والفوائد بشكل وافٍ.');
  } else {
    rules.push('- الطول: متوسط ومتوازن ومريح للقراءة السريعة على الموبايل.');
  }

  return `\n\n[إعدادات وتفضيلات أسلوب الكتابة الإلزامية — التزم بها حرفياً 100%]:\n${rules.join('\n')}`;
}

function stripEmojis(text: string): string {
  return text
    .replace(/[\p{Extended_Pictographic}\uFE0F\u200D]/gu, '')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/ +\n/g, '\n')
    .trim();
}

// Helper: Smart Rule-Based Copy Fallback (Zero-latency fallback)
export function generateDirectResponseFallback(
  product: any,
  presetKey: string,
  rawOptions?: AdCopyOptions
): string {
  const opts = normalizeCopyOptions(rawOptions);
  const title = (product.title || 'منتج مميز').replace(/^[\s/\\]+/, '').trim() || 'منتج مميز';
  const price = `${product.price || ''} ${product.currency || 'EGP'}`.trim();
  const desc = product.description || 'خامات عالية الجودة وتصميم عصري عملي مناسب للاستخدام اليومي.';
  const e = (emoji: string) => (opts.includeEmojis ? `${emoji} ` : '');

  const lines: string[] = [];

  if (presetKey === 'tiktok_reels') {
    lines.push(`${e('🎬')}سكريبت ريلز سريع لـ ${title}`);
    if (opts.length === 'short') {
      lines.push(`${e('⚡')}${desc}`);
      if (opts.includePrice) lines.push(`${e('💰')}السعر: ${price} فقط!`);
    } else {
      lines.push('');
      lines.push(`${e('⏱️')}[0-3 ثواني]: لو بتدور على أعلى جودة وأفضل اختيار، الفيديو ده معمول ليك بالظبط!`);
      lines.push(`${e('🎥')}[4-15 ثانية]: شوف معانا ${title} على الطبيعة.. ${desc}`);
      if (opts.includePrice) {
        lines.push(`${e('⚡')}[16-25 ثانية]: وسعر القطعة النهاردة بـ ${price} فقط!`);
      }
      if (opts.includeUrgency) {
        lines.push(`${e('🔥')}الكمية محدودة جداً لفترة قصيرة!`);
      }
      if (opts.includeCta) {
        lines.push(`${e('🛒')}[26-30 ثانية]: اطلب دلوقتي من الرابط أو ابعتلنا رسالة خاصة!`);
      }
    }
  } else if (presetKey === 'whatsapp_direct') {
    lines.push(`أهلاً بحضرتك يا فندم! ${e('🌟')}`);
    lines.push(`بخصوص استفسارك عن *${title}*:`);
    lines.push('');
    if (opts.length !== 'short') {
      lines.push(`${e('✨')}*أهم المواصفات:*`);
    }
    lines.push(desc);
    if (opts.includePrice) {
      lines.push('');
      lines.push(`${e('💰')}*السعر:* ${price} فقط!`);
    }
    if (opts.includeShippingCod) {
      lines.push(`${e('🚚')}*الشحن:* متاح شحن سريع لجميع المحافظات.`);
      lines.push(`${e('🛡️')}*الضمان:* الدفع عند الاستلام مع إمكانية المعاينة قبل الدفع.`);
    }
    if (opts.includeUrgency) {
      lines.push(`${e('🔥')}الكمية المتاحة محدودة جداً بأسبقية الحجز.`);
    }
    if (opts.includeCta) {
      lines.push('');
      lines.push(
        opts.length === 'short'
          ? 'لتأكيد الأوردر ابعتلنا الاسم والموبايل والعنوان.'
          : 'لتأكيد الأوردر برجاء إرسال:\n1. الاسم:\n2. رقم الموبايل:\n3. العنوان بالتفصيل:'
      );
    }
  } else {
    // fb_ig_feed, flash_sale, b2b_wholesale, default
    if (presetKey === 'flash_sale' || opts.includeUrgency) {
      lines.push(`${e('🔥')}عرض خاص وكمية محدودة جداً! ${e('⏳')}`);
    } else if (presetKey === 'b2b_wholesale') {
      lines.push(`${e('📢')}لتجار التجزئة وأصحاب المحلات والمسوقين أونلاين ${e('💼')}`);
    } else {
      lines.push(`${e('✨')}الحل الأمثل اللي بتدور عليه وصل!`);
    }

    if (opts.length === 'short') {
      lines.push(`*${title}* — ${desc}`);
      if (opts.includePrice) lines.push(`${e('💰')}السعر: ${price} فقط!`);
      if (opts.includeShippingCod) lines.push(`${e('🚚')}شحن سريع + معاينة قبل الاستلام.`);
      if (opts.includeCta) lines.push(`${e('📩')}ابعتلنا رسالة للطلب الفوري!`);
    } else {
      lines.push('');
      lines.push(`بنقدملك *${title}* بجودة استثنائية وأداء لا غنى عنه! ${e('💎')}`);
      lines.push('');
      lines.push(`${e('🌟')}*ليه تختاره؟*`);
      lines.push(desc);

      if (opts.includePrice) {
        lines.push('');
        lines.push(`${e('💰')}*السعر:* ${price} فقط!`);
      }

      if (opts.includeShippingCod) {
        lines.push('');
        if (opts.includeBullets) {
          lines.push(`${e('🛡️')}*مميزاتنا:*`);
          lines.push('- معاينة قبل الاستلام لراحتك التامة.');
          lines.push('- دفع عند الاستلام.');
          lines.push('- توصيل سريع لحد باب البيت.');
        } else {
          lines.push(`${e('🛡️')}معاينة قبل الاستلام ودفع عند الاستلام مع توصيل سريع لحد باب البيت.`);
        }
      }

      if (opts.length === 'detailed' && presetKey === 'b2b_wholesale') {
        lines.push('');
        lines.push(`${e('🔹')}منتج سريع البيع ومضمون الإقبال ومتوفر بكميات للمحلات والمتاجر الإلكترونية بهامش ربح ممتاز.`);
      } else if (opts.length === 'detailed') {
        lines.push('');
        lines.push(`${e('⭐')}اختيار عملي وشيك يجمع بين الجودة العالية والتفاصيل الراقية التي تناسب ذوقك.`);
      }

      if (opts.includeUrgency) {
        lines.push('');
        lines.push(`${e('⚠️')}الكمية محدودة جداً بأسبقية الحجز — الحق العرض قبل النفاد!`);
      }

      if (opts.includeCta) {
        lines.push('');
        lines.push(`${e('📩')}للطلب الفوري: ابعتلنا رسالة على الصفحة أو سيب تعليق بـ "تفاصيل" وهنتواصل معاك فوراً!`);
      }
    }
  }

  const activeLinks = buildActiveFixedLinks(opts);
  if (activeLinks.length > 0) {
    lines.push('');
    for (const link of activeLinks) {
      lines.push(`${e(link.emoji)}${link.label}: ${link.url}`);
    }
  }

  const fixedTags = parseFixedHashtags(opts.fixedHashtags);
  if (opts.includeHashtags) {
    lines.push('');
    lines.push(buildProductHashtags(title, fixedTags));
  } else if (fixedTags.length > 0) {
    lines.push('');
    lines.push(fixedTags.join(' '));
  }

  let output = lines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  if (!opts.includeEmojis) {
    output = stripEmojis(output);
  }
  return output;
}

// ── GET /api/ai/presets ──────────────────────────────────────────────
router.get('/presets', async (req: Request, res: Response) => {
  try {
    const userId = (req as any).userId;

    // Fetch user customized presets if any
    const userPresets = userId
      ? await prisma.aiAdPreset.findMany({ where: { userId } })
      : [];

    const userPresetMap = new Map(userPresets.map((p) => [p.presetKey, p]));

    // Merge defaults with custom DB overrides
    const merged = DEFAULT_PRESETS.map((def) => {
      const custom = userPresetMap.get(def.presetKey);
      if (custom) {
        return {
          id: custom.id,
          presetKey: custom.presetKey,
          title: custom.title,
          category: custom.category,
          systemPrompt: custom.systemPrompt,
          isDefault: false,
          isCustomized: true,
        };
      }
      return def;
    });

    res.json(merged);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// ── POST /api/ai/presets ─────────────────────────────────────────────
router.post('/presets', async (req: Request, res: Response) => {
  try {
    const userId = (req as any).userId;
    if (!userId) {
      return res.status(401).json({ error: 'Authentication required' });
    }

    const { presetKey, systemPrompt, title, category } = req.body;
    if (!presetKey || !systemPrompt) {
      return res.status(400).json({ error: 'presetKey and systemPrompt are required' });
    }

    const defaultDef = DEFAULT_PRESETS.find((p) => p.presetKey === presetKey);
    const resolvedTitle = title || defaultDef?.title || presetKey;
    const resolvedCategory = category || defaultDef?.category || 'social';

    const saved = await prisma.aiAdPreset.upsert({
      where: {
        userId_presetKey: { userId, presetKey },
      },
      update: {
        systemPrompt,
        title: resolvedTitle,
        category: resolvedCategory,
      },
      create: {
        userId,
        presetKey,
        title: resolvedTitle,
        category: resolvedCategory,
        systemPrompt,
      },
    });

    res.json(saved);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

export async function generateAdCopyForProduct(params: {
  userId?: string;
  product: any;
  presetKey?: string;
  customPrompt?: string;
  tone?: string;
  language?: string;
  options?: AdCopyOptions;
}): Promise<{ copy: string; source: string; presetKey: string }> {
  const {
    userId,
    product,
    presetKey = 'fb_ig_feed',
    customPrompt,
    tone = 'Egyptian Commercial',
    language = 'Arabic',
    options,
  } = params;

  const normalizedOpts = normalizeCopyOptions(options);

  let systemPrompt = customPrompt?.trim();
  if (!systemPrompt) {
    if (userId) {
      const customPreset = await prisma.aiAdPreset.findUnique({
        where: { userId_presetKey: { userId, presetKey } },
      });
      if (customPreset?.systemPrompt) {
        systemPrompt = customPreset.systemPrompt;
      }
    }
    if (!systemPrompt) {
      const def = DEFAULT_PRESETS.find((p) => p.presetKey === presetKey) || DEFAULT_PRESETS[0];
      systemPrompt = def.systemPrompt;
    }
  }

  const titleVal = product.title || '';
  const priceVal = `${product.price || ''} ${product.currency || 'EGP'}`.trim();
  const descVal = product.description || 'عالي الجودة وتصميم مميز';

  const interpolatedPrompt =
    systemPrompt
      .replace(/{title}/gi, titleVal)
      .replace(/{product_name}/gi, titleVal)
      .replace(/{price}/gi, priceVal)
      .replace(/{description}/gi, descVal)
      .replace(/{tone}/gi, tone)
      .replace(/{language}/gi, language) +
    buildOptionsPromptBlock(normalizedOpts);

  if (process.env.GEMINI_API_KEY) {
    try {
      const model = genAI.getGenerativeModel({ model: AI_MODEL_NAME });
      const result = await model.generateContent({
        contents: [{ role: 'user', parts: [{ text: interpolatedPrompt }] }],
        generationConfig: {
          temperature: 0.7,
          maxOutputTokens: 1024,
        },
      });
      const response = await result.response;
      const copy = response.text()?.trim();
      if (copy) {
        const fixedTags = parseFixedHashtags(normalizedOpts.fixedHashtags);
        let finalCopy = ensureFixedLinks(copy, normalizedOpts);
        finalCopy = ensureFixedHashtags(finalCopy, fixedTags);
        if (!normalizedOpts.includeEmojis) {
          finalCopy = stripEmojis(finalCopy);
        }
        return { copy: finalCopy, source: AI_MODEL_NAME, presetKey };
      }
    } catch (geminiError: any) {
      console.warn(`⚠️ [AI Gateway] Gemini call failed (${geminiError.message}). Engaging smart fallback.`);
    }
  }

  const fallbackCopy = generateDirectResponseFallback(product, presetKey, normalizedOpts);
  return { copy: fallbackCopy, source: 'smart-fallback', presetKey };
}

export function generateFallbackAdCopy(
  product: any,
  presetKey = 'fb_ig_feed',
  options?: AdCopyOptions
): string {
  const normalizedOpts = normalizeCopyOptions(options);
  return generateDirectResponseFallback(product, presetKey, normalizedOpts);
}

// ── POST /api/ai/generate-ad ──────────────────────────────────────────
router.post('/generate-ad', async (req: Request, res: Response) => {
  try {
    const userId = (req as any).userId;
    const {
      product,
      presetKey = 'fb_ig_feed',
      customPrompt,
      tone = 'Egyptian Commercial',
      language = 'Arabic',
      options,
    } = req.body;

    if (!product || !product.title) {
      return res.status(400).json({ error: 'Product title and data are required' });
    }

    const result = await generateAdCopyForProduct({
      userId,
      product,
      presetKey,
      customPrompt,
      tone,
      language,
      options,
    });
    res.json(result);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// ── Legacy Compatibility: POST /api/ai/generate-copy ─────────────────
router.post('/generate-copy', async (req: Request, res: Response) => {
  try {
    const { product, tone = 'Professional', language = 'Arabic' } = req.body;

    if (!product || !product.title) {
      return res.status(400).json({ error: 'Product data is required' });
    }

    if (process.env.GEMINI_API_KEY) {
      try {
        const prompt = `Write an engaging social media advertisement for the following product:
Product Name: ${product.title}
Price: ${product.price} ${product.currency}
Description: ${product.description || 'N/A'}

Requirements:
- Tone: ${tone}
- Language: ${language}
- Include a strong Call-to-Action (CTA).
- Include appropriate emojis.
- Return ONLY the ad copy text, no extra conversational filler.`;

        const model = genAI.getGenerativeModel({ model: AI_MODEL_NAME });
        const result = await model.generateContent(prompt);
        const response = await result.response;
        const copy = response.text();
        return res.json({ copy });
      } catch (err: any) {
        console.warn('Gemini legacy call fallback:', err.message);
      }
    }

    const fallbackCopy = generateDirectResponseFallback(product, 'fb_ig_feed');
    res.json({ copy: fallbackCopy });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * POST /api/ai/video-ad
 * Generates a 10-second vertical AI Reel Ad (script via gemini-3.8-flash + optional Remotion MP4 render).
 * Protected by requireAuth + requireSubscription via routes/index.ts.
 */
router.post('/video-ad', async (req, res) => {
  try {
    const { product, videoOptions } = req.body ?? {};
    if (!product || !product.title) {
      return res.status(400).json({ success: false, error: 'product.title is required.' });
    }
    const userId = req.userId || (req as any).user?.id;
    const productInput = {
      title: String(product.title),
      description: product.description ? String(product.description) : undefined,
      price: product.price ?? null,
      compareAtPrice: product.compareAtPrice ?? null,
      currency: product.currency || 'EGP',
      imageUrl:
        (Array.isArray(product.images) && product.images[0]) ||
        product.imageUrl ||
        undefined,
    };
    const opts = (videoOptions || {}) as VideoAdOptions;
    const runnerOnline = Boolean(userId && findOnlineRenderRunner(userId));

    // Local-first: offload rendering directly to the user's online v26.10.28+ Desktop Runner
    if (userId && runnerOnline) {
      const startedAt = Date.now();
      const script = await generateVideoAdScript(productInput, opts);
      const localRes = await dispatchRenderToLocalRunner(userId, script);
      if (localRes.rendered && localRes.videoUrl) {
        return res.json({
          node: 'reel_video',
          success: true,
          rendered: true,
          renderedOn: 'runner',
          runnerOnline: true,
          videoUrl: localRes.videoUrl,
          filename: localRes.filename,
          sizeBytes: localRes.sizeBytes,
          durationSec: 10,
          elapsedMs: Date.now() - startedAt,
          script,
        });
      }
      console.warn(`[AI:video-ad] Runner render fallback (${localRes.code || 'UNKNOWN'}): ${localRes.error || ''}`);
      // Still return AI script + specific error if cloud Remotion isn't available
      const fallback = await reelVideoNode.execute({
        product: productInput,
        options: opts,
        context: { userId, source: 'api' },
      });
      return res.json({
        ...fallback,
        renderedOn: fallback.rendered ? 'cloud' : 'none',
        runnerOnline: true,
        error: fallback.rendered ? undefined : (localRes.error || fallback.error),
        code: fallback.rendered ? undefined : (localRes.code || fallback.code),
      });
    }

    const result = await reelVideoNode.execute({
      product: productInput,
      options: opts,
      context: {
        userId,
        source: 'api',
      },
    });
    res.json({
      ...result,
      renderedOn: result.rendered ? 'cloud' : 'none',
      runnerOnline,
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err?.message || 'Failed to generate video ad.' });
  }
});

export default router;
