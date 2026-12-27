"use client";

import * as React from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import {
  Download,
  Store,
  Laptop,
  CheckCircle2,
  ShieldCheck,
  Zap,
  Sparkles,
  Smartphone,
  HardDrive,
  Cpu,
  Key,
  Copy,
  Check,
  Printer,
  Layers,
  FolderArchive,
  RefreshCw,
  ShoppingBag,
  Clock,
  ExternalLink,
  ChevronDown,
  ChevronLeft,
  AlertCircle,
  HelpCircle,
  CheckCircle,
  QrCode,
  Tag,
  Shield,
  FileText,
  BadgePercent,
  Terminal,
  ArrowRight,
  Monitor,
  Activity,
} from "lucide-react";
import { SpotlightCard } from "@/components/ui/SpotlightCard";
import { InteractivePosShowcase } from "@/components/pos/InteractivePosShowcase";
import {
  getDownloadsInfo,
  generatePosLicense,
  type DownloadsInfoResponse
} from "@/lib/api";
import { useLanguage } from "@/context/LanguageContext";
import { translations } from "@/lib/translations";

export default function PosPortalPage() {
  const { lang, isAr } = useLanguage();
  const t = translations[lang];

  // Download metadata
  const [downloadsInfo, setDownloadsInfo] = React.useState<DownloadsInfoResponse | null>(null);
  const [loadingInfo, setLoadingInfo] = React.useState(true);

  // License state
  const [posHwId, setPosHwId] = React.useState("");
  const [posBusinessName, setPosBusinessName] = React.useState("");
  const [posTier, setPosTier] = React.useState<"lifetime" | "saas_subscription">("lifetime");
  const [posLicenseKey, setPosLicenseKey] = React.useState<string | null>(null);
  const [posExpiresAt, setPosExpiresAt] = React.useState<string | null>(null);
  const [loadingLicense, setLoadingLicense] = React.useState(false);
  const [licenseError, setLicenseError] = React.useState<string | null>(null);
  const [copiedKey, setCopiedKey] = React.useState(false);

  // Interactive Mockup State
  const [mockupCartCount, setMockupCartCount] = React.useState(3);
  const [activeFaq, setActiveFaq] = React.useState<number | null>(null);
  const [downloadOsTab, setDownloadOsTab] = React.useState<"modern" | "legacy">("modern");

  React.useEffect(() => {
    getDownloadsInfo()
      .then((data) => {
        setDownloadsInfo(data);
        setLoadingInfo(false);
      })
      .catch((err) => {
        console.warn("Failed to load downloads info:", err);
        setLoadingInfo(false);
      });
  }, []);

  const handleCopyLicense = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(true);
    setTimeout(() => setCopiedKey(false), 2500);
  };

  const handleGenerateLicense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!posHwId.trim()) {
      setLicenseError(isAr ? "يرجى إدخال بصمة الجهاز (Hardware ID) التي تظهر لك في شاشة تفعيل البرنامج." : "Please enter the Hardware ID shown on the app activation screen.");
      return;
    }
    setLicenseError(null);
    setLoadingLicense(true);
    try {
      const res = await generatePosLicense({
        hardwareId: posHwId.trim(),
        businessName: posBusinessName.trim() || undefined,
        tier: posTier,
        expDays: posTier === "lifetime" ? undefined : 365,
      });
      setPosLicenseKey(res.licenseKey);
      setPosExpiresAt(res.expiresAt);
    } catch (e: any) {
      setLicenseError(e.message || (isAr ? "حدث خطأ أثناء إصدار كود التفعيل." : "Failed to generate license key."));
    } finally {
      setLoadingLicense(false);
    }
  };

  return (
    <div className="w-full flex flex-col items-center">

      {/* 1. HERO SECTION */}
      <section className="relative w-full max-w-7xl px-4 sm:px-6 lg:px-8 pt-12 pb-20 text-center flex flex-col items-center">
        
        {/* Release Tag */}
        <motion.div
          initial={{ opacity: 0, y: 15 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="inline-flex items-center gap-2.5 px-4 py-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs sm:text-sm font-medium mb-8 shadow-sm"
        >
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
          <span>{t.posHeroReleaseTag}</span>
        </motion.div>

        {/* Main Headline */}
        <motion.h1
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.1 }}
          className="text-4xl sm:text-6xl lg:text-7xl font-extrabold tracking-tight max-w-5xl text-balance leading-[1.15]"
        >
          {t.posHeroTitle1}{" "}
          <span className="bg-gradient-to-r from-emerald-400 via-teal-300 to-cyan-400 bg-clip-text text-transparent">
            {t.posHeroTitle2}
          </span>
        </motion.h1>

        {/* Subtitle */}
        <motion.p
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.2 }}
          className="mt-6 text-base sm:text-xl text-gray-300 max-w-3xl leading-relaxed text-balance"
        >
          {t.posHeroSubtitle}
        </motion.p>

        {/* Quick CTA Buttons */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.3 }}
          className="mt-10 flex flex-wrap items-center justify-center gap-4"
        >
          <a
            href="#downloads"
            className="flex items-center gap-2.5 px-8 py-4 rounded-2xl bg-gradient-to-r from-emerald-500 to-cyan-500 text-black font-bold text-base hover:from-emerald-400 hover:to-cyan-400 shadow-xl shadow-emerald-500/25 transition-all transform hover:-translate-y-0.5"
          >
            <Download className="w-5 h-5" />
            <span>{t.posHeroDownloadBtn}</span>
          </a>

          <a
            href="#activation"
            className="flex items-center gap-2 px-7 py-4 rounded-2xl bg-[#0B101D] hover:bg-[#121929] text-white font-semibold text-base border border-white/15 transition-all hover:border-emerald-500/40"
          >
            <Key className="w-5 h-5 text-emerald-400" />
            <span>{t.posHeroActivateBtn}</span>
          </a>

          <Link
            href="/pricing"
            className="flex items-center gap-2 px-7 py-4 rounded-2xl bg-gradient-to-r from-emerald-500/20 to-cyan-500/20 hover:from-emerald-500/30 hover:to-cyan-500/30 text-emerald-300 font-semibold text-base border border-emerald-500/40 shadow-lg shadow-emerald-500/10 transition-all transform hover:-translate-y-0.5"
          >
            <Sparkles className="w-5 h-5 text-emerald-400" />
            <span>{isAr ? "💎 الأسعار والباقات" : "💎 Pricing & Plans"}</span>
          </Link>

          <Link
            href="/monitor"
            className="flex items-center gap-2 px-7 py-4 rounded-2xl bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-300 font-semibold text-base border border-cyan-500/40 shadow-lg shadow-cyan-500/10 transition-all transform hover:-translate-y-0.5"
          >
            <Activity className="w-5 h-5 text-cyan-400 animate-pulse" />
            <span>{isAr ? "⚡ مراقبة المبيعات الحية" : "⚡ Live POS Monitor"}</span>
          </Link>

          <a
            href="#features"
            className="flex items-center gap-2 px-6 py-4 rounded-2xl text-gray-400 hover:text-white text-sm font-medium transition-colors"
          >
            <span>{t.posHeroExploreBtn}</span>
            <ChevronDown className="w-4 h-4" />
          </a>
        </motion.div>

        {/* Strategic Pillars Badges */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.4 }}
          className={`mt-16 w-full grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5 ${isAr ? "text-right" : "text-left"}`}
        >
          <div className="p-4 rounded-2xl bg-[#0F1424] border border-emerald-500/20 flex flex-col gap-1.5">
            <div className="flex items-center justify-between">
              <span className="text-xl font-bold text-emerald-400">{t.pillar1Val}</span>
              <Printer className="w-5 h-5 text-emerald-400/70" />
            </div>
            <span className="text-xs font-semibold text-white">{t.pillar1Title}</span>
            <span className="text-[11px] text-gray-400">{t.pillar1Desc}</span>
          </div>

          <div className="p-4 rounded-2xl bg-[#0F1424] border border-emerald-500/20 flex flex-col gap-1.5">
            <div className="flex items-center justify-between">
              <span className="text-xl font-bold text-cyan-400">{t.pillar2Val}</span>
              <HardDrive className="w-5 h-5 text-cyan-400/70" />
            </div>
            <span className="text-xs font-semibold text-white">{t.pillar2Title}</span>
            <span className="text-[11px] text-gray-400">{t.pillar2Desc}</span>
          </div>

          <div className="p-4 rounded-2xl bg-[#0F1424] border border-emerald-500/20 flex flex-col gap-1.5">
            <div className="flex items-center justify-between">
              <span className="text-xl font-bold text-amber-400">{t.pillar3Val}</span>
              <QrCode className="w-5 h-5 text-amber-400/70" />
            </div>
            <span className="text-xs font-semibold text-white">{t.pillar3Title}</span>
            <span className="text-[11px] text-gray-400">{t.pillar3Desc}</span>
          </div>

          <div className="p-4 rounded-2xl bg-[#0F1424] border border-emerald-500/20 flex flex-col gap-1.5">
            <div className="flex items-center justify-between">
              <span className="text-xl font-bold text-emerald-400">{t.pillar4Val}</span>
              <Tag className="w-5 h-5 text-emerald-400/70" />
            </div>
            <span className="text-xs font-semibold text-white">{t.pillar4Title}</span>
            <span className="text-[11px] text-gray-400">{t.pillar4Desc}</span>
          </div>

          <div className="p-4 rounded-2xl bg-[#0F1424] border border-emerald-500/20 flex flex-col gap-1.5 col-span-2 sm:col-span-1">
            <div className="flex items-center justify-between">
              <span className="text-xl font-bold text-green-400">{t.pillar5Val}</span>
              <Smartphone className="w-5 h-5 text-green-400/70" />
            </div>
            <span className="text-xs font-semibold text-white">{t.pillar5Title}</span>
            <span className="text-[11px] text-gray-400">{t.pillar5Desc}</span>
          </div>
        </motion.div>

      </section>

      {/* 2. INTERACTIVE LIVE APP SHOWCASE / TERMINAL PREVIEW */}
      <InteractivePosShowcase isAr={isAr} />

      {/* 3. DIRECT DOWNLOADS CENTER */}
      <section id="downloads" className="w-full max-w-7xl px-4 sm:px-6 lg:px-8 py-20 scroll-mt-24">
        
        <div className="text-center max-w-3xl mx-auto mb-16">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-300 text-xs font-semibold mb-4">
            <Download className="w-3.5 h-3.5" />
            <span>{t.posDownloadTag}</span>
          </div>
          <h2 className="text-3xl sm:text-5xl font-extrabold text-white tracking-tight">
            {t.posDownloadTitle}
          </h2>
          <p className="mt-4 text-sm sm:text-base text-gray-400 leading-relaxed">
            {t.posDownloadSubtitle}
          </p>
        </div>

        {/* OS Edition Switcher Tabs */}
        <div className="flex items-center justify-center mb-10">
          <div className="inline-flex p-1.5 rounded-2xl bg-[#090D18] border border-white/10 gap-1">
            <button
              onClick={() => setDownloadOsTab("modern")}
              className={`flex items-center gap-2.5 px-6 py-3 rounded-xl text-xs sm:text-sm font-bold transition-all ${
                downloadOsTab === "modern"
                  ? "bg-gradient-to-r from-emerald-500 to-cyan-500 text-black shadow-lg shadow-emerald-500/20"
                  : "text-gray-400 hover:text-white hover:bg-white/5"
              }`}
            >
              <Laptop className="w-4 h-4" />
              <span>{t.posTabModern}</span>
              <span className="text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-full bg-black/20 text-black font-extrabold">{t.posTabModernRecommended}</span>
            </button>

            <button
              onClick={() => setDownloadOsTab("legacy")}
              className={`flex items-center gap-2.5 px-6 py-3 rounded-xl text-xs sm:text-sm font-bold transition-all ${
                downloadOsTab === "legacy"
                  ? "bg-gradient-to-r from-amber-500 to-orange-500 text-black shadow-lg shadow-amber-500/20"
                  : "text-gray-400 hover:text-white hover:bg-white/5"
              }`}
            >
              <Monitor className="w-4 h-4" />
              <span>{t.posTabLegacy}</span>
              <span className="text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-full bg-black/20 text-black font-extrabold">{t.posTabLegacyOptional}</span>
            </button>
          </div>
        </div>

        {/* Download Cards Grid */}
        <AnimatePresence mode="wait">
          {downloadOsTab === "modern" ? (
            <motion.div
              key="modern-cards"
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -15 }}
              transition={{ duration: 0.3 }}
              className="grid grid-cols-1 md:grid-cols-2 gap-8 mb-12"
            >
              {/* Card 1: Official Windows Installer (.exe) */}
              <SpotlightCard className="relative p-8 rounded-3xl bg-[#0B101D] border-2 border-emerald-500/40 flex flex-col justify-between group">
                <div>
                  <div className="flex items-center justify-between gap-4 mb-6">
                    <div className="w-14 h-14 rounded-2xl bg-emerald-500/20 border border-emerald-500/30 flex items-center justify-center group-hover:scale-105 transition-transform shrink-0">
                      <Laptop className="w-7 h-7 text-emerald-400" />
                    </div>
                    <div className="px-3.5 py-1.5 rounded-full bg-emerald-500 text-black font-bold text-xs uppercase tracking-wide shrink-0 shadow-sm">
                      {t.posCard1Badge}
                    </div>
                  </div>

                  <h3 className="text-2xl font-bold text-white mb-2">
                    {t.posCard1Title}
                  </h3>
                  <p className="text-xs text-gray-400 font-mono mb-4">
                    {t.posCard1Subtitle}
                  </p>

                  <p className="text-sm text-gray-300 leading-relaxed mb-6">
                    {t.posCard1Desc}
                  </p>

                  <div className="space-y-2.5 mb-8 text-xs text-gray-300">
                    <div className="flex items-center gap-2">
                      <Check className="w-4 h-4 text-emerald-400 shrink-0" />
                      <span>{t.posCard1Feat1}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Check className="w-4 h-4 text-emerald-400 shrink-0" />
                      <span>{t.posCard1Feat2}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Check className="w-4 h-4 text-emerald-400 shrink-0" />
                      <span>{t.posCard1Feat3}</span>
                    </div>
                  </div>
                </div>

                <div>
                  <a
                    href={downloadsInfo?.posClient?.installer?.downloadUrl || "/downloads/QuazLink-POS-Setup-v1.4.10.exe"}
                    className="w-full py-4 rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-500 text-black font-bold text-center text-sm sm:text-base flex items-center justify-center gap-2.5 shadow-lg shadow-emerald-500/20 hover:from-emerald-400 hover:to-cyan-400 transition-all transform hover:-translate-y-0.5"
                    download={downloadsInfo?.posClient?.installer?.filename || "QuazLink-POS-Setup-v1.4.10.exe"}
                  >
                    <Download className="w-5 h-5" />
                    <span>{t.posCard1Btn}</span>
                  </a>
                  <span className="block text-center text-[11px] text-gray-500 mt-2">
                    {t.posCard1Footnote}
                  </span>
                </div>
              </SpotlightCard>

              {/* Card 2: Portable Edition (.zip) */}
              <SpotlightCard className="relative p-8 rounded-3xl bg-[#0B101D] border border-white/10 flex flex-col justify-between group hover:border-cyan-500/40 transition-colors">
                <div>
                  <div className="flex items-center justify-between gap-4 mb-6">
                    <div className="w-14 h-14 rounded-2xl bg-cyan-500/20 border border-cyan-500/30 flex items-center justify-center group-hover:scale-105 transition-transform shrink-0">
                      <FolderArchive className="w-7 h-7 text-cyan-400" />
                    </div>
                    <div className="px-3.5 py-1.5 rounded-full bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 font-semibold text-xs shrink-0">
                      {t.posCard2Badge}
                    </div>
                  </div>

                  <h3 className="text-2xl font-bold text-white mb-2">
                    {t.posCard2Title}
                  </h3>
                  <p className="text-xs text-gray-400 font-mono mb-4">
                    {t.posCard2Subtitle}
                  </p>

                  <p className="text-sm text-gray-300 leading-relaxed mb-6">
                    {t.posCard2Desc}
                  </p>

                  <div className="space-y-2.5 mb-8 text-xs text-gray-300">
                    <div className="flex items-center gap-2">
                      <Check className="w-4 h-4 text-cyan-400 shrink-0" />
                      <span>{t.posCard2Feat1}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Check className="w-4 h-4 text-cyan-400 shrink-0" />
                      <span>{t.posCard2Feat2}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Check className="w-4 h-4 text-cyan-400 shrink-0" />
                      <span>{t.posCard2Feat3}</span>
                    </div>
                  </div>
                </div>

                <div>
                  <a
                    href={downloadsInfo?.posClient?.portable?.downloadUrl || "/downloads/QuazLink-POS-Portable-v1.4.10.zip"}
                    className="w-full py-4 rounded-xl bg-white/10 hover:bg-white/15 text-white font-bold text-center text-sm sm:text-base flex items-center justify-center gap-2.5 border border-white/10 hover:border-cyan-500/50 transition-all"
                    download={downloadsInfo?.posClient?.portable?.filename || "QuazLink-POS-Portable-v1.4.10.zip"}
                  >
                    <FolderArchive className="w-5 h-5 text-cyan-400" />
                    <span>{t.posCard2Btn}</span>
                  </a>
                  <span className="block text-center text-[11px] text-gray-500 mt-2">
                    {t.posCard2Footnote}
                  </span>
                </div>
              </SpotlightCard>
            </motion.div>
          ) : (
            <motion.div
              key="legacy-cards"
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -15 }}
              transition={{ duration: 0.3 }}
              className="grid grid-cols-1 md:grid-cols-2 gap-8 mb-12"
            >
              {/* Legacy Card 1: Windows 7 Installer (.exe) */}
              <SpotlightCard className="relative p-8 rounded-3xl bg-[#0E0F17] border-2 border-amber-500/40 flex flex-col justify-between group">
                <div>
                  <div className="flex items-center justify-between gap-4 mb-6">
                    <div className="w-14 h-14 rounded-2xl bg-amber-500/20 border border-amber-500/30 flex items-center justify-center group-hover:scale-105 transition-transform shrink-0">
                      <Monitor className="w-7 h-7 text-amber-400" />
                    </div>
                    <div className="px-3.5 py-1.5 rounded-full bg-amber-500 text-black font-bold text-xs uppercase tracking-wide shrink-0 shadow-sm">
                      {t.posCard3Badge}
                    </div>
                  </div>

                  <h3 className="text-2xl font-bold text-white mb-2">
                    {t.posCard3Title}
                  </h3>
                  <p className="text-xs text-amber-300 font-mono mb-4">
                    {t.posCard3Subtitle}
                  </p>

                  <p className="text-sm text-gray-300 leading-relaxed mb-6">
                    {t.posCard3Desc}
                  </p>

                  <div className="space-y-2.5 mb-8 text-xs text-gray-300">
                    <div className="flex items-center gap-2">
                      <Check className="w-4 h-4 text-amber-400 shrink-0" />
                      <span>{t.posCard3Feat1}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Check className="w-4 h-4 text-amber-400 shrink-0" />
                      <span>{t.posCard3Feat2}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Check className="w-4 h-4 text-amber-400 shrink-0" />
                      <span>{t.posCard3Feat3}</span>
                    </div>
                  </div>
                </div>

                <div>
                  <a
                    href={downloadsInfo?.posLegacyClient?.installer?.downloadUrl || "/downloads/QuazLink-POS-Legacy-Win7-Setup-v1.4.10.exe"}
                    className="w-full py-4 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 text-black font-bold text-center text-sm sm:text-base flex items-center justify-center gap-2.5 shadow-lg shadow-amber-500/20 hover:from-amber-400 hover:to-orange-400 transition-all transform hover:-translate-y-0.5"
                    download={downloadsInfo?.posLegacyClient?.installer?.filename || "QuazLink-POS-Legacy-Win7-Setup-v1.4.10.exe"}
                  >
                    <Download className="w-5 h-5" />
                    <span>{t.posCard3Btn}</span>
                  </a>
                  <span className="block text-center text-[11px] text-gray-500 mt-2">
                    {t.posCard3Footnote}
                  </span>
                </div>
              </SpotlightCard>

              {/* Legacy Card 2: Windows 7 Portable (.zip / .exe) */}
              <SpotlightCard className="relative p-8 rounded-3xl bg-[#0E0F17] border border-amber-500/20 flex flex-col justify-between group hover:border-amber-500/40 transition-colors">
                <div>
                  <div className="flex items-center justify-between gap-4 mb-6">
                    <div className="w-14 h-14 rounded-2xl bg-amber-500/20 border border-amber-500/30 flex items-center justify-center group-hover:scale-105 transition-transform shrink-0">
                      <FolderArchive className="w-7 h-7 text-amber-400" />
                    </div>
                    <div className="px-3.5 py-1.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30 font-semibold text-xs shrink-0">
                      {t.posCard4Badge}
                    </div>
                  </div>

                  <h3 className="text-2xl font-bold text-white mb-2">
                    {t.posCard4Title}
                  </h3>
                  <p className="text-xs text-amber-300 font-mono mb-4">
                    {t.posCard4Subtitle}
                  </p>

                  <p className="text-sm text-gray-300 leading-relaxed mb-6">
                    {t.posCard4Desc}
                  </p>

                  <div className="space-y-2.5 mb-8 text-xs text-gray-300">
                    <div className="flex items-center gap-2">
                      <Check className="w-4 h-4 text-amber-400 shrink-0" />
                      <span>{t.posCard4Feat1}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Check className="w-4 h-4 text-amber-400 shrink-0" />
                      <span>{t.posCard4Feat2}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Check className="w-4 h-4 text-amber-400 shrink-0" />
                      <span>{t.posCard4Feat3}</span>
                    </div>
                  </div>
                </div>

                <div>
                  <a
                    href={downloadsInfo?.posLegacyClient?.portable?.downloadUrl || "/downloads/QuazLink-POS-Legacy-Win7-Portable-v1.4.10.zip"}
                    className="w-full py-4 rounded-xl bg-white/10 hover:bg-white/15 text-white font-bold text-center text-sm sm:text-base flex items-center justify-center gap-2.5 border border-white/10 hover:border-amber-500/50 transition-all"
                    download={downloadsInfo?.posLegacyClient?.portable?.filename || "QuazLink-POS-Legacy-Win7-Portable-v1.4.10.zip"}
                  >
                    <FolderArchive className="w-5 h-5 text-amber-400" />
                    <span>{t.posCard4Btn}</span>
                  </a>
                  <span className="block text-center text-[11px] text-gray-500 mt-2">
                    {t.posCard4Footnote}
                  </span>
                </div>
              </SpotlightCard>
            </motion.div>
          )}
        </AnimatePresence>

        {/* System Requirements Bar */}
        <div className={`p-6 rounded-2xl bg-[#090D18] border border-white/10 flex flex-col md:flex-row items-center justify-between gap-6 text-xs text-gray-300 ${isAr ? "text-right" : "text-left"}`}>
          <div className="flex items-center gap-3">
            <Cpu className={`w-6 h-6 shrink-0 ${downloadOsTab === "modern" ? "text-emerald-400" : "text-amber-400"}`} />
            <div>
              <span className="font-bold text-white block">
                {downloadOsTab === "modern" ? t.posReqModernTitle : t.posReqLegacyTitle}
              </span>
              <span className="text-gray-400">
                {downloadOsTab === "modern" ? t.posReqModernDesc : t.posReqLegacyDesc}
              </span>
            </div>
          </div>

          <div className={`flex items-center gap-6 border-t md:border-t-0 ${isAr ? "md:border-r md:pr-6" : "md:border-l md:pl-6"} border-white/10 pt-4 md:pt-0`}>
            <div>
              <span className="font-bold text-white block">{t.posReqHardwareTitle}</span>
              <span className="text-gray-400">{t.posReqHardwareDesc}</span>
            </div>
          </div>
        </div>

      </section>

      {/* 4. INSTANT MACHINE ACTIVATION & LICENSE GENERATOR */}
      <section id="activation" className="w-full max-w-7xl px-4 sm:px-6 lg:px-8 py-20 scroll-mt-24">
        
        <div className="p-8 sm:p-12 rounded-3xl bg-gradient-to-br from-[#0F172A] via-[#0B101D] to-[#070A12] border border-emerald-500/30 shadow-2xl relative overflow-hidden">
          
          <div className="absolute top-0 right-0 w-96 h-96 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none" />

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start relative z-10">
            
            {/* Left 5 cols: Description & Instructions */}
            <div className={`lg:col-span-5 ${isAr ? "text-right" : "text-left"}`}>
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-300 text-xs font-semibold mb-4 border border-emerald-500/30">
                <Key className="w-3.5 h-3.5" />
                <span>{t.posActTag}</span>
              </div>

              <h2 className="text-3xl font-extrabold text-white mb-4">
                {t.posActTitle}
              </h2>

              <p className="text-sm text-gray-300 leading-relaxed mb-6">
                {t.posActSubtitle}
              </p>

              {/* Free Trial Banner */}
              <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 mb-6 flex items-start gap-3">
                <Sparkles className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
                <div className="text-xs text-emerald-200">
                  <strong className="block font-bold text-white mb-0.5">
                    {isAr ? "فترة تجريبية مجانية 30 يوماً مدمجة:" : "Built-in 30-Day Full Trial:"}
                  </strong>
                  {isAr 
                    ? "كل نسخة تقوم بتحميلها تأتي مفعلة تلقائياً بكامل الميزات وبدون أي قيود لمدة شهر كامل لتجربة البرنامج في متجرك."
                    : "Every downloaded copy is automatically pre-activated with full features and zero limitations for 30 days."}
                </div>
              </div>

              <div className="space-y-3 text-xs text-gray-400">
                <span className="font-semibold text-white block">
                  {isAr ? "كيف تحصل على بصمة جهازك (Hardware ID)؟" : "How to obtain your Hardware ID?"}
                </span>
                <div className="flex items-center gap-2">
                  <span className="w-5 h-5 rounded-full bg-white/10 flex items-center justify-center font-bold text-white text-[10px]">1</span>
                  <span>{t.posActStep1Desc}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="w-5 h-5 rounded-full bg-white/10 flex items-center justify-center font-bold text-white text-[10px]">2</span>
                  <span>{t.posActStep2Desc}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="w-5 h-5 rounded-full bg-white/10 flex items-center justify-center font-bold text-white text-[10px]">3</span>
                  <span>{t.posActStep3Desc}</span>
                </div>
              </div>
            </div>

            {/* Right 7 cols: Customer-Facing Activation Request (Admin-Issued Only) */}
            <div className={`lg:col-span-7 bg-[#090D18] p-6 sm:p-8 rounded-2xl border border-white/10 flex flex-col justify-center gap-5 ${isAr ? "text-right" : "text-left"}`}>
              <div className="w-12 h-12 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center">
                <Shield className="w-6 h-6 text-emerald-400" />
              </div>

              <div className="space-y-2">
                <h3 className="text-xl sm:text-2xl font-bold text-white">
                  {isAr ? "تفعيل رسمي ومؤمّن عبر الإدارة" : "Official Admin-Issued Activation"}
                </h3>
                <p className="text-sm text-gray-300 leading-relaxed">
                  {isAr
                    ? "لضمان حماية التراخيص ومنع الاستخدام غير المصرح به، يتم إصدار مفاتيح التفعيل الرسمية فقط من خلال إدارة QuazLink بعد التحقق من بصمة الجهاز (HWID)."
                    : "To protect license integrity, official hardware-locked activation keys are issued exclusively by QuazLink administrators after verifying your device Hardware ID (HWID)."}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <Link
                  href="/contact"
                  className="px-6 py-3.5 rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-500 hover:from-emerald-400 hover:to-cyan-400 text-black font-bold text-sm flex items-center gap-2 transition-all shadow-lg"
                >
                  <Key className="w-4 h-4" />
                  <span>{isAr ? "طلب كود تفعيل من الدعم" : "Request Activation Key"}</span>
                </Link>
                <Link
                  href="/pricing"
                  className="px-5 py-3.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-gray-200 font-semibold text-sm transition-colors"
                >
                  {isAr ? "عرض الباقات والأسعار" : "View Plans & Pricing"}
                </Link>
              </div>
            </div>

          </div>

        </div>

      </section>

      {/* 5. COMPREHENSIVE FEATURES SHOWCASE */}
      <section id="features" className="w-full max-w-7xl px-4 sm:px-6 lg:px-8 py-20 scroll-mt-24">
        
        <div className="text-center max-w-3xl mx-auto mb-16">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-300 text-xs font-semibold mb-4">
            <Sparkles className="w-3.5 h-3.5" />
            <span>{t.posFeaturesHeaderTag}</span>
          </div>
          <h2 className="text-3xl sm:text-5xl font-extrabold text-white tracking-tight">
            {t.posFeaturesHeaderTitle}
          </h2>
          <p className="mt-4 text-sm sm:text-base text-gray-400 leading-relaxed">
            {t.posFeaturesHeaderSubtitle}
          </p>
        </div>

        <div className={`grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 ${isAr ? "text-right" : "text-left"}`}>
          
          <SpotlightCard className="p-7 rounded-2xl bg-[#0B101D] border border-white/10 flex flex-col justify-between">
            <div>
              <div className="w-12 h-12 rounded-xl bg-emerald-500/20 flex items-center justify-center mb-5">
                <Printer className="w-6 h-6 text-emerald-400" />
              </div>
              <h3 className="text-lg font-bold text-white mb-2.5">
                {t.posFeat1Title}
              </h3>
              <p className="text-xs text-gray-400 leading-relaxed">
                {t.posFeat1Desc}
              </p>
            </div>
            <div className="mt-5 pt-3 border-t border-white/5 text-[11px] text-emerald-400 font-medium">
              {t.posFeat1Badge}
            </div>
          </SpotlightCard>

          <SpotlightCard className="p-7 rounded-2xl bg-[#0B101D] border border-white/10 flex flex-col justify-between">
            <div>
              <div className="w-12 h-12 rounded-xl bg-cyan-500/20 flex items-center justify-center mb-5">
                <Tag className="w-6 h-6 text-cyan-400" />
              </div>
              <h3 className="text-lg font-bold text-white mb-2.5">
                {t.posFeat2Title}
              </h3>
              <p className="text-xs text-gray-400 leading-relaxed">
                {t.posFeat2Desc}
              </p>
            </div>
            <div className="mt-5 pt-3 border-t border-white/5 text-[11px] text-cyan-400 font-medium">
              {t.posFeat2Badge}
            </div>
          </SpotlightCard>

          <SpotlightCard className="p-7 rounded-2xl bg-[#0B101D] border border-white/10 flex flex-col justify-between">
            <div>
              <div className="w-12 h-12 rounded-xl bg-amber-500/20 flex items-center justify-center mb-5">
                <QrCode className="w-6 h-6 text-amber-400" />
              </div>
              <h3 className="text-lg font-bold text-white mb-2.5">
                {t.posFeat3Title}
              </h3>
              <p className="text-xs text-gray-400 leading-relaxed">
                {t.posFeat3Desc}
              </p>
            </div>
            <div className="mt-5 pt-3 border-t border-white/5 text-[11px] text-amber-400 font-medium">
              {t.posFeat3Badge}
            </div>
          </SpotlightCard>

          <SpotlightCard className="p-7 rounded-2xl bg-[#0B101D] border border-white/10 flex flex-col justify-between">
            <div>
              <div className="w-12 h-12 rounded-xl bg-purple-500/20 flex items-center justify-center mb-5">
                <Clock className="w-6 h-6 text-purple-400" />
              </div>
              <h3 className="text-lg font-bold text-white mb-2.5">
                {t.posFeat4Title}
              </h3>
              <p className="text-xs text-gray-400 leading-relaxed">
                {t.posFeat4Desc}
              </p>
            </div>
            <div className="mt-5 pt-3 border-t border-white/5 text-[11px] text-purple-400 font-medium">
              {t.posFeat4Badge}
            </div>
          </SpotlightCard>

          <SpotlightCard className="p-7 rounded-2xl bg-[#0B101D] border border-white/10 flex flex-col justify-between">
            <div>
              <div className="w-12 h-12 rounded-xl bg-green-500/20 flex items-center justify-center mb-5">
                <Smartphone className="w-6 h-6 text-green-400" />
              </div>
              <h3 className="text-lg font-bold text-white mb-2.5">
                {t.posFeat5Title}
              </h3>
              <p className="text-xs text-gray-400 leading-relaxed">
                {t.posFeat5Desc}
              </p>
            </div>
            <div className="mt-5 pt-3 border-t border-white/5 text-[11px] text-green-400 font-medium">
              {t.posFeat5Badge}
            </div>
          </SpotlightCard>

          <SpotlightCard className="p-7 rounded-2xl bg-[#0B101D] border border-white/10 flex flex-col justify-between">
            <div>
              <div className="w-12 h-12 rounded-xl bg-blue-500/20 flex items-center justify-center mb-5">
                <ShieldCheck className="w-6 h-6 text-blue-400" />
              </div>
              <h3 className="text-lg font-bold text-white mb-2.5">
                {t.posFeat6Title}
              </h3>
              <p className="text-xs text-gray-400 leading-relaxed">
                {t.posFeat6Desc}
              </p>
            </div>
            <div className="mt-5 pt-3 border-t border-white/5 text-[11px] text-blue-400 font-medium">
              {t.posFeat6Badge}
            </div>
          </SpotlightCard>

        </div>

      </section>

      {/* 6. HARDWARE & PERIPHERALS COMPATIBILITY */}
      <section id="hardware" className="w-full max-w-7xl px-4 sm:px-6 lg:px-8 py-20 scroll-mt-24">
        
        <div className={`p-8 sm:p-12 rounded-3xl bg-[#090D18] border border-white/10 ${isAr ? "text-right" : "text-left"}`}>
          
          <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-6 mb-10 pb-8 border-b border-white/10">
            <div>
              <h2 className="text-2xl sm:text-3xl font-bold text-white mb-2">
                {t.posHwTitle}
              </h2>
              <p className="text-sm text-gray-400">
                {t.posHwSubtitle}
              </p>
            </div>

            <div className="px-4 py-2 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-300 text-xs font-semibold">
              {t.posHwBadge}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            
            <div className="p-5 rounded-2xl bg-black/40 border border-white/5 space-y-3">
              <Printer className="w-6 h-6 text-emerald-400" />
              <h4 className="text-sm font-bold text-white">{t.posHwPrintersTitle}</h4>
              <p className="text-xs text-gray-400 leading-relaxed">
                {t.posHwPrintersDesc}
              </p>
            </div>

            <div className="p-5 rounded-2xl bg-black/40 border border-white/5 space-y-3">
              <QrCode className="w-6 h-6 text-cyan-400" />
              <h4 className="text-sm font-bold text-white">{t.posHwBarcodesTitle}</h4>
              <p className="text-xs text-gray-400 leading-relaxed">
                {t.posHwBarcodesDesc}
              </p>
            </div>

            <div className="p-5 rounded-2xl bg-black/40 border border-white/5 space-y-3">
              <ShoppingBag className="w-6 h-6 text-amber-400" />
              <h4 className="text-sm font-bold text-white">{t.posHwDrawersTitle}</h4>
              <p className="text-xs text-gray-400 leading-relaxed">
                {t.posHwDrawersDesc}
              </p>
            </div>

            <div className="p-5 rounded-2xl bg-black/40 border border-white/5 space-y-3">
              <Laptop className="w-6 h-6 text-purple-400" />
              <h4 className="text-sm font-bold text-white">{t.posHwTerminalsTitle}</h4>
              <p className="text-xs text-gray-400 leading-relaxed">
                {t.posHwTerminalsDesc}
              </p>
            </div>

          </div>

        </div>

      </section>

      {/* 7. QUICK START GUIDE */}
      <section id="guide" className="w-full max-w-7xl px-4 sm:px-6 lg:px-8 py-20 scroll-mt-24">
        
        <div className="text-center max-w-3xl mx-auto mb-16">
          <h2 className="text-3xl sm:text-4xl font-extrabold text-white tracking-tight">
            {t.posGuideTitle}
          </h2>
          <p className="mt-3 text-sm text-gray-400">
            {t.posGuideSubtitle}
          </p>
        </div>

        <div className={`grid grid-cols-1 md:grid-cols-4 gap-6 ${isAr ? "text-right" : "text-left"}`}>
          
          <div className="p-6 rounded-2xl bg-[#0B101D] border border-white/10 relative">
            <span className="w-8 h-8 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 flex items-center justify-center font-bold text-sm mb-4">
              1
            </span>
            <h4 className="text-base font-bold text-white mb-2">{t.posGuideStep1Title}</h4>
            <p className="text-xs text-gray-400 leading-relaxed">
              {t.posGuideStep1Desc}
            </p>
          </div>

          <div className="p-6 rounded-2xl bg-[#0B101D] border border-white/10 relative">
            <span className="w-8 h-8 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 flex items-center justify-center font-bold text-sm mb-4">
              2
            </span>
            <h4 className="text-base font-bold text-white mb-2">{t.posGuideStep2Title}</h4>
            <p className="text-xs text-gray-400 leading-relaxed">
              {t.posGuideStep2Desc}
            </p>
          </div>

          <div className="p-6 rounded-2xl bg-[#0B101D] border border-white/10 relative">
            <span className="w-8 h-8 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 flex items-center justify-center font-bold text-sm mb-4">
              3
            </span>
            <h4 className="text-base font-bold text-white mb-2">{t.posGuideStep3Title}</h4>
            <p className="text-xs text-gray-400 leading-relaxed">
              {t.posGuideStep3Desc}
            </p>
          </div>

          <div className="p-6 rounded-2xl bg-[#0B101D] border border-white/10 relative">
            <span className="w-8 h-8 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 flex items-center justify-center font-bold text-sm mb-4">
              4
            </span>
            <h4 className="text-base font-bold text-white mb-2">{t.posGuideStep4Title}</h4>
            <p className="text-xs text-gray-400 leading-relaxed">
              {t.posGuideStep4Desc}
            </p>
          </div>

        </div>

      </section>

      {/* 8. FAQ SECTION */}
      <section id="faq" className="w-full max-w-4xl px-4 sm:px-6 lg:px-8 py-20 scroll-mt-24">
        
        <div className="text-center mb-12">
          <h2 className="text-3xl font-extrabold text-white tracking-tight">
            {t.posFaqTitle}
          </h2>
          <p className="mt-3 text-sm text-gray-400">
            {t.posFaqSubtitle}
          </p>
        </div>

        <div className={`space-y-4 ${isAr ? "text-right" : "text-left"}`}>
          
          <div className="p-5 rounded-2xl bg-[#0B101D] border border-white/10">
            <h4 className="text-sm font-bold text-white mb-2">
              {t.posFaq1Q}
            </h4>
            <p className="text-xs text-gray-400 leading-relaxed">
              {t.posFaq1A}
            </p>
          </div>

          <div className="p-5 rounded-2xl bg-[#0B101D] border border-white/10">
            <h4 className="text-sm font-bold text-white mb-2">
              {t.posFaq2Q}
            </h4>
            <p className="text-xs text-gray-400 leading-relaxed">
              {t.posFaq2A}
            </p>
          </div>

          <div className="p-5 rounded-2xl bg-[#0B101D] border border-white/10">
            <h4 className="text-sm font-bold text-white mb-2">
              {t.posFaq3Q}
            </h4>
            <p className="text-xs text-gray-400 leading-relaxed">
              {t.posFaq3A}
            </p>
          </div>

          <div className="p-5 rounded-2xl bg-[#0B101D] border border-white/10">
            <h4 className="text-sm font-bold text-white mb-2">
              {t.posFaq4Q}
            </h4>
            <p className="text-xs text-gray-400 leading-relaxed">
              {t.posFaq4A}
            </p>
          </div>

        </div>

      </section>

      {/* 9. BOTTOM CTA BANNER */}
      <section className="w-full max-w-7xl px-4 sm:px-6 lg:px-8 pb-16">
        <div className="p-10 rounded-3xl bg-gradient-to-r from-emerald-900/60 via-[#0B101D] to-cyan-900/60 border border-emerald-500/40 text-center flex flex-col items-center">
          <Store className="w-12 h-12 text-emerald-400 mb-4" />
          <h2 className="text-3xl sm:text-4xl font-extrabold text-white mb-3">
            {t.posBottomCtaTitle}
          </h2>
          <p className="text-sm text-gray-300 max-w-2xl mb-8 leading-relaxed">
            {t.posBottomCtaSubtitle}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-4">
            <a
              href="#downloads"
              className="px-8 py-4 rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-500 text-black font-bold text-sm flex items-center gap-2 hover:from-emerald-400 hover:to-cyan-400 transition-all shadow-lg shadow-emerald-500/25"
            >
              <Download className="w-4 h-4" />
              <span>{t.posBottomCtaDownloadBtn}</span>
            </a>
            <a
              href="#activation"
              className="px-7 py-4 rounded-xl bg-white/10 hover:bg-white/15 text-white font-semibold text-sm border border-white/10 transition-colors"
            >
              <span>{t.posBottomCtaActivateBtn}</span>
            </a>
          </div>
        </div>
      </section>

    </div>
  );
}

