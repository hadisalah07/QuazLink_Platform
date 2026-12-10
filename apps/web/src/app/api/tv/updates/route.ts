import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export const TV_LATEST_VERSION = "1.2.21";
export const TV_MIN_REQUIRED_VERSION = "1.0.0";
export const TV_RELEASE_DATE = "2026-12-10";
export const TV_RELEASE_NOTES = `• عرض سطر ترجمة واحد ثابت ومباشر أسفل الشاشة مع تلاشي ناعم في مكانه بدون رفع سطر قديم للأعلى.
• إصلاح تداخل أسطر الترجمة وإرجاع حركة الانزلاق السينمائي المتزامنة (720ms) بسلاسة كاملة مع بقاء الظل على مقاس الكلام فقط.
• إرجاع ظل خلفية شفاف ومضبوط على مقاس نص الترجمة فقط (Wrap Content) دون تظليل عرض الشاشة بالكامل.
• إزالة الظل السفلي الداكن من شريط الترجمة السينمائي بالكامل ليظهر النص صافياً تماماً فوق اللعبة.
• خدمة خلفية مستمرة (Foreground Keep-Alive Service) تمنع تجميد Android TV 14 لسيرفر الترجمة الفورية أثناء اللعب على HDMI.
• شريط ترجمة سينمائي موحّد (Cinema Bottom Bar) مدمج في أسفل الشاشة تماماً تحت الترجمة الإنجليزية.
• كروت الأجهزة بنمط الأوبسيديان الداكن ومرآة التلفزيون الحية داخل لوحة التحكم.`;

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const clientVersion = (searchParams.get("currentVersion") || "1.0.0").replace(/^v/i, "").trim();

  const isNewer = compareVersions(TV_LATEST_VERSION, clientVersion) > 0;

  return NextResponse.json({
    success: true,
    hasUpdate: isNewer,
    currentVersion: clientVersion,
    latestVersion: TV_LATEST_VERSION,
    minRequiredVersion: TV_MIN_REQUIRED_VERSION,
    releaseName: `QuazHome TV v${TV_LATEST_VERSION} (Official Edition)`,
    releaseNotes: TV_RELEASE_NOTES,
    downloadUrl: `https://app.quazlink.site/downloads/QuazHomeTV.apk?v=${TV_LATEST_VERSION}`,
    publishedAt: new Date(TV_RELEASE_DATE).toISOString(),
    mandatory: false,
  });
}

function compareVersions(v1: string, v2: string): number {
  const p1 = v1.split(".").map((n) => parseInt(n, 10) || 0);
  const p2 = v2.split(".").map((n) => parseInt(n, 10) || 0);
  const len = Math.max(p1.length, p2.length);
  for (let i = 0; i < len; i++) {
    const n1 = p1[i] ?? 0;
    const n2 = p2[i] ?? 0;
    if (n1 > n2) return 1;
    if (n1 < n2) return -1;
  }
  return 0;
}
