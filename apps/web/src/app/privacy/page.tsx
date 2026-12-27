"use client";

import * as React from "react";
import Link from "next/link";
import {
  ShieldCheck,
  ArrowLeft,
  ArrowRight,
  Lock,
  Database,
  Globe,
  UserCheck,
  Cookie,
  Clock,
  Mail,
  FileText,
  Building2,
} from "lucide-react";
import { Aurora } from "@/components/effects/Aurora";
import { LanguageSwitcher } from "@/components/ui/LanguageSwitcher";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { useLanguage } from "@/context/LanguageContext";

interface SectionItem {
  id: string;
  icon: React.ReactNode;
  title: string;
  paragraphs: string[];
  bullets?: string[];
}

export default function PrivacyPolicyPage() {
  const { isAr } = useLanguage();
  const lastUpdated = isAr ? "20 ديسمبر 2026" : "December 20, 2026";

  const sections: SectionItem[] = isAr
    ? [
        {
          id: "entity",
          icon: <Building2 className="w-4 h-4 text-cyan-400" />,
          title: "1. الجهة القانونية المالكة ونطاق السياسة",
          paragraphs: [
            "تشرح سياسة الخصوصية هذه كيفية قيام شركة Hyalos Glassware، بصفتها المالك والمشغّل القانوني لمنصة QuazLink Platform المتاحة عبر النطاق https://app.quazlink.site والتطبيقات المرتبطة بها (Desktop Runner، QuazLink POS & ERP، QuazHome TV، وواجهات البرمجة APIs)، بجمع بياناتك واستخدامها وحمايتها.",
            "باستخدامك للمنصة أو تسجيل الدخول عبر Google OAuth أو ربط أي خدمة خارجية، فإنك تقر باطلاعك على هذه السياسة وموافقتك على ممارسات معالجة البيانات الموضحة أدناه.",
          ],
        },
        {
          id: "data-collected",
          icon: <Database className="w-4 h-4 text-blue-400" />,
          title: "2. البيانات التي نجمعها",
          paragraphs: ["نقتصر على جمع الحد الأدنى الضروري من البيانات لتشغيل الخدمات بكفاءة وأمان:"],
          bullets: [
            "بيانات الحساب الأساسية: الاسم، عنوان البريد الإلكتروني، ورقم الهاتف عند التسجيل أو التواصل مع الدعم.",
            "بيانات تسجيل الدخول عبر Google (OAuth): الاسم وعنوان البريد الإلكتروني وصورة الملف الشخصي فقط للمصادقة الآمنة وإنشاء حسابك.",
            "بيانات التشغيل والتكاملات: إعدادات مسارات الأتمتة (Workflows)، بيانات اقتران الأجهزة (Desktop Runner / QuazHome TV)، ومعلومات التراخيص الخاصة بأجهزة POS.",
            "السجلات التقنية والأمنية: عنوان IP، نوع المتصفح أو نظام التشغيل، وأوقات الاتصال لأغراض الأمان ومنع إساءة الاستخدام وتحسين الأداء.",
            "رسائل الدعم والتواصل: أي تفاصيل أو مرفقات ترسلها طوعاً عبر صفحة تواصل معنا (/contact).",
          ],
        },
        {
          id: "how-used",
          icon: <Globe className="w-4 h-4 text-emerald-400" />,
          title: "3. كيف نستخدم بياناتك",
          paragraphs: ["تستخدم Hyalos Glassware هذه البيانات حصرياً للأغراض التالية:"],
          bullets: [
            "توفير وتشغيل ميزات منصة QuazLink وأنظمة الأتمتة ونقاط البيع والمخازن (POS & ERP) والتطبيقات المرتبطة.",
            "مصادقة هوية المستخدمين وتأمين الجلسات والوصول المصرح به فقط.",
            "مزامنة التراخيص والتحديثات التلقائية والإشعارات التشغيلية الخاصة بحسابك.",
            "الرد على استفسارات الدعم الفني وطلبات التجديد والمبيعات.",
            "الامتثال للالتزامات القانونية وحماية المنصة ومستخدميها من الاحتيال أو الهجمات.",
          ],
        },
        {
          id: "google-limited-use",
          icon: <ShieldCheck className="w-4 h-4 text-cyan-300" />,
          title: "4. سياسة بيانات مستخدمي Google (Google Limited Use)",
          paragraphs: [
            "يلتزم استخدام ونقل شركة Hyalos Glassware - QuazLink لأي معلومات يتم تلقيها من واجهات Google APIs بسياسة بيانات مستخدمي خدمات Google APIs، بما في ذلك متطلبات الاستخدام المحدود (Limited Use).",
            "نحن لا نستخدم بيانات Google الخاصة بك لعرض إعلانات موجهة، ولا نبيعها أو نؤجرها لأي طرف ثالث، ولا نشاركها مع جهات خارجية إلا بالقدر الضروري لتوفير الميزة التي طلبتها صراحةً أو للامتثال للقانون.",
          ],
        },
        {
          id: "security",
          icon: <Lock className="w-4 h-4 text-purple-400" />,
          title: "5. تخزين البيانات والأمان",
          paragraphs: [
            "تطبق Hyalos Glassware ضوابط أمنية وتقنية مناسبة لحماية بياناتك من الوصول غير المصرح به أو التعديل أو الإفصاح أو الإتلاف، وتشمل:",
          ],
          bullets: [
            "تشفير كافة الاتصالات باستخدام بروتوكول HTTPS / TLS الآمن.",
            "حفظ كلمات المرور باستخدام خوارزميات تجزئة مشفرة (Hashing) وعدم تخزينها كنص صريح.",
            "عزل بيانات نظام الكاشير المحلي (Offline-First POS) على جهاز العميل عبر قواعد بيانات SQLite محلية.",
            "تقييد الوصول للبيانات السحابية على الأنظمة والخدمات المصرح لها فقط.",
          ],
        },
        {
          id: "cookies",
          icon: <Cookie className="w-4 h-4 text-amber-400" />,
          title: "6. ملفات تعريف الارتباط (Cookies) والتخزين المحلي",
          paragraphs: [
            "نستخدم ملفات تعريف ارتباط أساسية وتخزين محلي داخل المتصفح لحفظ حالة تسجيل الدخول (Session Cookie) وتفضيلات اللغة (العربية / الإنجليزية) وإعدادات الواجهة فقط. لا نستخدم ملفات تتبع إعلانية تابعة لأطراف ثالثة.",
          ],
        },
        {
          id: "retention-rights",
          icon: <UserCheck className="w-4 h-4 text-emerald-400" />,
          title: "7. الاحتفاظ بالبيانات وحقوقك",
          paragraphs: [
            "نحتفظ ببياناتك طوال فترة نشاط حسابك أو بالقدر اللازم لتقديم الخدمات والامتثال للمتطلبات القانونية والمحاسبية. يحق لك في أي وقت:",
          ],
          bullets: [
            "طلب الاطلاع على البيانات الشخصية المرتبطة بحسابك أو تصحيحها.",
            "طلب حذف حسابك وبياناتك الشخصية المخزنة على خوادمنا.",
            "إلغاء صلاحية ربط حساب Google في أي وقت عبر إعدادات حساب Google الخاص بك.",
          ],
        },
        {
          id: "contact",
          icon: <Mail className="w-4 h-4 text-cyan-400" />,
          title: "8. التواصل بشأن الخصوصية",
          paragraphs: [
            "إذا كانت لديك أي أسئلة أو طلبات تتعلق بسياسة الخصوصية هذه أو بحذف بياناتك من منصة QuazLink المملوكة لشركة Hyalos Glassware، يمكنك التواصل معنا مباشرة عبر بوابة الدعم الرسمية على الرابط التالي:",
          ],
        },
      ]
    : [
        {
          id: "entity",
          icon: <Building2 className="w-4 h-4 text-cyan-400" />,
          title: "1. Legal Entity & Scope",
          paragraphs: [
            "This Privacy Policy describes how Hyalos Glassware, the legal owner and operator of the QuazLink Platform (https://app.quazlink.site) and its companion applications (Desktop Runner, QuazLink POS & ERP, QuazHome TV, and related APIs), collects, uses, stores, and protects your information.",
            "By accessing QuazLink Platform, signing in with Google OAuth, or connecting third-party integrations, you acknowledge and agree to the data practices described in this policy.",
          ],
        },
        {
          id: "data-collected",
          icon: <Database className="w-4 h-4 text-blue-400" />,
          title: "2. Information We Collect",
          paragraphs: ["We collect only the minimum information required to operate our services securely and reliably:"],
          bullets: [
            "Account Information: Name, email address, and optional phone number provided during registration or support requests.",
            "Google OAuth Profile Data: Basic profile details (name, email address, and profile picture) used solely for secure authentication.",
            "Service & Device Metadata: Workflow configurations, Desktop Runner / QuazHome TV pairing identifiers, and POS license/hardware activation identifiers.",
            "Technical & Security Logs: IP address, browser/OS metadata, and request timestamps used for security monitoring, abuse prevention, and diagnostics.",
            "Support Inquiries: Messages and details you voluntarily submit via our Contact & Support portal (/contact).",
          ],
        },
        {
          id: "how-used",
          icon: <Globe className="w-4 h-4 text-emerald-400" />,
          title: "3. How We Use Information",
          paragraphs: ["Hyalos Glassware uses collected information strictly to:"],
          bullets: [
            "Provide, maintain, and operate QuazLink automation workflows, POS & ERP services, and companion apps.",
            "Authenticate users, secure active sessions, and manage authorized access.",
            "Deliver software updates, device pairing sync, and service-related notifications.",
            "Respond to customer support, licensing, and sales inquiries.",
            "Protect platform integrity and comply with applicable legal obligations.",
          ],
        },
        {
          id: "google-limited-use",
          icon: <ShieldCheck className="w-4 h-4 text-cyan-300" />,
          title: "4. Google API Services User Data Policy (Limited Use)",
          paragraphs: [
            "Hyalos Glassware - QuazLink's use and transfer to any other app of information received from Google APIs will adhere to the Google API Services User Data Policy, including the Limited Use requirements.",
            "We do not sell, rent, or trade Google user data. We do not use Google user data for targeted advertising, credit-worthiness evaluation, or any purpose outside delivering the core platform features explicitly requested by you.",
          ],
        },
        {
          id: "security",
          icon: <Lock className="w-4 h-4 text-purple-400" />,
          title: "5. Data Storage & Security",
          paragraphs: [
            "Hyalos Glassware applies industry-standard technical and organizational safeguards to protect your data against unauthorized access, alteration, or disclosure:",
          ],
          bullets: [
            "All network communications are encrypted in transit using HTTPS / TLS.",
            "Passwords are stored exclusively as cryptographic hashes, never in plaintext.",
            "Offline-first POS retail data remains isolated locally inside client SQLite databases.",
            "Cloud service access is restricted to authenticated and authorized processes only.",
          ],
        },
        {
          id: "cookies",
          icon: <Cookie className="w-4 h-4 text-amber-400" />,
          title: "6. Cookies & Local Storage",
          paragraphs: [
            "We use strictly necessary session cookies and local browser storage solely to maintain authenticated sessions, remember your preferred language (English / Arabic), and preserve interface preferences. We do not deploy third-party advertising trackers.",
          ],
        },
        {
          id: "retention-rights",
          icon: <UserCheck className="w-4 h-4 text-emerald-400" />,
          title: "7. Data Retention & Your Rights",
          paragraphs: [
            "We retain personal data only for as long as your account remains active or as required to fulfill legal, accounting, and security obligations. You may at any time:",
          ],
          bullets: [
            "Request access to or correction of the personal data associated with your account.",
            "Request deletion of your account and associated cloud data.",
            "Revoke Google OAuth access anytime through your Google Account security settings.",
          ],
        },
        {
          id: "contact",
          icon: <Mail className="w-4 h-4 text-cyan-400" />,
          title: "8. Privacy Contact",
          paragraphs: [
            "If you have any questions about this Privacy Policy, data protection practices, or deletion requests regarding QuazLink Platform (operated by Hyalos Glassware), please contact us directly through our official support portal:",
          ],
        },
      ];

  return (
    <div
      dir={isAr ? "rtl" : "ltr"}
      className="relative min-h-screen flex flex-col bg-[#04060D] text-gray-200 overflow-x-hidden"
    >
      <Aurora />

      {/* Top Navigation */}
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#05080F]/85 backdrop-blur-xl">
        <div className="max-w-7xl mx-auto px-5 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <Link
            href="/"
            className="inline-flex items-center gap-2.5 text-sm font-semibold text-white hover:text-cyan-300 transition-colors"
          >
            {isAr ? <ArrowRight className="w-4 h-4 text-cyan-400" /> : <ArrowLeft className="w-4 h-4 text-cyan-400" />}
            <span>QuazLink Platform</span>
          </Link>

          <div className="flex items-center gap-3">
            <Link
              href="/terms"
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-medium text-gray-300 hover:text-white transition-colors"
            >
              <FileText className="w-3.5 h-3.5 text-purple-400" />
              <span>{isAr ? "شروط الخدمة" : "Terms of Service"}</span>
            </Link>
            <LanguageSwitcher variant="nav" />
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="relative z-10 flex-1 max-w-7xl w-full mx-auto px-5 sm:px-6 lg:px-8 py-12 sm:py-16">
        {/* Hero Banner */}
        <div className="mb-10 sm:mb-12 p-7 sm:p-10 rounded-3xl bg-gradient-to-br from-cyan-500/10 via-[#0B1020]/90 to-purple-600/10 border border-white/10 backdrop-blur-xl">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-cyan-500/15 border border-cyan-500/30 text-cyan-300 text-xs font-semibold mb-4">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>{isAr ? "الوثائق القانونية والخصوصية" : "Legal & Privacy Documentation"}</span>
          </div>

          <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-white mb-4">
            {isAr ? "سياسة الخصوصية" : "Privacy Policy"}
          </h1>

          <p className="text-sm sm:text-base text-gray-300 max-w-3xl leading-relaxed mb-5">
            {isAr
              ? "تحكم هذه السياسة حماية ومعالجة البيانات في منصة QuazLink Platform وكافة تطبيقاتها، المملوكة والمُدارة قانونياً بواسطة Hyalos Glassware."
              : "This policy governs data collection, protection, and Google OAuth compliance across QuazLink Platform and all companion services legally owned and operated by Hyalos Glassware."}
          </p>

          <div className="flex flex-wrap items-center gap-4 text-xs font-mono text-gray-400">
            <span className="inline-flex items-center gap-1.5">
              <Building2 className="w-3.5 h-3.5 text-cyan-400" />
              <span>Hyalos Glassware - QuazLink</span>
            </span>
            <span className="text-white/20">•</span>
            <span className="inline-flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-emerald-400" />
              <span>
                {isAr ? "آخر تحديث: " : "Last updated: "}
                {lastUpdated}
              </span>
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Table of Contents */}
          <aside className="hidden lg:block lg:col-span-3 sticky top-24 p-5 rounded-2xl bg-[#090E1A]/80 border border-white/10 backdrop-blur-xl">
            <h2 className="text-xs font-bold uppercase tracking-wider text-gray-400 mb-4">
              {isAr ? "محتويات السياسة" : "On This Page"}
            </h2>
            <nav className="space-y-2">
              {sections.map((sec) => (
                <a
                  key={sec.id}
                  href={`#${sec.id}`}
                  className="block text-xs text-gray-400 hover:text-cyan-300 py-1 transition-colors"
                >
                  {sec.title}
                </a>
              ))}
            </nav>
          </aside>

          {/* Policy Sections */}
          <div className="lg:col-span-9 space-y-5">
            {sections.map((sec) => (
              <section
                key={sec.id}
                id={sec.id}
                className="scroll-mt-24 p-6 sm:p-7 rounded-2xl bg-[#090E1A]/80 border border-white/10 backdrop-blur-xl space-y-3.5"
              >
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-white/5 border border-white/10 flex items-center justify-center shrink-0">
                    {sec.icon}
                  </div>
                  <h2 className="text-lg sm:text-xl font-bold text-white">{sec.title}</h2>
                </div>

                {sec.paragraphs.map((p, idx) => (
                  <p key={idx} className="text-sm text-gray-300 leading-relaxed">
                    {p}
                  </p>
                ))}

                {sec.bullets && (
                  <ul className="space-y-2 pt-1">
                    {sec.bullets.map((item, idx) => (
                      <li key={idx} className="flex items-start gap-2.5 text-sm text-gray-300 leading-relaxed">
                        <span className="mt-2 w-1.5 h-1.5 rounded-full bg-cyan-400 shrink-0" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                )}

                {sec.id === "contact" && (
                  <div className="pt-2 flex flex-wrap items-center gap-3">
                    <Link
                      href="/contact"
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-500/40 text-cyan-200 text-xs sm:text-sm font-semibold transition-colors"
                    >
                      <Mail className="w-4 h-4" />
                      <span>{isAr ? "فتح صفحة التواصل والدعم" : "Open Contact & Support Portal"}</span>
                    </Link>
                    <Link
                      href="/terms"
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-gray-200 text-xs sm:text-sm font-semibold transition-colors"
                    >
                      <FileText className="w-4 h-4 text-purple-400" />
                      <span>{isAr ? "مراجعة شروط الخدمة" : "View Terms of Service"}</span>
                    </Link>
                  </div>
                )}
              </section>
            ))}
          </div>
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
