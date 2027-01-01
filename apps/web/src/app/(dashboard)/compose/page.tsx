"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { motion } from "framer-motion";
import { Send, Loader2, Info, Sparkles, Database, X, Plus, Globe, Film } from "lucide-react";
import { GlassCard } from "@/components/effects/GlassCard";
import { PostPreview } from "@/components/compose/PostPreview";
import { AiAdModal } from "@/components/compose/AiAdModal";
import { ReelVideoModal } from "@/components/compose/ReelVideoModal";
import { fadeIn } from "@/lib/motion";
import { useLanguage } from "@/context/LanguageContext";
import { getAccounts, createPost, getCatalogs, getCatalogProducts, generateCopy, addDestination, type Account, type Catalog, type Product } from "@/lib/api";

export default function ComposePage() {
  const { isAr } = useLanguage();
  const router = useRouter();
  const [accounts, setAccounts] = React.useState<Account[]>([]);
  const [accountId, setAccountId] = React.useState("");
  const [targetUrl, setTargetUrl] = React.useState("");
  const [content, setContent] = React.useState("");
  const [mediaUrls, setMediaUrls] = React.useState<string[]>([]);
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  // New Destination State
  const [showAddDestModal, setShowAddDestModal] = React.useState(false);
  const [newDestName, setNewDestName] = React.useState("");
  const [newDestUrl, setNewDestUrl] = React.useState("");
  const [addingDest, setAddingDest] = React.useState(false);

  // Catalog Picker State
  const [showPicker, setShowPicker] = React.useState(false);
  const [showReelModal, setShowReelModal] = React.useState(false);
  const [catalogs, setCatalogs] = React.useState<Catalog[]>([]);
  const [selectedCatalog, setSelectedCatalog] = React.useState<Catalog | null>(null);
  const [products, setProducts] = React.useState<Product[]>([]);
  const [loadingCatalog, setLoadingCatalog] = React.useState(false);
  const [generating, setGenerating] = React.useState(false);

  async function handleAddDestination(name: string, url: string) {
    if (!accountId || !name.trim() || !url.trim()) return;
    setAddingDest(true);
    try {
      const updated = await addDestination(accountId, { name: name.trim(), url: url.trim() });
      setAccounts(prev => prev.map(a => a.id === accountId ? { ...a, destinations: updated.destinations } : a));
      setTargetUrl(url.trim());
      setShowAddDestModal(false);
    } catch (e: any) {
      alert("Failed to add destination: " + e.message);
    } finally {
      setAddingDest(false);
    }
  }

  // Only accounts with a saved session can publish.
  React.useEffect(() => {
    getAccounts()
      .then((all) => {
        const active = all.filter((a) => a.status === "active");
        setAccounts(active);
        if (active.length > 0) {
          setAccountId(active[0].id);
          const dests = active[0].destinations;
          if (dests && dests.length > 0) setTargetUrl(dests[0].url);
        }
      })
      .catch((e) => setError(e.message));
      
    getCatalogs().then(setCatalogs).catch(console.error);

    // Pick up draft if forwarded from Catalogs page
    try {
      const draft = sessionStorage.getItem("quazlink_compose_draft");
      if (draft) {
        const parsed = JSON.parse(draft);
        if (parsed.content) setContent(parsed.content);
        if (parsed.mediaUrls && Array.isArray(parsed.mediaUrls)) setMediaUrls(parsed.mediaUrls);
        sessionStorage.removeItem("quazlink_compose_draft");
      }
    } catch {}
  }, []);

  const selectedAcc = accounts.find(a => a.id === accountId);

  const availableDestinations = React.useMemo(() => {
    if (!selectedAcc) return [];
    const dests = selectedAcc.destinations || [];
    if (selectedAcc.platform === "instagram") {
      const igOnly = dests.filter(d => !d.url.includes("facebook.com"));
      if (igOnly.length === 0) {
        return [{ name: "Instagram Feed", url: "https://www.instagram.com/" }];
      }
      return igOnly;
    }
    if (selectedAcc.platform === "whatsapp") {
      const waOnly = dests.filter(d => d.url && d.url.includes("whatsapp.com"));
      if (waOnly.length > 0) return waOnly;
      return [
        { name: isAr ? "حالة الواتساب (Story)" : "WhatsApp Status (Story)", url: "https://web.whatsapp.com/status" },
        { name: isAr ? "محادثة مباشرة مع العميل" : "Direct Customer Chat", url: "https://web.whatsapp.com/send" },
      ];
    }
    return dests.length > 0 ? dests : [{ name: "Personal Profile (Timeline)", url: "https://www.facebook.com/" }];
  }, [selectedAcc]);

  // Update targetUrl when account or available destinations change
  React.useEffect(() => {
    if (availableDestinations.length > 0) {
      if (!availableDestinations.some(d => d.url === targetUrl)) {
        setTargetUrl(availableDestinations[0].url);
      }
    } else {
      setTargetUrl("");
    }
  }, [availableDestinations, targetUrl]);

  async function handleCatalogSelect(c: Catalog) {
    setSelectedCatalog(c);
    setLoadingCatalog(true);
    setProducts([]);
    try {
      setProducts(await getCatalogProducts(c.id));
    } catch (e: any) {
      alert("Failed to fetch products: " + e.message);
    } finally {
      setLoadingCatalog(false);
    }
  }

  async function handleProductSelect(p: Product) {
    setShowPicker(false);
    setGenerating(true);
    setError(null);
    try {
      const res = await generateCopy({ product: p });
      setContent(res.copy);
      if (p.images && p.images.length > 0) {
        setMediaUrls([...p.images]);
      } else if (p.imageUrl) {
        setMediaUrls([p.imageUrl]);
      } else {
        setMediaUrls([]);
      }
    } catch (e: any) {
      setError("AI Generation Error: " + e.message);
    } finally {
      setGenerating(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await createPost({ content, socialAccountId: accountId, mediaUrls, targetUrl });
      router.push("/runs");
    } catch (err: any) {
      setError(err.message);
      setSubmitting(false);
    }
  }

  const canSubmit = accountId && content.trim() && !submitting;
  const selectedDest = availableDestinations.find(d => d.url === targetUrl) || availableDestinations[0];

  return (
    <motion.div initial="initial" animate="animate" variants={fadeIn} className="max-w-7xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-white">{isAr ? "إنشاء منشور جديد" : "Compose Post"}</h1>
          <p className="text-sm text-gray-400 mt-1">
            {isAr ? "اكتب المنشور وسيقوم الرانر بتجهيزه قبل النشر للمراجعة والاعتماد." : "Draft your post and your runner will stage it for manual review before publishing."}
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setShowReelModal(true)}
            className="px-4 py-2.5 bg-amber-500/15 border border-amber-400/50 text-amber-200 font-bold rounded-xl hover:bg-amber-500/25 transition-all flex items-center gap-2 cursor-pointer"
          >
            <Film className="w-4 h-4" />
            <span>{isAr ? "توليد فيديو Reel" : "AI Reel Video"}</span>
          </button>
          <button
            onClick={() => setShowPicker(true)}
            disabled={catalogs.length === 0}
            className="px-5 py-2.5 bg-gradient-to-r from-[var(--color-quaz-purple)] to-[var(--color-quaz-cyan)] text-black font-bold rounded-xl hover:shadow-[0_0_20px_rgba(34,211,238,0.3)] transition-all flex items-center gap-2 disabled:opacity-50 disabled:grayscale cursor-pointer"
          >
            <Sparkles className="w-4 h-4" />
            <span>AI Ad from Catalog</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Column: Form */}
        <div className="lg:col-span-7">
          <GlassCard className="flex flex-col p-6 md:p-8 space-y-6">
            {accounts.length === 0 ? (
              <div className="text-center py-8 space-y-4">
                <p className="text-gray-400">{isAr ? "لا توجد حسابات متصلة جاهزة للنشر." : "No connected social accounts ready for publishing."}</p>
                <Link
                  href="/accounts"
                  className="inline-block px-5 py-2.5 rounded-xl bg-cyan-500/20 border border-cyan-500/40 text-cyan-300 font-semibold hover:bg-cyan-500/30 transition-all"
                >
                  {isAr ? "قم بربط حسابك من صفحة الحسابات أولاً" : "Connect an account from the Accounts page first"}
                </Link>
              </div>
            ) : (
              <form className="flex flex-col space-y-5" onSubmit={handleSubmit}>
                <div className="space-y-2">
                  <label htmlFor="account" className="text-sm font-medium text-gray-300">
                    Social Account {selectedAcc?.platform ? `(${selectedAcc.platform.toUpperCase()})` : ""}
                  </label>
                  <select
                    id="account"
                    value={accountId}
                    onChange={(e) => setAccountId(e.target.value)}
                    className="w-full px-4 py-3 rounded-xl bg-white/5 border border-white/10 text-white focus:outline-none focus:ring-2 focus:ring-[var(--color-quaz-cyan)] transition-all"
                  >
                    {accounts.map((a) => (
                      <option key={a.id} value={a.id} className="bg-[var(--color-quaz-bg)]">
                        {a.platform === "whatsapp" ? "🟢 WhatsApp" : a.platform === "instagram" ? "📸 Instagram" : a.platform === "tiktok" ? "🎵 TikTok" : "👤 Facebook"} — {a.id.slice(0, 8)}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Post Destination Dropdown */}
                {selectedAcc && (
                  <div className="space-y-2 p-3.5 rounded-xl bg-white/[0.03] border border-white/10">
                    <div className="flex items-center justify-between">
                      <label htmlFor="destination" className="text-sm font-medium text-gray-200 flex items-center gap-2">
                        <Globe className="w-4 h-4 text-cyan-400" />
                        <span>
                          Post Destination {selectedAcc.platform === "instagram" ? "(Instagram Feed)" : selectedAcc.platform === "whatsapp" ? "(Status vs Direct Chat)" : "(Profile vs Page)"}
                        </span>
                      </label>
                      {selectedAcc.platform === "facebook" && (
                        <button
                          type="button"
                          onClick={() => setShowAddDestModal(true)}
                          className="text-xs text-cyan-400 hover:text-cyan-300 flex items-center gap-1 font-semibold transition-colors cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Add Page / Group</span>
                        </button>
                      )}
                    </div>

                    <select
                      id="destination"
                      value={targetUrl}
                      onChange={(e) => setTargetUrl(e.target.value)}
                      className="w-full px-4 py-3 rounded-xl bg-black/40 border border-white/10 text-white focus:outline-none focus:ring-2 focus:ring-[var(--color-quaz-cyan)] transition-all font-sans"
                    >
                      {availableDestinations.map((d, i) => {
                        const isInstagram = selectedAcc.platform === "instagram";
                        const isWhatsApp = selectedAcc.platform === "whatsapp";
                        const isPage = d.url.includes("facebook.com") && !d.url.endsWith("facebook.com/") && !d.url.endsWith("facebook.com");
                        const prefix = isWhatsApp
                          ? (d.url.includes("status") ? "🟢 [STATUS]" : "💬 [CHAT]")
                          : isInstagram
                          ? "📸 [FEED]"
                          : isPage
                          ? "📄 [PAGE]"
                          : "👤 [PROFILE]";
                        return (
                          <option key={i} value={d.url} className="bg-[var(--color-quaz-bg)] py-1">
                            {`${prefix} ${d.name}`}
                          </option>
                        );
                      })}
                    </select>

                    {/* Recipient Phone Input for WhatsApp Direct Chat */}
                    {selectedAcc.platform === "whatsapp" && targetUrl.includes("send") && (
                      <div className="mt-2.5 p-3 rounded-xl bg-emerald-950/20 border border-emerald-500/30 space-y-1.5">
                        <label className="text-xs text-emerald-400 font-medium flex items-center gap-1.5">
                          <span>{isAr ? "📱 رقم هاتف العميل (مع كود الدولة):" : "📱 Customer Phone Number (with Country Code):"}</span>
                        </label>
                        <input
                          type="text"
                          placeholder={isAr ? "مثال: 201012345678" : "e.g. +201012345678"}
                          value={targetUrl.includes("phone=") ? targetUrl.split("phone=")[1] : ""}
                          onChange={(e) => {
                            const clean = e.target.value.replace(/[^0-9]/g, "");
                            setTargetUrl(`https://web.whatsapp.com/send?phone=${clean}`);
                          }}
                          className="w-full px-3.5 py-2 rounded-lg bg-black/50 border border-emerald-500/40 text-white placeholder:text-gray-500 text-xs focus:outline-none focus:border-emerald-400 font-mono tracking-wider"
                        />
                        <p className="text-[10px] text-gray-400">
                          {isAr ? "سيتم فتح المحادثة المباشرة مع هذا الرقم وإرسال الرسالة والصور إليه تلقائياً." : "Direct chat will open with this phone number to send messages and photos automatically."}
                        </p>
                      </div>
                    )}

                  </div>
                )}

                <div className="space-y-2 relative">
                  <label htmlFor="content" className="text-sm font-medium text-gray-300 flex items-center justify-between">
                    <span>Post Content</span>
                    {generating && (
                      <span className="flex items-center gap-1 text-[var(--color-quaz-cyan)] text-xs animate-pulse">
                        <Loader2 className="w-3 h-3 animate-spin" /> AI is writing...
                      </span>
                    )}
                  </label>
                  <textarea
                    id="content"
                    dir="auto"
                    rows={6}
                    value={content}
                    onChange={(e) => setContent(e.target.value)}
                    placeholder={isAr ? "اكتب البوست هنا أو اختار منتج من الكتالوج للتوليد التلقائي..." : "Write post content here or choose a product from catalog for AI copy..."}
                    disabled={generating}
                    className="w-full px-4 py-3 rounded-xl bg-white/5 border border-white/10 text-white placeholder:text-gray-500 focus:outline-none focus:ring-2 focus:ring-[var(--color-quaz-cyan)] transition-all resize-none disabled:opacity-50"
                  />
                  
                  {mediaUrls.length > 0 && (
                    <div className="mt-2 p-3 rounded-xl bg-black/40 border border-white/10 flex items-center gap-3">
                      <div className="flex gap-2 flex-wrap">
                        {mediaUrls.map((url, idx) =>
                          /\.mp4($|\?)/i.test(url) ? (
                            <video key={idx} src={url} controls className="w-20 h-28 rounded-lg object-cover border border-amber-400/40 bg-black" />
                          ) : (
                            <img key={idx} src={url} alt={`Media ${idx + 1}`} className="w-12 h-12 rounded-lg object-cover border border-white/10" />
                          )
                        )}
                      </div>
                      <div className="flex-1 text-xs text-gray-300">
                        <span className="font-semibold text-white">{mediaUrls.length} media file(s) attached</span>
                        <p className="text-gray-500">Will be downloaded locally before posting.</p>
                      </div>
                      <button type="button" onClick={() => setMediaUrls([])} className="p-1.5 rounded-lg text-gray-400 hover:text-red-400 hover:bg-white/5">
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>

                <div className="flex items-start gap-2 text-xs text-gray-400 bg-white/5 p-3 rounded-xl border border-white/5">
                  <Info className="w-4 h-4 mt-0.5 text-cyan-400 flex-shrink-0" />
                  <span>
                    {isAr ? "سيفتح الرانر المتصفح ويجهز البوست ويقف قبل النشر للمراجعة اليدوية." : "A browser will launch and stage the post. Review it and click Post manually, then close the window."}
                  </span>
                </div>

                {error && (
                  <div className="px-4 py-3 rounded-xl bg-red-500/10 border border-red-500/20 text-sm text-red-300">
                    {error}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={!canSubmit}
                  className="w-full flex items-center justify-center space-x-2 px-6 py-3.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 text-black font-bold shadow-[0_0_20px_rgba(34,211,238,0.2)] hover:shadow-[0_0_30px_rgba(34,211,238,0.4)] transition-all disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                >
                  {submitting ? <Loader2 className="w-4 h-4 animate-spin text-black" /> : <Send className="w-4 h-4 text-black" />}
                  <span>Prepare &amp; Publish</span>
                </button>
              </form>
            )}
          </GlassCard>
        </div>

        {/* Right Column: Live Mockup Preview */}
        <div className="lg:col-span-5 sticky top-6">
          <PostPreview
            content={content}
            mediaUrls={mediaUrls}
            accountName={selectedAcc?.platform === "instagram" ? "your_account" : selectedAcc?.platform || "Facebook Account"}
            targetName={selectedDest?.name}
            platform={selectedAcc?.platform}
          />
        </div>
      </div>

      {/* Smart AI Ad from Catalog Modal */}
      <AiAdModal
        isOpen={showPicker}
        onClose={() => setShowPicker(false)}
        onApply={(adText, urls) => {
          setContent(adText);
          if (urls && urls.length > 0) {
            setMediaUrls(urls);
          }
        }}
      />

      {/* AI 10s Reel Video Generator & Live Preview Modal (dispatches to Runner) */}
      <ReelVideoModal
        isOpen={showReelModal}
        onClose={() => setShowReelModal(false)}
        catalogs={catalogs}
        onAttachVideo={(videoUrl, replaceMedia) => {
          setMediaUrls((prev) => (replaceMedia ? [videoUrl] : [videoUrl, ...prev]));
        }}
      />

      {/* Add Custom Page / Destination Modal */}
      {showAddDestModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="w-full max-w-md bg-[var(--color-quaz-bg)] border border-white/10 rounded-2xl overflow-hidden shadow-2xl p-6 space-y-5">
            <div className="flex items-center justify-between pb-3 border-b border-white/10">
              <h3 className="text-lg font-bold text-white flex items-center gap-2">
                <Globe className="w-5 h-5 text-cyan-400" />
                Add Facebook Page
              </h3>
              <button onClick={() => setShowAddDestModal(false)} className="text-gray-400 hover:text-white transition-colors">
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-gray-400">
              Enter the Facebook Page name and URL you want to publish posts to through your local browser runner.
            </p>

            <div className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-gray-300">Page Name</label>
                <input
                  type="text"
                  value={newDestName}
                  onChange={(e) => setNewDestName(e.target.value)}
                  placeholder="e.g. My Business Page"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white/5 border border-white/10 text-white text-sm focus:outline-none focus:border-cyan-400"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-gray-300">Page URL or Username</label>
                <input
                  type="text"
                  value={newDestUrl}
                  onChange={(e) => setNewDestUrl(e.target.value)}
                  placeholder="https://www.facebook.com/yourpage"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white/5 border border-white/10 text-white text-sm focus:outline-none focus:border-cyan-400 font-mono text-xs"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowAddDestModal(false)}
                className="px-4 py-2 rounded-xl text-gray-400 hover:text-white hover:bg-white/5 text-xs font-medium"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => handleAddDestination(newDestName, newDestUrl)}
                disabled={addingDest || !newDestName.trim() || !newDestUrl.trim()}
                className="px-5 py-2 bg-gradient-to-r from-cyan-500 to-blue-600 text-black font-bold rounded-xl text-xs hover:shadow-[0_0_15px_rgba(34,211,238,0.3)] transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {addingDest ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
                <span>Add Destination</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </motion.div>
  );
}
