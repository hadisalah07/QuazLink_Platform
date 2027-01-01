"use client";

import * as React from "react";
import { Film, Loader2, X, Download, CheckCircle2, Sparkles, Music, Play, Square } from "lucide-react";
import { useLanguage } from "@/context/LanguageContext";
import { BrandLogoPicker } from "@/components/compose/BrandLogoPicker";
import {
  generateVideoAd,
  getCatalogProducts,
  type Catalog,
  type Product,
  type VideoAdOptions,
  type GenerateVideoAdResponse,
} from "@/lib/api";

interface ReelVideoModalProps {
  isOpen: boolean;
  onClose: () => void;
  catalogs: Catalog[];
  onAttachVideo: (videoUrl: string, replaceMedia: boolean) => void;
}

const DEFAULT_OPTS: VideoAdOptions = {
  enabled: true,
  showBadge: true,
  showBrandHeader: true,
  showPrice: true,
  showDiscount: true,
  showFeatures: true,
  showCtaButton: true,
  showWebsite: true,
  showMusic: true,
  musicMood: "auto",
  brandName: "",
  ctaText: "",
  accentColor: "auto",
};

export function ReelVideoModal({ isOpen, onClose, catalogs, onAttachVideo }: ReelVideoModalProps) {
  const { isAr } = useLanguage();
  const [selectedCatalogId, setSelectedCatalogId] = React.useState("");
  const [products, setProducts] = React.useState<Product[]>([]);
  const [loadingProducts, setLoadingProducts] = React.useState(false);

  const [title, setTitle] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [price, setPrice] = React.useState("");
  const [compareAtPrice, setCompareAtPrice] = React.useState("");
  const [imageUrl, setImageUrl] = React.useState("");
  const [includeLogo, setIncludeLogo] = React.useState(false);
  const [brandLogoDataUri, setBrandLogoDataUri] = React.useState("");
  const [opts, setOpts] = React.useState<VideoAdOptions>(DEFAULT_OPTS);
  const [musicTracks, setMusicTracks] = React.useState<Array<{ id: string; title: string; mood: string; url: string }>>([]);
  const [selectedTrackId, setSelectedTrackId] = React.useState("");
  const [previewPlaying, setPreviewPlaying] = React.useState(false);
  const audioRef = React.useRef<HTMLAudioElement | null>(null);

  React.useEffect(() => {
    if (!isOpen) {
      if (audioRef.current) {
        audioRef.current.pause();
        setPreviewPlaying(false);
      }
      return;
    }
    fetch("/downloads/music/catalog.json")
      .then((r) => r.json())
      .then((data) => {
        if (Array.isArray(data)) setMusicTracks(data);
      })
      .catch(() => {});
  }, [isOpen]);

  function togglePreviewTrack() {
    const track = musicTracks.find((t) => t.id === selectedTrackId) || musicTracks[0];
    if (!track) return;
    if (!audioRef.current) {
      audioRef.current = new Audio();
      audioRef.current.onended = () => setPreviewPlaying(false);
    }
    if (previewPlaying) {
      audioRef.current.pause();
      setPreviewPlaying(false);
    } else {
      audioRef.current.src = track.url;
      audioRef.current.volume = 0.65;
      audioRef.current.play().then(() => setPreviewPlaying(true)).catch(() => {});
    }
  }

  const [generating, setGenerating] = React.useState(false);
  const [result, setResult] = React.useState<GenerateVideoAdResponse | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  if (!isOpen) return null;

  async function handleCatalogChange(id: string) {
    setSelectedCatalogId(id);
    setProducts([]);
    if (!id) return;
    setLoadingProducts(true);
    try {
      setProducts(await getCatalogProducts(id));
    } catch (e: any) {
      setError(e.message || "Failed to load catalog products");
    } finally {
      setLoadingProducts(false);
    }
  }

  function applyProduct(p: Product) {
    setTitle(p.title || "");
    setDescription(p.description || "");
    setPrice(p.price !== undefined && p.price !== null ? String(p.price) : "");
    const oldP = (p as any).compareAtPrice;
    setCompareAtPrice(oldP !== undefined && oldP !== null ? String(oldP) : "");
    setImageUrl((p.images && p.images[0]) || p.imageUrl || "");
  }

  async function handleGenerate() {
    if (!title.trim()) {
      setError(isAr ? "اكتب اسم المنتج أو اختاره من الكتالوج أولاً" : "Enter or select a product title first.");
      return;
    }
    setGenerating(true);
    setError(null);
    setResult(null);
    try {
      const res = await generateVideoAd({
        product: {
          title: title.trim(),
          description: description.trim() || undefined,
          price: price ? Number(price) : null,
          compareAtPrice: compareAtPrice ? Number(compareAtPrice) : null,
          currency: "EGP",
          imageUrl: imageUrl.trim() || undefined,
        },
        videoOptions: {
          ...opts,
          brandLogoUrl: includeLogo && brandLogoDataUri ? brandLogoDataUri : undefined,
          musicTrackId: selectedTrackId || undefined,
          musicTrackUrl: selectedTrackId
            ? musicTracks.find((t) => t.id === selectedTrackId)?.url
            : undefined,
        },
      });
      setResult(res);
      if (!res.rendered && res.error) {
        setError(res.error);
      }
    } catch (e: any) {
      setError(e.message || "Failed to generate AI Reel video.");
    } finally {
      setGenerating(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
      <div className="w-full max-w-4xl max-h-[92vh] overflow-y-auto bg-[var(--color-quaz-bg)] border border-amber-500/30 rounded-2xl shadow-2xl p-6 space-y-5">
        <div className="flex items-center justify-between pb-3 border-b border-white/10">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-400/40 flex items-center justify-center">
              <Film className="w-5 h-5 text-amber-300" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white">
                {isAr ? "توليد ومعاينة فيديو Reel (10 ثواني بالرانر)" : "Generate & Preview 10s AI Reel (via Runner)"}
              </h3>
              <p className="text-[11px] text-gray-400">
                {isAr
                  ? "يرسل الطلب مباشرة للرانر (v26.10.30+) على جهازك لإنتاج MP4 مع موسيقى هادية متنوعة بدون ضغط على السيرفر"
                  : "Dispatches directly to your Desktop Runner with varied calm ambient music"}
              </p>
            </div>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-white cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Controls */}
          <div className="lg:col-span-7 space-y-3.5">
            {catalogs.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <select
                  value={selectedCatalogId}
                  onChange={(e) => handleCatalogChange(e.target.value)}
                  className="bg-black/40 border border-white/10 rounded-xl px-3 py-2 text-xs text-white"
                >
                  <option value="">{isAr ? "اختر من الكتالوج (اختياري)" : "Pick from Catalog (optional)"}</option>
                  {catalogs.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <select
                  disabled={!products.length || loadingProducts}
                  onChange={(e) => {
                    const p = products.find((x) => String(x.id) === e.target.value);
                    if (p) applyProduct(p);
                  }}
                  defaultValue=""
                  className="bg-black/40 border border-white/10 rounded-xl px-3 py-2 text-xs text-white disabled:opacity-40"
                >
                  <option value="">
                    {loadingProducts
                      ? isAr ? "جاري تحميل المنتجات..." : "Loading..."
                      : isAr ? "اختر منتج" : "Select product"}
                  </option>
                  {products.map((p) => (
                    <option key={p.id} value={String(p.id)}>
                      {p.title}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={isAr ? "اسم المنتج *" : "Product Title *"}
              className="w-full bg-white/5 border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white"
            />
            <input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={isAr ? "وصف مختصر (اختياري)" : "Short description (optional)"}
              className="w-full bg-white/5 border border-white/10 rounded-xl px-3.5 py-2 text-xs text-white"
            />
            <div className="grid grid-cols-2 gap-2.5">
              <input
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                placeholder={isAr ? "السعر الحالي (مثال: 1150)" : "Price (e.g. 1150)"}
                className="bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-xs text-white"
              />
              <input
                value={compareAtPrice}
                onChange={(e) => setCompareAtPrice(e.target.value)}
                placeholder={isAr ? "السعر قبل الخصم (اختياري)" : "Old price (optional)"}
                className="bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-xs text-white"
              />
            </div>
            <div className="flex items-center gap-2.5">
              {imageUrl.trim() ? (
                <img
                  src={imageUrl.trim()}
                  alt={title || "Product preview"}
                  className="w-12 h-12 rounded-xl object-cover border border-amber-400/40 bg-black shrink-0"
                />
              ) : (
                <div className="w-12 h-12 rounded-xl border border-dashed border-white/15 bg-white/[0.03] flex items-center justify-center text-[10px] text-gray-500 shrink-0">
                  IMG
                </div>
              )}
              <input
                value={imageUrl}
                onChange={(e) => setImageUrl(e.target.value)}
                placeholder={isAr ? "رابط صورة المنتج (https://...)" : "Product image URL (https://...)"}
                className="flex-1 bg-white/5 border border-white/10 rounded-xl px-3.5 py-2.5 text-xs text-white font-mono"
              />
            </div>

            {/* Persistent Brand Logo Library Picker */}
            <BrandLogoPicker
              enabled={includeLogo}
              selectedLogoUrl={brandLogoDataUri}
              onToggleEnabled={setIncludeLogo}
              onSelectLogo={setBrandLogoDataUri}
            />

            {/* Element Toggles */}
            <div className="flex flex-wrap gap-1.5 pt-1">
              {([
                { key: "showPrice", ar: "💰 السعر", en: "💰 Price" },
                { key: "showDiscount", ar: "🏷️ الخصم", en: "🏷️ Discount" },
                { key: "showFeatures", ar: "✨ المميزات", en: "✨ Features" },
                { key: "showBadge", ar: "🔥 الشارة", en: "🔥 Badge" },
                { key: "showBrandHeader", ar: "🏬 المتجر", en: "🏬 Brand" },
                { key: "showCtaButton", ar: "📩 زر الطلب", en: "📩 CTA" },
                { key: "showWebsite", ar: "🌐 الموقع", en: "🌐 Website" },
                { key: "showMusic", ar: "🎵 موسيقى هادية", en: "🎵 Calm Music" },
              ] as const).map((item) => {
                const on = opts[item.key] !== false;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setOpts((p) => ({ ...p, [item.key]: !on }))}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer transition-all ${
                      on
                        ? "bg-amber-500/20 border-amber-400/60 text-amber-100"
                        : "bg-white/[0.03] border-white/10 text-gray-400"
                    }`}
                  >
                    {isAr ? item.ar : item.en}
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <select
                value={opts.musicMood || "auto"}
                onChange={(e) => setOpts((p) => ({ ...p, musicMood: e.target.value as any }))}
                className="bg-black/40 border border-white/10 rounded-xl px-3 py-2 text-xs text-white"
              >
                <option value="auto">{isAr ? "🎵 مود الموسيقى: تلقائي بالـ AI" : "🎵 Music: AI Auto"}</option>
                <option value="warm">{isAr ? "☕ دافئ (منزلي/مطبخ)" : "☕ Warm"}</option>
                <option value="luxury">{isAr ? "👑 فاخر (عطور/أزياء)" : "👑 Luxury"}</option>
                <option value="lofi">{isAr ? "🎧 لو فاي هادئ (قهوة/هدايا)" : "🎧 Chill Lo-Fi"}</option>
                <option value="piano">{isAr ? "🎹 بيانو ناعم وراقي" : "🎹 Soft Piano"}</option>
                <option value="oriental">{isAr ? "✨ شرقي هادئ (عود/تراث)" : "✨ Soft Oriental"}</option>
                <option value="tech">{isAr ? "⚡ عصري (إلكترونيات)" : "⚡ Tech"}</option>
                <option value="upbeat">{isAr ? "🔥 حماسي (عروض/ألعاب)" : "🔥 Upbeat"}</option>
              </select>
              <select
                value={opts.accentColor || "auto"}
                onChange={(e) => setOpts((p) => ({ ...p, accentColor: e.target.value }))}
                className="bg-black/40 border border-white/10 rounded-xl px-3 py-2 text-xs text-white"
              >
                <option value="auto">{isAr ? "لون تلقائي بالـ AI" : "AI Auto Color"}</option>
                <option value="#f59e0b">{isAr ? "ذهبي (#f59e0b)" : "Warm Gold"}</option>
                <option value="#10b981">{isAr ? "زمردي (#10b981)" : "Emerald"}</option>
                <option value="#06b6d4">{isAr ? "سماوي (#06b6d4)" : "Cyan"}</option>
                <option value="#ef4444">{isAr ? "أحمر عروض (#ef4444)" : "Sale Red"}</option>
                <option value="#a855f7">{isAr ? "بنفسجي (#a855f7)" : "Luxury Purple"}</option>
              </select>
            </div>

            {/* 20-Track Real Studio Music Library Picker + Live Preview */}
            {opts.showMusic !== false && musicTracks.length > 0 && (
              <div className="flex items-center gap-2 p-2 rounded-xl bg-white/[0.03] border border-white/10">
                <select
                  value={selectedTrackId}
                  onChange={(e) => {
                    setSelectedTrackId(e.target.value);
                    if (audioRef.current && previewPlaying) {
                      audioRef.current.pause();
                      setPreviewPlaying(false);
                    }
                  }}
                  className="flex-1 bg-black/40 border border-white/10 rounded-lg px-2.5 py-1.5 text-[11px] text-white"
                >
                  <option value="">
                    {isAr
                      ? `🎲 اختيار تلقائي عشوائي من ${musicTracks.length} تراك استوديو`
                      : `🎲 Auto-pick from ${musicTracks.length} real studio tracks`}
                  </option>
                  {musicTracks.map((t) => (
                    <option key={t.id} value={t.id}>
                      [{t.mood.toUpperCase()}] {t.title}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={togglePreviewTrack}
                  className="px-2.5 py-1.5 rounded-lg bg-amber-500/15 border border-amber-400/40 text-amber-200 text-[11px] font-bold flex items-center gap-1 cursor-pointer hover:bg-amber-500/25 shrink-0"
                  title={isAr ? "استمع للتراك" : "Preview track"}
                >
                  {previewPlaying ? <Square className="w-3 h-3 fill-current" /> : <Play className="w-3 h-3 fill-current" />}
                  <span>{previewPlaying ? (isAr ? "إيقاف" : "Stop") : (isAr ? "استماع" : "Preview")}</span>
                </button>
              </div>
            )}

            <button
              type="button"
              disabled={generating}
              onClick={handleGenerate}
              className="w-full py-3 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 text-black font-bold text-sm flex items-center justify-center gap-2 hover:opacity-95 disabled:opacity-50 cursor-pointer"
            >
              {generating ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>{isAr ? "جاري التوليد على الرانر (~30 ثانية)..." : "Rendering on Runner (~30s)..."}</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  <span>{isAr ? "توليد ومعاينة الفيديو الآن" : "Generate & Preview Reel Now"}</span>
                </>
              )}
            </button>

            {error && (
              <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/25 text-xs text-red-300">
                {error}
              </div>
            )}
          </div>

          {/* Vertical MP4 Preview */}
          <div className="lg:col-span-5 flex flex-col items-center justify-center rounded-2xl border border-white/10 bg-black/40 p-4 min-h-[380px] space-y-3">
            {result?.rendered && result.videoUrl ? (
              <>
                <div className="w-full flex items-center justify-between text-[11px] text-emerald-300">
                  <span className="flex items-center gap-1 font-semibold">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {result.renderedOn === "runner"
                      ? isAr ? "تم الرندر على جهازك (Runner)" : "Rendered on your Runner"
                      : isAr ? "تم الرندر" : "Rendered"}
                  </span>
                  {result.sizeBytes ? (
                    <span className="font-mono text-gray-400">
                      {(result.sizeBytes / (1024 * 1024)).toFixed(2)} MB
                    </span>
                  ) : null}
                </div>
                <video
                  key={result.videoUrl}
                  src={result.videoUrl}
                  controls
                  autoPlay
                  loop
                  playsInline
                  className="w-full max-w-[240px] aspect-[9/16] rounded-xl border border-white/15 bg-black object-cover"
                />
                <div className="w-full flex flex-col gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onAttachVideo(result.videoUrl!, true);
                      onClose();
                    }}
                    className="w-full py-2.5 rounded-xl bg-emerald-500 text-black font-bold text-xs cursor-pointer hover:bg-emerald-400"
                  >
                    {isAr ? "🎬 إرفاق الفيديو فقط (Reel Only)" : "🎬 Attach Video Only (Reel)"}
                  </button>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        onAttachVideo(result.videoUrl!, false);
                        onClose();
                      }}
                      className="py-2 rounded-xl bg-white/10 text-white font-semibold text-xs cursor-pointer hover:bg-white/15"
                    >
                      {isAr ? "إضافة مع الصور" : "Add to Media"}
                    </button>
                    <a
                      href={result.videoUrl}
                      download={result.filename || "quazlink-reel.mp4"}
                      className="py-2 rounded-xl bg-white/5 border border-white/15 text-gray-200 font-semibold text-xs flex items-center justify-center gap-1 hover:bg-white/10"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>{isAr ? "تحميل" : "Download"}</span>
                    </a>
                  </div>
                </div>
              </>
            ) : generating ? (
              <div className="text-center space-y-2 text-amber-200">
                <Loader2 className="w-10 h-10 animate-spin mx-auto" />
                <p className="text-xs font-semibold">
                  {isAr ? "الرانر بيصيّر الفيديو الـ 1080×1920 الآن..." : "Desktop Runner is rendering 1080×1920 MP4..."}
                </p>
              </div>
            ) : (
              <div className="text-center space-y-2 text-gray-500">
                <Film className="w-12 h-12 mx-auto opacity-30" />
                <p className="text-xs">
                  {isAr ? "هنا ستظهر معاينة الفيديو العمودي (9:16)" : "Your 9:16 vertical Reel preview will appear here"}
                </p>
                {result?.script && !result.rendered && (
                  <p className="text-[11px] text-amber-300/80 flex items-center justify-center gap-1">
                    <Music className="w-3.5 h-3.5" />
                    {isAr
                      ? "اتأكد إن الرانر v26.10.28 أونلاين عشان يعمل الرندر"
                      : "Keep Runner v26.10.28 online to render the MP4"}
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
