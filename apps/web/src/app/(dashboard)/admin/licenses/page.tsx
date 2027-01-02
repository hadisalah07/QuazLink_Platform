"use client";

import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Key,
  ShieldCheck,
  Copy,
  Check,
  RefreshCw,
  ArrowLeft,
  ArrowRight,
  AlertCircle,
  Lock,
  Sparkles,
} from "lucide-react";
import { useLanguage } from "@/context/LanguageContext";
import { generatePosLicense, getMe, type AuthUser } from "@/lib/api";
import { CreditVoucherGenerator } from "@/components/admin/CreditVoucherGenerator";

type LicenseTier = "lifetime" | "enterprise" | "saas_subscription";

function AdminLicensesContent() {
  const { isAr } = useLanguage();
  const searchParams = useSearchParams();

  const [user, setUser] = React.useState<AuthUser | null>(null);
  const [checkingAuth, setCheckingAuth] = React.useState(true);
  const [activeTab, setActiveTab] = React.useState<"pos" | "credits">(
    searchParams.get("tab") === "credits" ? "credits" : "pos"
  );

  const [hardwareId, setHardwareId] = React.useState(searchParams.get("hwid") || "");
  const [businessName, setBusinessName] = React.useState(searchParams.get("business") || "");
  const [tier, setTier] = React.useState<LicenseTier>("lifetime");
  const [expDays, setExpDays] = React.useState<number>(365);

  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [licenseKey, setLicenseKey] = React.useState<string | null>(null);
  const [expiresAt, setExpiresAt] = React.useState<string | null>(null);
  const [copied, setCopied] = React.useState(false);

  React.useEffect(() => {
    getMe()
      .then((res) => setUser(res))
      .catch(() => setUser(null))
      .finally(() => setCheckingAuth(false));
  }, []);

  const isAdmin =
    !!user &&
    (user.role === "admin" || user.email?.toLowerCase() === "hadisalah07@gmail.com");

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hardwareId.trim()) {
      setError(isAr ? "يرجى إدخال بصمة الجهاز (Hardware ID)." : "Please enter the device Hardware ID (HWID).");
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const res = await generatePosLicense({
        hardwareId: hardwareId.trim(),
        businessName: businessName.trim() || undefined,
        tier: (tier as any),
        expDays: tier === "lifetime" ? undefined : expDays,
      });
      setLicenseKey(res.licenseKey);
      setExpiresAt(res.expiresAt || null);
    } catch (err: any) {
      setError(err?.message || (isAr ? "فشل إصدار مفتاح التفعيل." : "Failed to generate license key."));
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = () => {
    if (!licenseKey) return;
    navigator.clipboard.writeText(licenseKey);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  if (checkingAuth) {
    return (
      <div className="flex items-center justify-center min-h-[50vh] text-gray-400 gap-2 text-sm">
        <RefreshCw className="w-4 h-4 animate-spin text-cyan-400" />
        <span>{isAr ? "جاري التحقق من صلاحيات الأدمن..." : "Verifying administrator access..."}</span>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="max-w-lg mx-auto mt-16 p-8 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-center space-y-4">
        <Lock className="w-10 h-10 text-rose-400 mx-auto" />
        <h1 className="text-xl font-bold text-white">
          {isAr ? "وصول مقيد — للأدمن فقط" : "Restricted Access — Admins Only"}
        </h1>
        <p className="text-sm text-gray-300">
          {isAr
            ? "هذه الصفحة مخصصة فقط لمديري منصة QuazLink لإصدار مفاتيح التفعيل الرسمية."
            : "This console is strictly restricted to authorized QuazLink administrators."}
        </p>
        <Link
          href="/dashboard"
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs font-semibold transition-colors"
        >
          <span>{isAr ? "العودة للوحة التحكم" : "Back to Dashboard"}</span>
        </Link>
      </div>
    );
  }

  return (
    <div dir={isAr ? "rtl" : "ltr"} className="max-w-4xl mx-auto space-y-6 pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <Link
            href="/admin"
            className="inline-flex items-center gap-1.5 text-xs text-cyan-400 hover:text-cyan-300 mb-2 font-medium"
          >
            {isAr ? <ArrowRight className="w-3.5 h-3.5" /> : <ArrowLeft className="w-3.5 h-3.5" />}
            <span>{isAr ? "العودة لإدارة المنصة (Admin Console)" : "Back to Admin Console"}</span>
          </Link>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-white flex items-center gap-2.5">
            <Key className="w-6 h-6 text-emerald-400" />
            <span>{isAr ? "مولد تراخيص QuazLink POS" : "POS License Key Generator"}</span>
          </h1>
          <p className="text-xs sm:text-sm text-gray-400 mt-1">
            {isAr
              ? "أداة داخلية محمية للأدمن فقط لإصدار مفاتيح تفعيل مشفّرة (HMAC-SHA256) مرتبطة ببصمة الجهاز."
              : "Admin-only internal tool to issue cryptographically signed (HMAC-SHA256) hardware-locked license keys."}
          </p>
        </div>
        <div className="inline-flex w-fit items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs font-semibold">
          <ShieldCheck className="w-4 h-4" />
          <span>{isAr ? "محمي للأدمن فقط" : "Admin Only"}</span>
        </div>
      </div>

      {/* Tab Switcher */}
      <div className="flex flex-wrap gap-2 p-1.5 rounded-2xl bg-black/40 border border-white/10 w-fit">
        <button
          type="button"
          onClick={() => setActiveTab("pos")}
          className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 cursor-pointer transition-all ${
            activeTab === "pos"
              ? "bg-emerald-500 text-black"
              : "text-gray-300 hover:text-white hover:bg-white/5"
          }`}
        >
          <Key className="w-3.5 h-3.5" />
          <span>{isAr ? "تراخيص POS" : "POS License Keys"}</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("credits")}
          className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 cursor-pointer transition-all ${
            activeTab === "credits"
              ? "bg-gradient-to-r from-emerald-500 to-cyan-500 text-black"
              : "text-gray-300 hover:text-white hover:bg-white/5"
          }`}
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>{isAr ? "أكواد رصيد WhatsApp & AI" : "WhatsApp & AI Credits"}</span>
        </button>
      </div>

      {activeTab === "credits" ? (
        <CreditVoucherGenerator />
      ) : (
      /* Generator Card */
      <div className="p-6 sm:p-8 rounded-2xl bg-[#090D18]/90 border border-white/10 shadow-xl space-y-6">
        <form onSubmit={handleGenerate} className="space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div>
              <label className="block text-xs font-semibold text-gray-300 mb-2">
                {isAr ? "بصمة الجهاز (Hardware ID / HWID)" : "Hardware ID (HWID)"} <span className="text-emerald-400">*</span>
              </label>
              <input
                type="text"
                required
                placeholder="4C4C4544-0051-5910-8056-C8C04F333333"
                value={hardwareId}
                onChange={(e) => setHardwareId(e.target.value)}
                className="w-full px-4 py-3 rounded-xl bg-black/50 border border-white/15 text-white font-mono text-sm placeholder:text-gray-600 focus:outline-none focus:border-emerald-500 uppercase"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-300 mb-2">
                {isAr ? "اسم المتجر أو الشركة" : "Store or Business Name"}
              </label>
              <input
                type="text"
                placeholder={isAr ? "مثال: Hyalos Glassware" : "e.g. Hyalos Glassware"}
                value={businessName}
                onChange={(e) => setBusinessName(e.target.value)}
                className="w-full px-4 py-3 rounded-xl bg-black/50 border border-white/15 text-white text-sm placeholder:text-gray-600 focus:outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-300 mb-2">
              {isAr ? "نوع الترخيص" : "License Tier"}
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <button
                type="button"
                onClick={() => setTier("lifetime")}
                className={`p-4 rounded-xl border text-start transition-all ${
                  tier === "lifetime"
                    ? "bg-emerald-500/20 border-emerald-500 text-white"
                    : "bg-black/30 border-white/10 text-gray-400 hover:text-white"
                }`}
              >
                <div className="font-bold text-xs mb-0.5 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
                  <span>{isAr ? "مدى الحياة (Lifetime)" : "Lifetime Standalone"}</span>
                </div>
                <span className="text-[11px] text-gray-400">
                  {isAr ? "ترخيص دائم بدون انتهاء" : "Perpetual offline license"}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setTier("enterprise")}
                className={`p-4 rounded-xl border text-start transition-all ${
                  tier === "enterprise"
                    ? "bg-purple-500/20 border-purple-500 text-white"
                    : "bg-black/30 border-white/10 text-gray-400 hover:text-white"
                }`}
              >
                <div className="font-bold text-xs mb-0.5">
                  {isAr ? "شركات (Enterprise)" : "Enterprise"}
                </div>
                <span className="text-[11px] text-gray-400">
                  {isAr ? "صلاحية محددة بعدد الأيام" : "Custom duration"}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setTier("saas_subscription")}
                className={`p-4 rounded-xl border text-start transition-all ${
                  tier === "saas_subscription"
                    ? "bg-cyan-500/20 border-cyan-500 text-white"
                    : "bg-black/30 border-white/10 text-gray-400 hover:text-white"
                }`}
              >
                <div className="font-bold text-xs mb-0.5">
                  {isAr ? "اشتراك سحابي (SaaS)" : "Annual Cloud Sync"}
                </div>
                <span className="text-[11px] text-gray-400">
                  {isAr ? "افتراضي 365 يوم" : "Default 365 days"}
                </span>
              </button>
            </div>
          </div>

          {tier !== "lifetime" && (
            <div className="max-w-xs">
              <label className="block text-xs font-semibold text-gray-300 mb-2">
                {isAr ? "مدة الصلاحية (بالأيام)" : "Validity (Days)"}
              </label>
              <input
                type="number"
                min={1}
                max={3650}
                value={expDays}
                onChange={(e) => setExpDays(Number(e.target.value) || 365)}
                className="w-full px-4 py-2.5 rounded-xl bg-black/50 border border-white/15 text-white font-mono text-sm focus:outline-none focus:border-cyan-500"
              />
            </div>
          )}

          {error && (
            <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3.5 rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-500 hover:from-emerald-400 hover:to-cyan-400 text-black font-bold text-sm flex items-center justify-center gap-2 transition-all disabled:opacity-50"
          >
            {loading ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" />
                <span>{isAr ? "جاري إصدار المفتاح..." : "Signing license key..."}</span>
              </>
            ) : (
              <>
                <Key className="w-4 h-4" />
                <span>{isAr ? "إصدار مفتاح التفعيل الرسمي" : "Generate Official License Key"}</span>
              </>
            )}
          </button>
        </form>

        {licenseKey && (
          <div className="p-5 rounded-2xl bg-emerald-950/40 border border-emerald-500/40 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-emerald-300 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-emerald-400" />
                {isAr ? "تم إصدار كود التفعيل بنجاح" : "Official License Key Generated"}
              </span>
              <span className="text-[11px] font-mono text-emerald-400">
                {expiresAt ? (isAr ? `صالح حتى ${expiresAt}` : `Valid until ${expiresAt}`) : isAr ? "مدى الحياة" : "Lifetime"}
              </span>
            </div>

            <textarea
              readOnly
              rows={3}
              value={licenseKey}
              className="w-full p-3 rounded-xl bg-black/70 border border-emerald-500/30 font-mono text-xs text-emerald-300 break-all select-all focus:outline-none"
            />

            <button
              type="button"
              onClick={handleCopy}
              className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-bold text-xs flex items-center gap-2 transition-colors"
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? (isAr ? "تم النسخ!" : "Copied!") : isAr ? "نسخ كود التفعيل" : "Copy License Key"}</span>
            </button>
          </div>
        )}
      </div>
      )}
    </div>
  );
}

export default function AdminLicensesPage() {
  return (
    <React.Suspense
      fallback={
        <div className="flex items-center justify-center min-h-[50vh] text-gray-400 text-sm">
          Loading license console...
        </div>
      }
    >
      <AdminLicensesContent />
    </React.Suspense>
  );
}
