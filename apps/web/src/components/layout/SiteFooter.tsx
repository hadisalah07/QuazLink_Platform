"use client";

import * as React from "react";
import Link from "next/link";
import { ShieldCheck, FileText, ArrowUpRight, Mail, Store, Download, LayoutDashboard, CreditCard } from "lucide-react";
import { APP_VERSION } from "@/lib/version";
import { useLanguage } from "@/context/LanguageContext";
import { translations } from "@/lib/translations";

export function SiteFooter() {
  const { lang, isAr } = useLanguage();
  const t = translations[lang];
  const year = new Date().getFullYear();

  return (
    <footer
      dir={isAr ? "rtl" : "ltr"}
      className="relative z-10 w-full border-t border-white/10 bg-[#05080F]/95 backdrop-blur-xl text-gray-400"
    >
      {/* Subtle top gradient accent */}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-cyan-500/40 to-transparent" />

      <div className="max-w-7xl mx-auto px-5 sm:px-6 lg:px-8 pt-14 pb-10">
        {/* Main Multi-Column Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-10 pb-12 border-b border-white/10">
          {/* Brand Column */}
          <div className="lg:col-span-5 space-y-4">
            <Link href="/" className="inline-flex items-center gap-3 group">
              <img
                src="/logo.png"
                alt="QuazLink Logo"
                className="w-12 h-12 flex-shrink-0 object-contain drop-shadow-[0_0_12px_rgba(34,211,238,0.45)] group-hover:drop-shadow-[0_0_22px_rgba(168,85,247,0.8)] transition-all duration-300"
              />
              <div className="flex flex-col">
                <span className="font-bold text-base text-white tracking-tight">QuazLink Platform</span>
                <span className="text-[11px] text-gray-400">
                  {isAr ? "إحدى منصات Hyalos Glassware" : "A Hyalos Glassware Platform"}
                </span>
              </div>
            </Link>

            <p className="text-xs sm:text-sm text-gray-400 leading-relaxed max-w-md">
              {isAr
                ? "منظومة متكاملة لأتمتة الأعمال، إدارة نقاط البيع والمخازن (POS & ERP)، والربط الذكي عبر السحابة والمحلي — مملوكة ومُدارة قانونياً بواسطة Hyalos Glassware."
                : "An integrated ecosystem for intelligent workflow automation, offline-first POS & warehouse ERP, and cloud-connected devices — legally owned and operated by Hyalos Glassware."}
            </p>

            {/* Live Status Pill */}
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/25 text-[11px] font-mono text-emerald-400">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              <span>
                v{APP_VERSION} • {t.productionLive}
              </span>
            </div>
          </div>

          {/* Platform Links */}
          <div className="lg:col-span-3 space-y-4">
            <h4 className="text-xs font-bold uppercase tracking-wider text-white">
              {isAr ? "المنتجات والمنصة" : "Platform & Products"}
            </h4>
            <ul className="space-y-2.5 text-xs sm:text-sm">
              <li>
                <Link href="/pos" className="inline-flex items-center gap-2 hover:text-emerald-400 transition-colors">
                  <Store className="w-3.5 h-3.5 text-emerald-400/80" />
                  <span>{t.posPortal}</span>
                </Link>
              </li>
              <li>
                <Link href="/download" className="inline-flex items-center gap-2 hover:text-cyan-400 transition-colors">
                  <Download className="w-3.5 h-3.5 text-cyan-400/80" />
                  <span>{t.downloads}</span>
                </Link>
              </li>
              <li>
                <Link href="/pricing" className="inline-flex items-center gap-2 hover:text-blue-400 transition-colors">
                  <CreditCard className="w-3.5 h-3.5 text-blue-400/80" />
                  <span>{isAr ? "الأسعار والباقات" : "Pricing & Plans"}</span>
                </Link>
              </li>
              <li>
                <Link href="/accounts" className="inline-flex items-center gap-2 hover:text-white transition-colors">
                  <LayoutDashboard className="w-3.5 h-3.5 text-purple-400/80" />
                  <span>{t.console}</span>
                </Link>
              </li>
            </ul>
          </div>

          {/* Support Links */}
          <div className="lg:col-span-2 space-y-4">
            <h4 className="text-xs font-bold uppercase tracking-wider text-white">
              {isAr ? "الدعم والموارد" : "Support"}
            </h4>
            <ul className="space-y-2.5 text-xs sm:text-sm">
              <li>
                <a
                  href="mailto:support@quazlink.site"
                  className="inline-flex items-center gap-2 hover:text-cyan-400 transition-colors font-mono text-xs"
                >
                  <Mail className="w-3.5 h-3.5 text-cyan-400/80" />
                  <span>support@quazlink.site</span>
                </a>
              </li>
              <li>
                <Link href="/contact" className="inline-flex items-center gap-2 hover:text-amber-400 transition-colors">
                  <Mail className="w-3.5 h-3.5 text-amber-400/80" />
                  <span>{t.contactTitle || (isAr ? "تواصل معنا والدعم" : "Contact & Support")}</span>
                </Link>
              </li>
              <li>
                <a
                  href="/api/version"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 hover:text-purple-400 transition-colors font-mono text-xs"
                >
                  <span>/api/version</span>
                  <ArrowUpRight className="w-3 h-3 opacity-70" />
                </a>
              </li>
              <li>
                <Link href="/tv" className="inline-flex items-center gap-2 hover:text-cyan-400 transition-colors">
                  <span>{isAr ? "تطبيق QuazHome TV" : "QuazHome TV"}</span>
                </Link>
              </li>
            </ul>
          </div>

          {/* Legal Links */}
          <div className="lg:col-span-2 space-y-4">
            <h4 className="text-xs font-bold uppercase tracking-wider text-white">
              {isAr ? "قانوني" : "Legal"}
            </h4>
            <ul className="space-y-2.5 text-xs sm:text-sm">
              <li>
                <Link href="/privacy" className="inline-flex items-center gap-2 hover:text-cyan-300 transition-colors">
                  <ShieldCheck className="w-3.5 h-3.5 text-cyan-400/80" />
                  <span>{isAr ? "سياسة الخصوصية" : "Privacy Policy"}</span>
                </Link>
              </li>
              <li>
                <Link href="/terms" className="inline-flex items-center gap-2 hover:text-purple-300 transition-colors">
                  <FileText className="w-3.5 h-3.5 text-purple-400/80" />
                  <span>{isAr ? "شروط الخدمة" : "Terms of Service"}</span>
                </Link>
              </li>
            </ul>
          </div>
        </div>

        {/* Bottom Copyright & Compliance Bar */}
        <div className="pt-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs">
          <p className="text-gray-400 text-center sm:text-start">
            © {year} Hyalos Glassware - QuazLink. {t.allSystemsOperational}
          </p>

          <div className="flex flex-wrap items-center justify-center gap-4 text-gray-500">
            <Link href="/privacy" className="hover:text-cyan-300 transition-colors">
              {isAr ? "سياسة الخصوصية" : "Privacy Policy"}
            </Link>
            <span className="text-white/15">•</span>
            <Link href="/terms" className="hover:text-purple-300 transition-colors">
              {isAr ? "شروط الخدمة" : "Terms of Service"}
            </Link>
            <span className="text-white/15">•</span>
            <Link href="/contact" className="hover:text-amber-300 transition-colors">
              {isAr ? "الدعم الفني" : "Contact"}
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
