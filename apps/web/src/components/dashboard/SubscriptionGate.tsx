"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Lock, Sparkles, Headphones, ArrowRight, ShieldCheck } from "lucide-react";
import type { AuthUser } from "@/lib/api";
import { useLanguage } from "@/context/LanguageContext";

const SUBSCRIPTION_REQUIRED_PREFIXES = [
  "/compose",
  "/workflows",
  "/accounts",
  "/catalogs",
  "/integrations",
  "/runs",
];

export function hasUserSubscription(user: AuthUser): boolean {
  if (user.role === "admin" || user.email.toLowerCase() === "hadisalah07@gmail.com") return true;
  if (user.hasActiveSubscription) return true;
  if (user.hasEnterpriseCloud) return true;
  const plan = (user.subscriptionPlan || "free").toLowerCase();
  if (
    ["starter", "business_pro", "enterprise_cloud", "enterprise", "cloud", "saas_subscription"].includes(plan)
  ) {
    if (!user.subscriptionExpiresAt) return true;
    return new Date(user.subscriptionExpiresAt).getTime() >= Date.now();
  }
  return false;
}

export function SubscriptionGate({
  user,
  children,
}: {
  user: AuthUser;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const { isAr } = useLanguage();

  const isProtectedRoute = SUBSCRIPTION_REQUIRED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );

  if (!isProtectedRoute || hasUserSubscription(user)) {
    return <>{children}</>;
  }

  return (
    <div className="max-w-2xl mx-auto py-16 px-4">
      <div className="relative overflow-hidden rounded-3xl border border-amber-500/30 bg-gradient-to-b from-amber-500/10 via-[var(--color-quaz-bg)] to-black/60 p-8 md:p-10 text-center shadow-2xl space-y-6">
        <div className="mx-auto w-16 h-16 rounded-2xl bg-amber-500/15 border border-amber-500/40 flex items-center justify-center shadow-[0_0_30px_rgba(245,158,11,0.2)]">
          <Lock className="w-8 h-8 text-amber-400" />
        </div>

        <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs font-mono font-bold">
          <Sparkles className="w-3.5 h-3.5" />
          <span>{isAr ? "مطلوب اشتراك فعّال" : "ACTIVE SUBSCRIPTION REQUIRED"}</span>
        </div>

        <div className="space-y-2.5">
          <h2 className="text-2xl md:text-3xl font-extrabold text-white">
            {isAr
              ? "هذه الخدمة متاحة للمشتركين فقط"
              : "Subscription Required to Unlock Automation"}
          </h2>
          <p className="text-sm text-gray-300 leading-relaxed max-w-lg mx-auto">
            {isAr
              ? "خدمات الأتمتة (Automation Runner، صانع المنشورات Compose، سير العمل Workflows، الكتالوجات، الفواتير والواتساب، وتوليد الإعلانات بالذكاء الاصطناعي) تتطلب اشتراكاً مفعّلاً على حسابك."
              : "QuazLink Automation services (Desktop Runner, Compose, Workflows, Product Catalogs, WhatsApp Integrations, and AI Copywriting) require an active subscription plan on your account."}
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-gray-300 bg-black/30 border border-white/10 rounded-2xl p-4 text-start">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-400 flex-shrink-0" />
            <span>{isAr ? "ربط وتشغيل Automation Runner" : "Desktop Automation Runner pairing"}</span>
          </div>
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-400 flex-shrink-0" />
            <span>{isAr ? "صانع المنشورات والذكاء الاصطناعي" : "Compose & AI Ad Copywriting"}</span>
          </div>
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-400 flex-shrink-0" />
            <span>{isAr ? "سير العمل المؤتمت والجدولة" : "Automated Workflows & Scheduling"}</span>
          </div>
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-400 flex-shrink-0" />
            <span>{isAr ? "إرسال الفواتير عبر واتساب" : "WhatsApp Invoice Automation"}</span>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
          <Link
            href="/pricing"
            className="w-full sm:w-auto px-6 py-3 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 text-black font-bold text-sm hover:shadow-[0_0_25px_rgba(34,211,238,0.45)] transition-all flex items-center justify-center gap-2"
          >
            <span>{isAr ? "عرض الباقات والأسعار" : "View Plans & Pricing"}</span>
            <ArrowRight className={`w-4 h-4 ${isAr ? "rotate-180" : ""}`} />
          </Link>
          <Link
            href="/contact"
            className="w-full sm:w-auto px-6 py-3 rounded-xl bg-white/10 hover:bg-white/15 border border-white/10 text-white font-semibold text-sm transition-all flex items-center justify-center gap-2"
          >
            <Headphones className="w-4 h-4 text-cyan-400" />
            <span>{isAr ? "تواصل لتفعيل الاشتراك" : "Contact Sales to Activate"}</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
