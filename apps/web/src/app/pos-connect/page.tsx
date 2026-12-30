"use client";

import React, { useEffect, useState } from "react";

function getSafeCallback(raw: string | null): string | null {
  if (!raw) return null;
  try {
    const u = new URL(raw);
    if (
      u.protocol === "http:" &&
      (u.hostname === "127.0.0.1" || u.hostname === "localhost") &&
      u.pathname === "/api/automation/oauth-callback"
    ) {
      return u.toString();
    }
  } catch {}
  return null;
}

export default function PosConnectPage() {
  const [status, setStatus] = useState<
    "loading" | "login_required" | "subscription_required" | "ready" | "redirecting" | "invalid"
  >("loading");
  const [email, setEmail] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [callbackUrl, setCallbackUrl] = useState("");
  const [stateToken, setStateToken] = useState("");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const cb = getSafeCallback(params.get("callback"));
    const st = (params.get("state") || "").trim();

    if (!cb || !st) {
      setStatus("invalid");
      setErrorMsg("رابط الربط غير صالح أو غير مكتمل. يرجى الضغط على زر الربط من داخل برنامج QuazLink POS.");
      return;
    }

    setCallbackUrl(cb);
    setStateToken(st);

    (async () => {
      try {
        const meRes = await fetch("https://api.quazlink.site/api/auth/me", {
          credentials: "include",
        });
        if (!meRes.ok) {
          setStatus("login_required");
          return;
        }
        const me = await meRes.json();
        const userEmail = me?.user?.email || me?.email || "";
        if (!userEmail) {
          setStatus("login_required");
          return;
        }
        setEmail(userEmail);

        // Fetch permanent API Key (strictly guarded by requireAuth + requireSubscription)
        const res = await fetch("https://api.quazlink.site/api/integrations/config", {
          credentials: "include",
        });

        if (res.status === 401) {
          setStatus("login_required");
          return;
        }
        if (res.status === 403) {
          const data = await res.json().catch(() => ({}));
          setErrorMsg(
            data?.error ||
              "هذا الحساب لا يملك اشتراك أتمتة فعّال حالياً. يرجى الترقية أو التجديد ثم المحاولة مرة أخرى."
          );
          setStatus("subscription_required");
          return;
        }
        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          setErrorMsg(data?.error || "تعذر التحقق من بيانات الربط.");
          setStatus("invalid");
          return;
        }

        const data = await res.json();
        if (!data?.apiKey) {
          setErrorMsg("لم يتم العثور على مفتاح الربط للحساب.");
          setStatus("invalid");
          return;
        }

        setApiKey(String(data.apiKey));
        setStatus("ready");
      } catch {
        setStatus("login_required");
      }
    })();
  }, []);

  const handleAuthorize = () => {
    if (!callbackUrl || !stateToken || !apiKey) return;
    setStatus("redirecting");
    const target = new URL(callbackUrl);
    target.searchParams.set("state", stateToken);
    target.searchParams.set("apiKey", apiKey);
    target.searchParams.set("email", email);
    window.location.href = target.toString();
  };

  const handleGoToLogin = () => {
    const nextUrl = `${window.location.pathname}${window.location.search}`;
    window.location.href = `/login?redirect=${encodeURIComponent(nextUrl)}`;
  };

  return (
    <div
      dir="rtl"
      className="min-h-screen flex items-center justify-center p-4"
      style={{
        background:
          "radial-gradient(circle at 20% 20%, rgba(16,185,129,0.16), transparent 45%), radial-gradient(circle at 80% 80%, rgba(6,182,212,0.16), transparent 45%), #060b14",
        color: "#f8fafc",
      }}
    >
      <div
        className="w-full max-w-md rounded-2xl p-6 space-y-5 text-center"
        style={{
          background: "rgba(15, 23, 42, 0.9)",
          border: "1px solid rgba(16, 185, 129, 0.35)",
          boxShadow: "0 24px 70px rgba(0,0,0,0.6)",
          backdropFilter: "blur(14px)",
        }}
      >
        <div className="flex flex-col items-center gap-2">
          <div className="w-14 h-14 rounded-2xl bg-emerald-500/15 border border-emerald-400/40 flex items-center justify-center text-2xl">
            ⚡
          </div>
          <h1 className="text-xl font-black text-white">ربط برنامج QuazLink POS</h1>
          <p className="text-xs text-slate-400">
            تسجيل الدخول الآمن وتفعيل الأتمتة السحابية تلقائياً
          </p>
        </div>

        {status === "loading" && (
          <div className="py-6 text-sm text-cyan-300 font-semibold">
            ⏳ جاري التحقق من جلسة الدخول والاشتراك...
          </div>
        )}

        {status === "login_required" && (
          <div className="space-y-4">
            <div className="rounded-xl p-3 text-sm bg-amber-500/10 border border-amber-400/30 text-amber-200">
              يرجى تسجيل الدخول إلى حسابك في منصة QuazLink أولاً لإتمام الربط تلقائياً.
            </div>
            <button
              type="button"
              onClick={handleGoToLogin}
              className="w-full py-3 rounded-xl font-extrabold text-slate-950 cursor-pointer"
              style={{ background: "linear-gradient(135deg, #10b981, #06b6d4)" }}
            >
              🔑 تسجيل الدخول في QuazLink
            </button>
          </div>
        )}

        {status === "subscription_required" && (
          <div className="space-y-4">
            <div className="rounded-xl p-3 text-sm bg-red-500/10 border border-red-400/35 text-red-200">
              {errorMsg}
            </div>
            <a
              href="/pricing"
              className="block w-full py-3 rounded-xl font-extrabold text-slate-950"
              style={{ background: "linear-gradient(135deg, #f59e0b, #fbbf24)" }}
            >
              🚀 ترقية الاشتراك لتفعيل الأتمتة
            </a>
          </div>
        )}

        {status === "ready" && (
          <div className="space-y-4">
            <div className="rounded-xl p-3.5 text-sm bg-emerald-500/10 border border-emerald-400/35 text-emerald-100">
              <div className="text-xs text-emerald-300 mb-1">تم التحقق من اشتراكك النشط ✅</div>
              <div className="font-bold font-mono">{email}</div>
            </div>
            <p className="text-xs text-slate-400 leading-relaxed">
              بالضغط على موافقة سيتم ربط برنامج الكاشير بحسابك تلقائياً لتفعيل إرسال الفواتير وتقارير الخزنة عبر واتساب.
            </p>
            <button
              type="button"
              onClick={handleAuthorize}
              className="w-full py-3 rounded-xl font-extrabold text-slate-950 cursor-pointer"
              style={{ background: "linear-gradient(135deg, #10b981, #06b6d4)" }}
            >
              ✅ موافقة وربط البرنامج الآن
            </button>
          </div>
        )}

        {status === "redirecting" && (
          <div className="py-6 text-sm text-emerald-300 font-bold">
            🔄 جاري تحويلك وإتمام الربط مع برنامج QuazLink POS...
          </div>
        )}

        {status === "invalid" && (
          <div className="rounded-xl p-3 text-sm bg-red-500/10 border border-red-400/35 text-red-200">
            {errorMsg}
          </div>
        )}
      </div>
    </div>
  );
}
