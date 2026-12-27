"use client";

import * as React from "react";
import Link from "next/link";
import {
  FileText,
  ArrowLeft,
  ArrowRight,
  Building2,
  Clock,
  Layers,
  UserCheck,
  ShieldAlert,
  Globe,
  Cpu,
  Copyright,
  CreditCard,
  Scale,
  Mail,
  ShieldCheck,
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

export default function TermsOfServicePage() {
  const { isAr } = useLanguage();
  const lastUpdated = isAr ? "20 ديسمبر 2026" : "December 20, 2026";

  const sections: SectionItem[] = isAr
    ? [
        {
          id: "acceptance",
          icon: <Building2 className="w-4 h-4 text-purple-400" />,
          title: "1. قبول الشروط والجهة المتعاقدة",
          paragraphs: [
            "تشكل شروط الخدمة هذه اتفاقية قانونية ملزمة بينك وبين شركة Hyalos Glassware، المالك والمشغّل القانوني لمنصة QuazLink Platform (https://app.quazlink.site) وكافة التطبيقات والخدمات المرتبطة بها.",
            "بوصولك إلى المنصة أو إنشاء حساب أو تثبيت أي تطبيق تابع لها، فإنك توافق على الالتزام بهذه الشروط وبسياسة الخصوصية الخاصة بنا.",
          ],
        },
        {
          id: "services",
          icon: <Layers className="w-4 h-4 text-cyan-400" />,
          title: "2. نطاق الخدمات",
          paragraphs: ["توفر Hyalos Glassware عبر QuazLink Platform مجموعة من حلول البرمجيات والأتمتة، تشمل:"],
          bullets: [
            "منصة الأتمتة السحابية ولوحة التحكم وواجهات البرمجة (APIs) والمهام المجدولة.",
            "تطبيق سطح المكتب (QuazLink Desktop Runner) لتنفيذ المهام على أجهزة المستخدم.",
            "نظام نقاط البيع والمخازن (QuazLink POS & ERP) بنسخ سطح المكتب والويب.",
            "تطبيق ومنظومة QuazHome TV للربط والتحكم الذكي عبر التلفزيون.",
          ],
        },
        {
          id: "accounts",
          icon: <UserCheck className="w-4 h-4 text-emerald-400" />,
          title: "3. الحسابات وأمان بيانات الدخول",
          paragraphs: [
            "أنت مسؤول عن سرية بيانات تسجيل الدخول الخاصة بحسابك وعن جميع الأنشطة التي تتم من خلاله. يجب عليك إخطارنا فوراً في حال الاشتباه بأي استخدام غير مصرح به لحسابك.",
          ],
        },
        {
          id: "acceptable-use",
          icon: <ShieldAlert className="w-4 h-4 text-amber-400" />,
          title: "4. الاستخدام المقبول والالتزام القانوني",
          paragraphs: ["تتعهد باستخدام خدمات Hyalos Glassware - QuazLink لأغراض مشروعة فقط، ويُحظر ما يلي:"],
          bullets: [
            "مخالفة القوانين المعمول بها أو انتهاك سياسات المنصات والخدمات الخارجية المرتبطة.",
            "محاولة اختراق المنصة أو تجاوز أنظمة الأمان أو الصلاحيات أو الهندسة العكسية غير المصرح بها.",
            "إرسال رسائل غير مرغوب فيها (Spam) أو محتوى ضار أو مسيء أو احتيالي.",
            "استغلال الخوادم أو واجهات البرمجة بشكل يضر بأداء الخدمة أو المستخدمين الآخرين.",
          ],
        },
        {
          id: "third-party",
          icon: <Globe className="w-4 h-4 text-blue-400" />,
          title: "5. التكاملات وخدمات الأطراف الثالثة",
          paragraphs: [
            "قد تتكامل المنصة مع خدمات أطراف ثالثة مثل Google OAuth وخدمات المراسلة وأنظمة الضرائب أو المنزل الذكي. يخضع استخدامك لتلك الخدمات لشروط وسياسات الخصوصية الخاصة بكل مزوّد، ولا تتحمل Hyalos Glassware مسؤولية التوقفات أو التغييرات الناتجة عن تلك الأطراف.",
          ],
        },
        {
          id: "updates",
          icon: <Cpu className="w-4 h-4 text-cyan-300" />,
          title: "6. التراخيص والتحديثات التلقائية",
          paragraphs: [
            "تمنحك Hyalos Glassware ترخيصاً محدوداً وغير حصري وغير قابل للتحويل لاستخدام التطبيقات وفق خطتك أو صلاحيات حسابك. قد تقوم تطبيقات سطح المكتب والهاتف والتلفزيون بتنزيل وتثبيت تحديثات أمنية أو تحسينات تلقائياً لضمان استقرار الخدمة وأمانها.",
          ],
        },
        {
          id: "ip",
          icon: <Copyright className="w-4 h-4 text-purple-400" />,
          title: "7. الملكية الفكرية",
          paragraphs: [
            "جميع الحقوق والعلامات التجارية والأكواد المصدرية والتصاميم والواجهات والمحتوى الخاص بمنصة QuazLink Platform مملوكة حصرياً لشركة Hyalos Glassware أو المرخصين لها، ومحمية بموجب قوانين حقوق الملكية الفكرية.",
          ],
        },
        {
          id: "billing",
          icon: <CreditCard className="w-4 h-4 text-emerald-400" />,
          title: "8. الاشتراكات والتعليق والإنهاء",
          paragraphs: [
            "تخضع الباقات المدفوعة وتراخيص POS/ERP للأسعار والشروط المعلنة في صفحة الأسعار (/pricing) أو العقود المعتمدة. تحتفظ Hyalos Glassware بحق تعليق أو إنهاء الوصول إلى الحسابات التي تخالف هذه الشروط أو تعرض أمان المنصة للخطر.",
          ],
        },
        {
          id: "liability",
          icon: <Scale className="w-4 h-4 text-gray-300" />,
          title: "9. إخلاء المسؤولية وحدودها",
          paragraphs: [
            "تُقدَّم الخدمات «كما هي» و«حسب التوفر» دون ضمانات صريحة أو ضمنية بأنها ستكون خالية تماماً من الانقطاع أو الأخطاء في جميع الأوقات. إلى أقصى حد يسمح به القانون، لا تتحمل Hyalos Glassware مسؤولية أي أضرار غير مباشرة أو خسائر ناتجة عن سوء الاستخدام أو انقطاع الإنترنت أو خدمات الأطراف الثالثة.",
          ],
        },
        {
          id: "changes",
          icon: <Mail className="w-4 h-4 text-cyan-400" />,
          title: "10. التعديلات والتواصل",
          paragraphs: [
            "قد نقوم بتحديث شروط الخدمة هذه من وقت لآخر، ويُعد استمرارك في استخدام المنصة بعد نشر التعديلات موافقة عليها. لأي استفسارات قانونية أو تجارية تخص Hyalos Glassware - QuazLink، يرجى التواصل معنا عبر بوابة الدعم:",
          ],
        },
      ]
    : [
        {
          id: "acceptance",
          icon: <Building2 className="w-4 h-4 text-purple-400" />,
          title: "1. Acceptance of Terms & Legal Entity",
          paragraphs: [
            "These Terms of Service form a binding legal agreement between you and Hyalos Glassware, the legal owner and operator of QuazLink Platform (https://app.quazlink.site) and all associated applications and services.",
            "By accessing the platform, creating an account, or installing any companion software, you agree to be bound by these Terms and our Privacy Policy.",
          ],
        },
        {
          id: "services",
          icon: <Layers className="w-4 h-4 text-cyan-400" />,
          title: "2. Description of Services",
          paragraphs: ["Through QuazLink Platform, Hyalos Glassware provides software and automation services including:"],
          bullets: [
            "Cloud workflow automation, dashboard console, APIs, and scheduling infrastructure.",
            "QuazLink Desktop Runner for executing authorized automations on user devices.",
            "QuazLink POS & Warehouse ERP desktop and web applications.",
            "QuazHome TV companion app and smart home integration tooling.",
          ],
        },
        {
          id: "accounts",
          icon: <UserCheck className="w-4 h-4 text-emerald-400" />,
          title: "3. Account Security & Responsibilities",
          paragraphs: [
            "You are responsible for maintaining the confidentiality of your login credentials and for all activities occurring under your account. You agree to notify us promptly if you suspect unauthorized access.",
          ],
        },
        {
          id: "acceptable-use",
          icon: <ShieldAlert className="w-4 h-4 text-amber-400" />,
          title: "4. Acceptable Use",
          paragraphs: ["You agree to use Hyalos Glassware - QuazLink services solely for lawful purposes. You must not:"],
          bullets: [
            "Violate any applicable laws or the policies of connected third-party platforms.",
            "Attempt to bypass authentication, security controls, licensing checks, or system boundaries.",
            "Transmit spam, malware, fraudulent content, or abusive communications.",
            "Disrupt, overload, or degrade platform infrastructure or other users' services.",
          ],
        },
        {
          id: "third-party",
          icon: <Globe className="w-4 h-4 text-blue-400" />,
          title: "5. Third-Party Services & Integrations",
          paragraphs: [
            "QuazLink integrates with third-party platforms such as Google OAuth, messaging services, tax authorities, and smart home hubs. Your use of third-party services is governed by their respective terms and policies, and Hyalos Glassware is not liable for outages or policy changes caused by those providers.",
          ],
        },
        {
          id: "updates",
          icon: <Cpu className="w-4 h-4 text-cyan-300" />,
          title: "6. Software Licenses & Automatic Updates",
          paragraphs: [
            "Hyalos Glassware grants you a limited, non-exclusive, non-transferable license to use our applications in accordance with your account permissions or purchased license. Companion desktop and TV clients may automatically download and install security patches and updates to maintain stability.",
          ],
        },
        {
          id: "ip",
          icon: <Copyright className="w-4 h-4 text-purple-400" />,
          title: "7. Intellectual Property",
          paragraphs: [
            "All software, source code, designs, trademarks, documentation, and branding associated with QuazLink Platform are the exclusive property of Hyalos Glassware or its licensors and are protected by applicable intellectual property laws.",
          ],
        },
        {
          id: "billing",
          icon: <CreditCard className="w-4 h-4 text-emerald-400" />,
          title: "8. Subscriptions, Suspension & Termination",
          paragraphs: [
            "Paid plans and POS/ERP licenses are governed by the terms published on /pricing or agreed service orders. Hyalos Glassware reserves the right to suspend or terminate accounts that violate these Terms or threaten platform security.",
          ],
        },
        {
          id: "liability",
          icon: <Scale className="w-4 h-4 text-gray-300" />,
          title: "9. Disclaimer & Limitation of Liability",
          paragraphs: [
            "Services are provided on an \"as is\" and \"as available\" basis without warranties of uninterrupted or error-free operation. To the maximum extent permitted by law, Hyalos Glassware shall not be liable for indirect, incidental, or consequential damages arising from misuse, network outages, or third-party service failures.",
          ],
        },
        {
          id: "changes",
          icon: <Mail className="w-4 h-4 text-cyan-400" />,
          title: "10. Modifications & Contact",
          paragraphs: [
            "Hyalos Glassware may update these Terms from time to time. Continued use of QuazLink Platform after updates are posted constitutes acceptance of the revised Terms. For inquiries, please reach out through our official support portal:",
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
              href="/privacy"
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-medium text-gray-300 hover:text-white transition-colors"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-cyan-400" />
              <span>{isAr ? "سياسة الخصوصية" : "Privacy Policy"}</span>
            </Link>
            <LanguageSwitcher variant="nav" />
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="relative z-10 flex-1 max-w-7xl w-full mx-auto px-5 sm:px-6 lg:px-8 py-12 sm:py-16">
        {/* Hero Banner */}
        <div className="mb-10 sm:mb-12 p-7 sm:p-10 rounded-3xl bg-gradient-to-br from-purple-500/10 via-[#0B1020]/90 to-cyan-500/10 border border-white/10 backdrop-blur-xl">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-purple-500/15 border border-purple-500/30 text-purple-300 text-xs font-semibold mb-4">
            <FileText className="w-3.5 h-3.5" />
            <span>{isAr ? "الشروط والأحكام القانونية" : "Legal Terms & Conditions"}</span>
          </div>

          <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-white mb-4">
            {isAr ? "شروط الخدمة" : "Terms of Service"}
          </h1>

          <p className="text-sm sm:text-base text-gray-300 max-w-3xl leading-relaxed mb-5">
            {isAr
              ? "تنظم هذه الشروط استخدامك لمنصة QuazLink Platform وكافة منتجاتها البرمجية المملوكة والمُدارة قانونياً بواسطة Hyalos Glassware."
              : "These terms govern your access to and use of QuazLink Platform and all software products legally owned and operated by Hyalos Glassware."}
          </p>

          <div className="flex flex-wrap items-center gap-4 text-xs font-mono text-gray-400">
            <span className="inline-flex items-center gap-1.5">
              <Building2 className="w-3.5 h-3.5 text-purple-400" />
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
              {isAr ? "محتويات الشروط" : "On This Page"}
            </h2>
            <nav className="space-y-2">
              {sections.map((sec) => (
                <a
                  key={sec.id}
                  href={`#${sec.id}`}
                  className="block text-xs text-gray-400 hover:text-purple-300 py-1 transition-colors"
                >
                  {sec.title}
                </a>
              ))}
            </nav>
          </aside>

          {/* Terms Sections */}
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
                        <span className="mt-2 w-1.5 h-1.5 rounded-full bg-purple-400 shrink-0" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                )}

                {sec.id === "changes" && (
                  <div className="pt-2 flex flex-wrap items-center gap-3">
                    <Link
                      href="/contact"
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-purple-500/20 hover:bg-purple-500/30 border border-purple-500/40 text-purple-200 text-xs sm:text-sm font-semibold transition-colors"
                    >
                      <Mail className="w-4 h-4" />
                      <span>{isAr ? "فتح صفحة التواصل والدعم" : "Open Contact & Support Portal"}</span>
                    </Link>
                    <Link
                      href="/privacy"
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-gray-200 text-xs sm:text-sm font-semibold transition-colors"
                    >
                      <ShieldCheck className="w-4 h-4 text-cyan-400" />
                      <span>{isAr ? "مراجعة سياسة الخصوصية" : "View Privacy Policy"}</span>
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
