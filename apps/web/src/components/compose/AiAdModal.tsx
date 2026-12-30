"use client";

import * as React from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Sparkles,
  X,
  Copy,
  Check,
  RotateCcw,
  Sliders,
  Send,
  Loader2,
  ChevronDown,
  ChevronUp,
  Search,
  Package,
  Layers,
  Zap,
  ShoppingBag,
  MessageCircle,
  Video,
  Flame,
  Briefcase,
  ExternalLink,
  Plus,
  Hash,
  Link2,
} from "lucide-react";
import { useLanguage } from "@/context/LanguageContext";
import {
  getCatalogs,
  getCatalogProducts,
  getAiPresets,
  saveAiPreset,
  generateAd,
  type Catalog,
  type Product,
  type AiAdPreset,
  type AdCopyOptions,
} from "@/lib/api";

type BooleanCopyOptionKey =
  | "includePrice"
  | "includeHashtags"
  | "includeEmojis"
  | "includeBullets"
  | "includeShippingCod"
  | "includeCta"
  | "includeUrgency"
  | "includeWebsiteLink"
  | "includeWhatsappChannel"
  | "includeCustomLink";

const DEFAULT_COPY_OPTIONS: Required<AdCopyOptions> = {
  includePrice: true,
  includeHashtags: true,
  includeEmojis: true,
  includeBullets: true,
  includeShippingCod: true,
  includeCta: true,
  includeUrgency: false,
  includeWebsiteLink: false,
  includeWhatsappChannel: false,
  includeCustomLink: false,
  length: "medium",
  fixedHashtags: "",
  websiteUrl: "",
  whatsappChannelUrl: "",
  customLinkLabel: "",
  customLinkUrl: "",
  videoOptions: { enabled: false },
};

const COPY_OPTIONS_STORAGE_KEY = "quazlink_ai_ad_copy_options_v1";

interface AiAdModalProps {
  isOpen: boolean;
  onClose: () => void;
  onApply: (content: string, mediaUrls: string[]) => void;
  initialProduct?: Product | null;
}

const PRESET_ICONS: Record<string, React.ReactNode> = {
  fb_ig_feed: <ShoppingBag className="w-4 h-4 text-cyan-400" />,
  tiktok_reels: <Video className="w-4 h-4 text-pink-400" />,
  whatsapp_direct: <MessageCircle className="w-4 h-4 text-emerald-400" />,
  flash_sale: <Flame className="w-4 h-4 text-amber-400" />,
  b2b_wholesale: <Briefcase className="w-4 h-4 text-indigo-400" />,
};

export function AiAdModal({ isOpen, onClose, onApply, initialProduct }: AiAdModalProps) {
  const { isAr } = useLanguage();
  // Catalogs & Products state
  const [catalogs, setCatalogs] = React.useState<Catalog[]>([]);
  const [selectedCatalogId, setSelectedCatalogId] = React.useState<string>("");
  const [products, setProducts] = React.useState<Product[]>([]);
  const [loadingProducts, setLoadingProducts] = React.useState(false);
  const [productSearch, setProductSearch] = React.useState("");
  const [selectedProduct, setSelectedProduct] = React.useState<Product | null>(initialProduct || null);
  const [showProductPicker, setShowProductPicker] = React.useState(!initialProduct);

  // Presets & Prompt state
  const [presets, setPresets] = React.useState<AiAdPreset[]>([]);
  const [activePresetKey, setActivePresetKey] = React.useState<string>("fb_ig_feed");
  const [showPromptEditor, setShowPromptEditor] = React.useState(false);
  const [customPrompt, setCustomPrompt] = React.useState("");
  const [savingPreset, setSavingPreset] = React.useState(false);
  const [presetSavedMsg, setPresetSavedMsg] = React.useState(false);

  // Generation state
  const [generating, setGenerating] = React.useState(false);
  const [adCopy, setAdCopy] = React.useState("");
  const [generationSource, setGenerationSource] = React.useState<string | null>(null);
  const [copied, setCopied] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  // Quick refinement customized input state
  const [showCustomRefinement, setShowCustomRefinement] = React.useState(false);
  const [customRefinementText, setCustomRefinementText] = React.useState("");

  // Persisted Description Style & Content Settings (Toggleable labels)
  const [copyOptions, setCopyOptions] = React.useState<Required<AdCopyOptions>>(DEFAULT_COPY_OPTIONS);

  React.useEffect(() => {
    try {
      const saved = localStorage.getItem(COPY_OPTIONS_STORAGE_KEY);
      if (saved) {
        setCopyOptions({ ...DEFAULT_COPY_OPTIONS, ...JSON.parse(saved) });
      }
    } catch {}
  }, []);

  const toggleCopyOption = (key: BooleanCopyOptionKey) => {
    setCopyOptions((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      try {
        localStorage.setItem(COPY_OPTIONS_STORAGE_KEY, JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  const updateFixedLinkField = (
    field: "websiteUrl" | "whatsappChannelUrl" | "customLinkUrl",
    toggleKey: "includeWebsiteLink" | "includeWhatsappChannel" | "includeCustomLink",
    value: string
  ) => {
    setCopyOptions((prev) => {
      const next: Required<AdCopyOptions> = {
        ...prev,
        [field]: value,
        [toggleKey]: !prev[field].trim() && value.trim().length > 0 ? true : prev[toggleKey],
      };
      try {
        localStorage.setItem(COPY_OPTIONS_STORAGE_KEY, JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  const setCustomLinkLabel = (value: string) => {
    setCopyOptions((prev) => {
      const next = { ...prev, customLinkLabel: value };
      try {
        localStorage.setItem(COPY_OPTIONS_STORAGE_KEY, JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  const setCopyLength = (length: "short" | "medium" | "detailed") => {
    setCopyOptions((prev) => {
      const next = { ...prev, length };
      try {
        localStorage.setItem(COPY_OPTIONS_STORAGE_KEY, JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  const setFixedHashtags = (value: string) => {
    setCopyOptions((prev) => {
      const next = { ...prev, fixedHashtags: value };
      try {
        localStorage.setItem(COPY_OPTIONS_STORAGE_KEY, JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  const parsedFixedTags = React.useMemo(() => {
    const raw = copyOptions.fixedHashtags || "";
    const out: string[] = [];
    const seen = new Set<string>();
    for (const tok of raw.split(/[\s,،;|]+/)) {
      const clean = tok.trim().replace(/^#+/, "").replace(/[^\p{L}\p{N}_-]+/gu, "");
      if (!clean) continue;
      const tag = `#${clean}`;
      const k = tag.toLowerCase();
      if (!seen.has(k)) {
        seen.add(k);
        out.push(tag);
      }
    }
    return out;
  }, [copyOptions.fixedHashtags]);

  // Load catalogs and presets on mount
  React.useEffect(() => {
    if (!isOpen) return;

    getCatalogs()
      .then((cats) => {
        setCatalogs(cats);
        if (cats.length > 0 && !selectedCatalogId) {
          setSelectedCatalogId(cats[0].id);
        }
      })
      .catch(console.error);

    getAiPresets()
      .then((prs) => {
        setPresets(prs);
        if (prs.length > 0) {
          const current = prs.find((p) => p.presetKey === activePresetKey) || prs[0];
          setCustomPrompt(current.systemPrompt);
        }
      })
      .catch(console.error);
  }, [isOpen]);

  // Load products when selected catalog changes
  React.useEffect(() => {
    if (!selectedCatalogId) return;
    setLoadingProducts(true);
    getCatalogProducts(selectedCatalogId)
      .then((prods) => {
        setProducts(prods);
        if (!selectedProduct && prods.length > 0) {
          setSelectedProduct(prods[0]);
        }
      })
      .catch((e) => setError("Failed to load products: " + e.message))
      .finally(() => setLoadingProducts(false));
  }, [selectedCatalogId]);

  // If initial product passed, set it
  React.useEffect(() => {
    if (initialProduct) {
      setSelectedProduct(initialProduct);
      setShowProductPicker(false);
    }
  }, [initialProduct]);

  // When active preset tab changes, update prompt editor
  const handlePresetSelect = (presetKey: string) => {
    setActivePresetKey(presetKey);
    const found = presets.find((p) => p.presetKey === presetKey);
    if (found) {
      setCustomPrompt(found.systemPrompt);
    }
  };

  // Generate Ad Copy
  const handleGenerate = async (refinementInstructions?: string) => {
    if (!selectedProduct) {
      setError("Please select a product first");
      return;
    }

    setGenerating(true);
    setError(null);

    let promptToSend = customPrompt;
    if (refinementInstructions) {
      promptToSend = `${customPrompt}\n\n[Refinement / Special Instruction]: ${refinementInstructions}`;
    }

    try {
      const res = await generateAd({
        product: selectedProduct,
        presetKey: activePresetKey,
        customPrompt: promptToSend,
        options: copyOptions,
      });

      setAdCopy(res.copy);
      setGenerationSource(res.source || null);
    } catch (e: any) {
      setError("Generation failed: " + e.message);
    } finally {
      setGenerating(false);
    }
  };

  // Save customized prompt as default for this preset
  const handleSavePresetPrompt = async () => {
    setSavingPreset(true);
    try {
      await saveAiPreset({
        presetKey: activePresetKey,
        systemPrompt: customPrompt,
      });
      setPresetSavedMsg(true);
      setTimeout(() => setPresetSavedMsg(false), 3000);
      const updated = await getAiPresets();
      setPresets(updated);
    } catch (e: any) {
      alert("Failed to save preset: " + e.message);
    } finally {
      setSavingPreset(false);
    }
  };

  // Copy to clipboard
  const handleCopy = () => {
    if (!adCopy) return;
    navigator.clipboard.writeText(adCopy);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  // Apply to Compose form
  const handleApplyToCompose = () => {
    if (!adCopy) return;
    const mediaUrls: string[] = [];
    if (selectedProduct) {
      if (selectedProduct.images && selectedProduct.images.length > 0) {
        mediaUrls.push(...selectedProduct.images);
      } else if (selectedProduct.imageUrl) {
        mediaUrls.push(selectedProduct.imageUrl);
      }
    }
    onApply(adCopy, mediaUrls);
    onClose();
  };

  // Insert token into prompt
  const insertToken = (token: string) => {
    setCustomPrompt((prev) => prev + ` ${token} `);
  };

  const filteredProducts = products.filter((p) =>
    p.title.toLowerCase().includes(productSearch.toLowerCase())
  );

  const activePreset = presets.find((p) => p.presetKey === activePresetKey);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/80 backdrop-blur-md overflow-y-auto">
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 15 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 15 }}
        className="w-full max-w-5xl bg-[#090d16] border border-cyan-500/20 rounded-2xl sm:rounded-3xl shadow-[0_0_50px_rgba(34,211,238,0.15)] overflow-hidden flex flex-col max-h-[92vh]"
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-white/10 flex items-center justify-between bg-gradient-to-r from-[var(--color-quaz-purple)]/15 via-transparent to-[var(--color-quaz-cyan)]/15">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-gradient-to-br from-[var(--color-quaz-purple)] to-[var(--color-quaz-cyan)] text-black shadow-[0_0_15px_rgba(34,211,238,0.4)]">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-white flex items-center gap-2">
                <span>AI Ad from Catalog</span>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-cyan-500/10 text-cyan-300 border border-cyan-500/30 uppercase font-mono">
                  gemini-3.8-flash
                </span>
              </h2>
              <p className="text-xs text-gray-400">
                {isAr ? "توليد إعلانات وحملات تسويقية ذكية ومبيعات مباشرة من بيانات منتجات الكتالوج" : "Generate high-converting ad copy and sales campaigns directly from product data"}
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-2 rounded-xl text-gray-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body (2 Columns on Desktop) */}
        <div className="flex-1 overflow-y-auto grid grid-cols-1 lg:grid-cols-12 gap-0 divide-y lg:divide-y-0 lg:divide-x lg:divide-x-reverse divide-white/10">
          {/* Left Column: Product & Campaign Config (5 cols) */}
          <div className="lg:col-span-5 p-5 space-y-5 bg-black/20 flex flex-col">
            {/* Selected Product Banner */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-gray-300 uppercase tracking-wider flex items-center gap-1.5">
                  <Package className="w-3.5 h-3.5 text-cyan-400" />
                  {isAr ? "المنتج المستهدف" : "Target Product"}
                </span>
                <button
                  type="button"
                  onClick={() => setShowProductPicker((prev) => !prev)}
                  className="text-xs text-cyan-400 hover:text-cyan-300 flex items-center gap-1 cursor-pointer font-medium"
                >
                  <span>{showProductPicker ? (isAr ? "إخفاء القائمة" : "Hide Picker") : (isAr ? "تغيير المنتج" : "Change Product")}</span>
                  {showProductPicker ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                </button>
              </div>

              {selectedProduct ? (
                <div className="p-3.5 rounded-2xl bg-white/5 border border-white/10 flex items-center gap-3.5 hover:border-cyan-500/30 transition-all">
                  {selectedProduct.imageUrl || (selectedProduct.images && selectedProduct.images[0]) ? (
                    <img
                      src={selectedProduct.imageUrl || selectedProduct.images![0]}
                      alt={selectedProduct.title}
                      className="w-16 h-16 rounded-xl object-cover bg-black/40 border border-white/10 shrink-0"
                    />
                  ) : (
                    <div className="w-16 h-16 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center text-xs text-gray-500 shrink-0">
                      No Img
                    </div>
                  )}
                  <div className="flex-1 min-w-0">
                    <h4 className="text-sm font-bold text-white truncate">{selectedProduct.title}</h4>
                    <p className="text-xs text-cyan-400 font-mono font-bold mt-0.5">
                      {selectedProduct.price} {selectedProduct.currency || "EGP"}
                    </p>
                    {selectedProduct.images && selectedProduct.images.length > 1 && (
                      <span className="text-[10px] text-gray-400">
                        {isAr ? `+${selectedProduct.images.length} صور مرفقة` : `+${selectedProduct.images.length} attached photos`}
                      </span>
                    )}
                  </div>
                </div>
              ) : (
                <div className="p-4 rounded-xl border border-dashed border-white/15 text-center text-xs text-gray-400">
                  {isAr ? "لم يتم اختيار منتج بعد" : "No product selected yet"}
                </div>
              )}
            </div>

            {/* Product Picker Drawer */}
            <AnimatePresence>
              {showProductPicker && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: "auto", opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  className="overflow-hidden space-y-3 p-3 rounded-2xl bg-black/50 border border-white/10"
                >
                  <div className="flex gap-2">
                    <select
                      value={selectedCatalogId}
                      onChange={(e) => setSelectedCatalogId(e.target.value)}
                      className="text-xs px-2.5 py-1.5 rounded-lg bg-white/5 border border-white/10 text-white focus:outline-none focus:border-cyan-400"
                    >
                      {catalogs.map((c) => (
                        <option key={c.id} value={c.id} className="bg-[#090d16] text-white">
                          {c.name}
                        </option>
                      ))}
                    </select>
                    <div className="relative flex-1">
                      <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-500" />
                      <input
                        type="text"
                        value={productSearch}
                        onChange={(e) => setProductSearch(e.target.value)}
                        placeholder={isAr ? "بحث عن منتج..." : "Search products..."}
                        className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-white/5 border border-white/10 text-white text-xs focus:outline-none focus:border-cyan-400"
                      />
                    </div>
                  </div>

                  <div className="max-h-48 overflow-y-auto space-y-1.5 pr-1">
                    {loadingProducts ? (
                      <div className="py-6 text-center text-xs text-gray-400 flex items-center justify-center gap-2">
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-cyan-400" />
                        <span>{isAr ? "جاري تحميل المنتجات..." : "Loading products..."}</span>
                      </div>
                    ) : filteredProducts.length === 0 ? (
                      <div className="py-4 text-center text-xs text-gray-500">{isAr ? "لا توجد منتجات مطابقة" : "No matching products found"}</div>
                    ) : (
                      filteredProducts.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => {
                            setSelectedProduct(p);
                            setShowProductPicker(false);
                          }}
                          className={`w-full text-right p-2 rounded-xl flex items-center justify-between text-xs transition-colors cursor-pointer ${
                            selectedProduct?.id === p.id
                              ? "bg-cyan-500/20 border border-cyan-500/40 text-cyan-300 font-bold"
                              : "hover:bg-white/5 text-gray-300 border border-transparent"
                          }`}
                        >
                          <span className="truncate">{p.title}</span>
                          <span className="font-mono text-cyan-400 shrink-0 ml-2">
                            {p.price} {p.currency}
                          </span>
                        </button>
                      ))
                    )}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Campaign Preset Tabs */}
            <div className="space-y-2">
              <span className="text-xs font-semibold text-gray-300 uppercase tracking-wider flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-cyan-400" />
                {isAr ? "قالب ونوع الحملة التسويقية" : "Campaign Type & Preset Template"}
              </span>

              <div className="grid grid-cols-1 gap-1.5">
                {presets.map((p) => {
                  const isActive = p.presetKey === activePresetKey;
                  return (
                    <button
                      key={p.presetKey}
                      type="button"
                      onClick={() => handlePresetSelect(p.presetKey)}
                      className={`w-full text-right px-3.5 py-2.5 rounded-xl border flex items-center gap-3 transition-all cursor-pointer ${
                        isActive
                          ? "bg-cyan-500/10 border-cyan-500/40 shadow-[0_0_15px_rgba(34,211,238,0.1)] text-white"
                          : "bg-white/5 border-white/5 hover:border-white/15 text-gray-400 hover:text-gray-200"
                      }`}
                    >
                      <div className="p-2 rounded-lg bg-black/40 shrink-0">
                        {PRESET_ICONS[p.presetKey] || <Sparkles className="w-4 h-4 text-cyan-400" />}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="text-xs font-bold truncate">{p.title}</div>
                        <div className="text-[10px] text-gray-500 truncate">
                          {p.presetKey === "fb_ig_feed" && (isAr ? "صيغة AIDA لهوك المشاهدة والمبيعات" : "AIDA hook for attention & feed conversions")}
                          {p.presetKey === "tiktok_reels" && (isAr ? "سكريبت فيديو سريع 15-30 ثانية بالمشاهد" : "Fast 15-30s viral short script with visual cues")}
                          {p.presetKey === "whatsapp_direct" && (isAr ? "رسالة ودودة لإغلاق الصفقات والأوردرات" : "Friendly direct sales closing pitch & order CTA")}
                          {p.presetKey === "flash_sale" && (isAr ? "عرض لفترة محدودة وتحفيز الشراء الفوري" : "Urgent FOMO flash offer driving impulse buys")}
                          {p.presetKey === "b2b_wholesale" && (isAr ? "عرض كميات وتجار وموزعين بهامش ربح" : "Bulk order B2B pricing & distributor profit margins")}
                        </div>
                      </div>
                      {isActive && <div className="w-2 h-2 rounded-full bg-cyan-400 shrink-0"></div>}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Description Style & Content Labels */}
            <div className="space-y-2.5 pt-2 border-t border-white/10">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-gray-300 uppercase tracking-wider flex items-center gap-1.5">
                  <Sliders className="w-3.5 h-3.5 text-cyan-400" />
                  {isAr ? "إعدادات ومحتوى الوصف" : "Description Content Settings"}
                </span>
                <span className="text-[10px] text-gray-500">
                  {isAr ? "تُحفظ تلقائياً" : "Auto-saved"}
                </span>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {([
                  { key: "includePrice", icon: "💰", ar: "السعر", en: "Price" },
                  { key: "includeHashtags", icon: "#", ar: "هاشتاجات", en: "Hashtags" },
                  { key: "includeEmojis", icon: "✨", ar: "إيموجيز", en: "Emojis" },
                  { key: "includeBullets", icon: "•", ar: "نقاط مميزات", en: "Bullets" },
                  { key: "includeShippingCod", icon: "🚚", ar: "شحن ومعاينة", en: "Shipping & COD" },
                  { key: "includeCta", icon: "📩", ar: "دعوة للطلب", en: "CTA" },
                  { key: "includeUrgency", icon: "🔥", ar: "عرض محدود", en: "Urgency" },
                  { key: "includeWebsiteLink", icon: "🌐", ar: "رابط الموقع", en: "Website Link" },
                  { key: "includeWhatsappChannel", icon: "📢", ar: "قناة واتساب", en: "WhatsApp Channel" },
                  { key: "includeCustomLink", icon: "🔗", ar: "رابط إضافي", en: "Extra Link" },
                ] as const).map((item) => {
                  const active = copyOptions[item.key];
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => toggleCopyOption(item.key)}
                      className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border transition-all flex items-center gap-1.5 cursor-pointer ${
                        active
                          ? "bg-cyan-500/15 border-cyan-500/50 text-cyan-200 shadow-[0_0_10px_rgba(34,211,238,0.18)]"
                          : "bg-white/[0.03] border-white/10 text-gray-400 hover:text-gray-200 hover:border-white/20"
                      }`}
                    >
                      <span>{item.icon}</span>
                      <span>{isAr ? item.ar : item.en}</span>
                      {active && <Check className="w-3 h-3 text-cyan-400" />}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-1.5 pt-0.5">
                <span className="text-[10px] text-gray-400 mr-1">
                  {isAr ? "الطول:" : "Length:"}
                </span>
                {([
                  { value: "short", ar: "قصير", en: "Short" },
                  { value: "medium", ar: "متوسط", en: "Medium" },
                  { value: "detailed", ar: "مفصل", en: "Detailed" },
                ] as const).map((len) => {
                  const active = copyOptions.length === len.value;
                  return (
                    <button
                      key={len.value}
                      type="button"
                      onClick={() => setCopyLength(len.value)}
                      className={`px-2.5 py-1 rounded-md text-[10px] font-bold border transition-all cursor-pointer ${
                        active
                          ? "bg-purple-500/20 border-purple-500/50 text-purple-200"
                          : "bg-white/[0.03] border-white/10 text-gray-500 hover:text-gray-300"
                      }`}
                    >
                      {isAr ? len.ar : len.en}
                    </button>
                  );
                })}
              </div>

              {/* Fixed / Essential Brand Hashtags */}
              <div className="space-y-1.5 pt-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-[10px] font-semibold text-cyan-300 flex items-center gap-1">
                    <Hash className="w-3 h-3 text-cyan-400" />
                    {isAr
                      ? "هاشتاجات ثابتة (تُضاف تلقائياً لكل بوست)"
                      : "Fixed Brand Hashtags (Always included)"}
                  </label>
                  {parsedFixedTags.length > 0 && (
                    <span className="text-[10px] text-gray-500 font-mono">
                      {parsedFixedTags.length} {isAr ? "ثابت" : "fixed"}
                    </span>
                  )}
                </div>
                <input
                  type="text"
                  value={copyOptions.fixedHashtags}
                  onChange={(e) => setFixedHashtags(e.target.value)}
                  placeholder={
                    isAr
                      ? "مثال: #HouseOfGlass #آل_عاشور #Hyalos"
                      : "e.g. #HouseOfGlass #YourBrand #Egypt"
                  }
                  className="w-full px-3 py-2 rounded-lg bg-black/50 border border-white/10 focus:border-cyan-500/60 text-xs text-white placeholder-gray-500 focus:outline-none transition-colors"
                />
                {parsedFixedTags.length > 0 && (
                  <div className="flex flex-wrap gap-1 pt-0.5">
                    {parsedFixedTags.map((tag) => (
                      <span
                        key={tag}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-cyan-500/10 border border-cyan-500/30 text-[10px] font-semibold text-cyan-200"
                      >
                        {tag}
                        <button
                          type="button"
                          onClick={() =>
                            setFixedHashtags(parsedFixedTags.filter((t) => t !== tag).join(" "))
                          }
                          className="text-cyan-400/70 hover:text-rose-300 cursor-pointer leading-none"
                          title={isAr ? "إزالة" : "Remove"}
                        >
                          ×
                        </button>
                      </span>
                    ))}
                  </div>
                )}
                <p className="text-[10px] text-gray-500 leading-tight">
                  {copyOptions.includeHashtags
                    ? isAr
                      ? "+ الذكاء الاصطناعي هيضيف معاها هاشتاجات ديناميكية حسب نوع كل منتج."
                      : "+ AI will also generate extra hashtags tailored to each product."
                    : isAr
                      ? "سيتم إضافة الهاشتاجات الثابتة فقط (لأن زر Hashtags متوقف)."
                      : "Only your fixed hashtags will be appended (dynamic Hashtags toggle is off)."}
                </p>
              </div>

              {/* Fixed Links (Website, WhatsApp Channel, Extra Link) */}
              <div className="space-y-2 pt-2 border-t border-white/5">
                <label className="text-[10px] font-semibold text-cyan-300 flex items-center gap-1">
                  <Link2 className="w-3 h-3 text-cyan-400" />
                  {isAr
                    ? "روابط ثابتة (تُضاف للإعلان حسب التفعيل بالأعلى)"
                    : "Fixed Links (Included when toggled ON above)"}
                </label>

                <div className="space-y-1.5">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs shrink-0" title={isAr ? "رابط الموقع" : "Website"}>🌐</span>
                    <input
                      type="text"
                      dir="ltr"
                      value={copyOptions.websiteUrl}
                      onChange={(e) =>
                        updateFixedLinkField("websiteUrl", "includeWebsiteLink", e.target.value)
                      }
                      placeholder="https://www.hg-alshour.online"
                      className={`flex-1 px-2.5 py-1.5 rounded-lg bg-black/50 border text-[11px] focus:outline-none focus:border-cyan-500/60 transition-opacity ${
                        copyOptions.includeWebsiteLink
                          ? "border-cyan-500/40 text-white"
                          : "border-white/10 text-gray-400 opacity-70"
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => toggleCopyOption("includeWebsiteLink")}
                      className={`text-[9px] px-2 py-1 rounded font-bold cursor-pointer shrink-0 ${
                        copyOptions.includeWebsiteLink
                          ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                          : "bg-white/5 text-gray-500 border border-white/10"
                      }`}
                    >
                      {copyOptions.includeWebsiteLink
                        ? isAr ? "مفعّل" : "ON"
                        : isAr ? "متوقف" : "OFF"}
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <span className="text-xs shrink-0" title={isAr ? "قناة الواتساب" : "WhatsApp Channel"}>📢</span>
                    <input
                      type="text"
                      dir="ltr"
                      value={copyOptions.whatsappChannelUrl}
                      onChange={(e) =>
                        updateFixedLinkField(
                          "whatsappChannelUrl",
                          "includeWhatsappChannel",
                          e.target.value
                        )
                      }
                      placeholder="https://whatsapp.com/channel/..."
                      className={`flex-1 px-2.5 py-1.5 rounded-lg bg-black/50 border text-[11px] focus:outline-none focus:border-cyan-500/60 transition-opacity ${
                        copyOptions.includeWhatsappChannel
                          ? "border-cyan-500/40 text-white"
                          : "border-white/10 text-gray-400 opacity-70"
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => toggleCopyOption("includeWhatsappChannel")}
                      className={`text-[9px] px-2 py-1 rounded font-bold cursor-pointer shrink-0 ${
                        copyOptions.includeWhatsappChannel
                          ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                          : "bg-white/5 text-gray-500 border border-white/10"
                      }`}
                    >
                      {copyOptions.includeWhatsappChannel
                        ? isAr ? "مفعّل" : "ON"
                        : isAr ? "متوقف" : "OFF"}
                    </button>
                  </div>

                  {(copyOptions.includeCustomLink || copyOptions.customLinkUrl.trim()) && (
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs shrink-0">🔗</span>
                      <input
                        type="text"
                        value={copyOptions.customLinkLabel}
                        onChange={(e) => setCustomLinkLabel(e.target.value)}
                        placeholder={isAr ? "الاسم" : "Label"}
                        className="w-24 px-2 py-1.5 rounded-lg bg-black/50 border border-white/10 text-[11px] text-white focus:outline-none focus:border-cyan-500/60"
                      />
                      <input
                        type="text"
                        dir="ltr"
                        value={copyOptions.customLinkUrl}
                        onChange={(e) =>
                          updateFixedLinkField("customLinkUrl", "includeCustomLink", e.target.value)
                        }
                        placeholder="https://..."
                        className={`flex-1 px-2.5 py-1.5 rounded-lg bg-black/50 border text-[11px] focus:outline-none focus:border-cyan-500/60 ${
                          copyOptions.includeCustomLink
                            ? "border-cyan-500/40 text-white"
                            : "border-white/10 text-gray-400 opacity-70"
                        }`}
                      />
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Advanced Prompt Editor Drawer */}
            <div className="pt-2 border-t border-white/10 space-y-2">
              <button
                type="button"
                onClick={() => setShowPromptEditor((prev) => !prev)}
                className="w-full flex items-center justify-between text-xs text-gray-400 hover:text-white py-1 cursor-pointer"
              >
                <span className="flex items-center gap-1.5 font-medium">
                  <Sliders className="w-3.5 h-3.5 text-cyan-400" />
                  {isAr ? "تخصيص تعليمات الذكاء الاصطناعي (Prompt Instructions)" : "Customize AI Prompt Instructions"}
                </span>
                {showPromptEditor ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              </button>

              <AnimatePresence>
                {showPromptEditor && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: "auto", opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    className="overflow-hidden space-y-2.5 pt-1"
                  >
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => insertToken("{title}")}
                        className="text-[10px] px-2 py-0.5 rounded-md bg-white/5 hover:bg-white/10 text-cyan-300 border border-white/10"
                      >
                        {isAr ? "+ اسم المنتج" : "+ Product Name"}
                      </button>
                      <button
                        type="button"
                        onClick={() => insertToken("{price}")}
                        className="text-[10px] px-2 py-0.5 rounded-md bg-white/5 hover:bg-white/10 text-cyan-300 border border-white/10"
                      >
                        {isAr ? "+ السعر" : "+ Price"}
                      </button>
                      <button
                        type="button"
                        onClick={() => insertToken("{description}")}
                        className="text-[10px] px-2 py-0.5 rounded-md bg-white/5 hover:bg-white/10 text-cyan-300 border border-white/10"
                      >
                        {isAr ? "+ الوصف" : "+ Description"}
                      </button>
                    </div>

                    <textarea
                      rows={5}
                      value={customPrompt}
                      onChange={(e) => setCustomPrompt(e.target.value)}
                      className="w-full p-2.5 text-xs rounded-xl bg-black/60 border border-white/10 text-gray-200 focus:outline-none focus:border-cyan-400 font-mono leading-relaxed"
                    />

                    <div className="flex items-center justify-between">
                      <button
                        type="button"
                        onClick={handleSavePresetPrompt}
                        disabled={savingPreset}
                        className="text-[11px] px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white font-medium flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        {savingPreset ? <Loader2 className="w-3 h-3 animate-spin" /> : <Check className="w-3 h-3 text-cyan-400" />}
                        <span>{isAr ? "حفظ كإعداد افتراضي لي" : "Save as My Default Preset"}</span>
                      </button>

                      {presetSavedMsg && (
                        <span className="text-[11px] text-emerald-400 font-medium animate-pulse">
                          {isAr ? "تم الحفظ بنجاح!" : "Saved successfully!"}
                        </span>
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Generate Action Button */}
            <div className="mt-auto pt-4">
              <button
                type="button"
                onClick={() => handleGenerate()}
                disabled={generating || !selectedProduct}
                className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-[var(--color-quaz-purple)] to-[var(--color-quaz-cyan)] text-black font-extrabold text-sm shadow-[0_0_20px_rgba(34,211,238,0.3)] hover:shadow-[0_0_30px_rgba(34,211,238,0.5)] transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:grayscale"
              >
                {generating ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin text-black" />
                    <span>{isAr ? "جاري توليد الإعلان عبر الذكاء الاصطناعي..." : "Generating AI Ad Copy..."}</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    <span>{isAr ? `توليد الإعلان الآن (${activePreset?.title || "حملة جديدة"})` : `Generate Ad Now (${activePreset?.title || "New Campaign"})`}</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Right Column: Output Preview & Actions (7 cols) */}
          <div className="lg:col-span-7 p-6 flex flex-col justify-between space-y-4 bg-black/40">
            {/* Output Header */}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-white uppercase tracking-wider">
                  {isAr ? "الإعلان المُولّد (Ad Copy Output)" : "Generated Ad Copy Output"}
                </span>
                {generationSource && (
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
                    {generationSource}
                  </span>
                )}
              </div>

              {adCopy && (
                <div className="flex items-center gap-2">
                  <span className="text-[11px] text-gray-500">
                    {isAr ? `${adCopy.length} حرف | ${adCopy.split(/\s+/).filter(Boolean).length} كلمة` : `${adCopy.length} chars | ${adCopy.split(/\s+/).filter(Boolean).length} words`}
                  </span>
                  <button
                    type="button"
                    onClick={handleCopy}
                    className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-gray-300 text-xs flex items-center gap-1 cursor-pointer transition-colors"
                  >
                    {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copied ? (isAr ? "تم النسخ!" : "Copied!") : (isAr ? "نسخ" : "Copy")}</span>
                  </button>
                </div>
              )}
            </div>

            {/* Ad Content Box */}
            <div className="flex-1 min-h-[300px] p-4 rounded-2xl bg-black/60 border border-white/10 flex flex-col relative overflow-hidden">
              {generating ? (
                <div className="flex-1 flex flex-col items-center justify-center gap-3 text-gray-400">
                  <div className="relative">
                    <Loader2 className="w-8 h-8 animate-spin text-cyan-400" />
                    <Sparkles className="w-4 h-4 text-purple-400 absolute -top-1 -right-1 animate-ping" />
                  </div>
                  <p className="text-xs font-medium">{isAr ? "جاري صياغة الإعلان بدقة تسويقية عالية..." : "Crafting high-converting ad copy with marketing psychology..."}</p>
                </div>
              ) : adCopy ? (
                <textarea
                  value={adCopy}
                  onChange={(e) => setAdCopy(e.target.value)}
                  className="flex-1 w-full bg-transparent text-gray-100 text-sm leading-relaxed focus:outline-none resize-none font-sans whitespace-pre-wrap selection:bg-cyan-500/30"
                  placeholder={isAr ? "نص الإعلان سيظهر هنا..." : "Generated ad copy will appear here..."}
                />
              ) : (
                <div className="flex-1 flex flex-col items-center justify-center text-center p-6 space-y-3">
                  <div className="p-4 rounded-full bg-white/5 border border-white/10 text-gray-500">
                    <Sparkles className="w-8 h-8 text-cyan-500/50" />
                  </div>
                  <div>
                    <h4 className="text-sm font-bold text-gray-300">{isAr ? "جاهز لصياغة الإعلان" : "Ready to Draft Your Ad"}</h4>
                    <p className="text-xs text-gray-500 max-w-sm mt-1">
                      {isAr ? "اختر المنتج من اليسار ثم اضغط على زر توليد الإعلان لصياغة كابشن إعلاني احترافي فائق الإقناع وموجّه للمبيعات." : "Select a product from the left and click Generate Ad to craft professional, high-converting promotional copy."}
                    </p>
                  </div>
                </div>
              )}

              {error && (
                <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs mt-3">
                  {error}
                </div>
              )}
            </div>

            {/* Quick Refinement Pills */}
            {adCopy && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-gray-400">{isAr ? "تحسينات سريعة بنقرة واحدة:" : "1-Click Quick AI Refinements:"}</span>
                  <span className="text-[10px] text-cyan-400/80 font-mono">1-Click AI Refine</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => handleGenerate(isAr ? "اجعل النص أقصر وأكثر تركيزاً في 3 سطور فقط مع الحفاظ على الهوك والسعر" : "Make the text shorter and punchy in 3 lines max while preserving the hook and pricing")}
                    disabled={generating}
                    className="text-xs px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 text-gray-300 border border-white/10 transition-colors cursor-pointer"
                  >
                    {isAr ? "⚡ اجعله أقصر ومختصر" : "⚡ Make it punchy & shorter"}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleGenerate(isAr ? "أضف هوك قوي جداً عن الشحن المجاني والمعاينة قبل الاستلام والدفع عند الاستلام" : "Add a strong hook about free shipping, package inspection before payment, and cash on delivery")}
                    disabled={generating}
                    className="text-xs px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 text-gray-300 border border-white/10 transition-colors cursor-pointer"
                  >
                    {isAr ? "🚚 أضف ميزة الشحن والمعاينة" : "🚚 Highlight free shipping & inspection"}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleGenerate(isAr ? "ارفع نبرة الحماس والإثارة واستخدم أسلوب العرض الخاطف والحصري" : "Boost hype, excitement, and FOMO with exclusive limited-time urgency")}
                    disabled={generating}
                    className="text-xs px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 text-gray-300 border border-white/10 transition-colors cursor-pointer"
                  >
                    {isAr ? "🔥 زوّد نبرة الحماس والعرض" : "🔥 Boost urgency & hype"}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleGenerate(isAr ? "أضف مجموعة هاشتاجات قوية ومستهدفة ورائجة في نهاية الإعلان ومناسبة للمنتج" : "Add viral, trending e-commerce hashtags at the bottom suitable for the product niche")}
                    disabled={generating}
                    className="text-xs px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 text-gray-300 border border-white/10 hover:border-cyan-500/30 transition-colors cursor-pointer flex items-center gap-1.5"
                  >
                    <Hash className="w-3.5 h-3.5 text-cyan-400" />
                    <span>{isAr ? "زوّد الهاشتاجات" : "Add viral hashtags"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowCustomRefinement((prev) => !prev)}
                    disabled={generating}
                    className={`text-xs px-3 py-1.5 rounded-xl border transition-all cursor-pointer flex items-center gap-1.5 ${
                      showCustomRefinement
                        ? "bg-cyan-500/20 border-cyan-500/50 text-cyan-300 shadow-[0_0_12px_rgba(34,211,238,0.25)] font-bold"
                        : "bg-white/5 hover:bg-white/10 text-gray-300 border-white/10 hover:border-cyan-500/30"
                    }`}
                  >
                    <Plus className={`w-3.5 h-3.5 ${showCustomRefinement ? "text-cyan-300 rotate-45 transition-transform" : "text-cyan-400"}`} />
                    <span>{isAr ? "تخصيص (+)" : "Custom Refine (+)"}</span>
                  </button>
                </div>

                {/* Inline Custom Refinement Input Bar */}
                <AnimatePresence>
                  {showCustomRefinement && (
                    <motion.div
                      initial={{ opacity: 0, y: -6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      className="pt-1"
                    >
                      <div className="flex items-center gap-2 p-1.5 rounded-xl bg-cyan-950/25 border border-cyan-500/30 shadow-[0_0_15px_rgba(34,211,238,0.1)]">
                        <input
                          type="text"
                          value={customRefinementText}
                          onChange={(e) => setCustomRefinementText(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" && customRefinementText.trim() && !generating) {
                              e.preventDefault();
                              handleGenerate(customRefinementText.trim());
                            }
                          }}
                          placeholder={isAr ? "اكتب طلبك الخاص للذكاء الاصطناعي (مثال: خصم 20% عند شراء قطعتين، ركّز على خامة المنتج)..." : "Type your custom prompt refinement (e.g. 20% off on 2 pieces, focus on material quality)..."}
                          className="flex-1 bg-transparent px-3 py-1.5 text-xs text-white placeholder-gray-500 focus:outline-none"
                          autoFocus
                        />
                        <button
                          type="button"
                          disabled={!customRefinementText.trim() || generating}
                          onClick={() => {
                            if (customRefinementText.trim()) {
                              handleGenerate(customRefinementText.trim());
                            }
                          }}
                          className="px-3.5 py-1.5 rounded-lg bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 disabled:opacity-40 disabled:grayscale text-black font-bold text-xs flex items-center gap-1.5 cursor-pointer shadow-md transition-all shrink-0"
                        >
                          {generating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5 fill-black" />}
                          <span>{isAr ? "تطبيق" : "Apply"}</span>
                        </button>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            )}

            {/* Bottom Actions */}
            <div className="pt-2 flex items-center justify-between gap-3 border-t border-white/10">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-gray-300 text-xs font-medium cursor-pointer transition-colors"
              >
                {isAr ? "إلغاء" : "Cancel"}
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopy}
                  disabled={!adCopy}
                  className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50 transition-colors"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copied ? (isAr ? "تم النسخ!" : "Copied!") : (isAr ? "نسخ الكابشن" : "Copy Caption")}</span>
                </button>

                <button
                  type="button"
                  onClick={handleApplyToCompose}
                  disabled={!adCopy}
                  className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-black font-extrabold text-xs flex items-center gap-2 cursor-pointer shadow-[0_0_20px_rgba(34,211,238,0.4)] disabled:opacity-50 disabled:grayscale transition-all"
                >
                  <Send className="w-3.5 h-3.5 fill-black" />
                  <span>{isAr ? "🚀 استخدام في البوست وإرفاق الصور" : "🚀 Use in Post & Attach Media"}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
