"use client";

import * as React from "react";
import { MailCheck, ArrowRight, RefreshCw, ArrowLeft } from "lucide-react";
import { verifyEmail, resendVerification } from "@/lib/api";

interface VerifyEmailFormProps {
  email: string;
  initialMessage?: string | null;
  onBack?: () => void;
}

export function VerifyEmailForm({ email, initialMessage, onBack }: VerifyEmailFormProps) {
  const [code, setCode] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [statusMsg, setStatusMsg] = React.useState<string | null>(initialMessage || null);
  const [pending, setPending] = React.useState(false);
  const [resending, setResending] = React.useState(false);
  const [cooldown, setCooldown] = React.useState(60);

  React.useEffect(() => {
    if (cooldown <= 0) return;
    const t = setInterval(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearInterval(t);
  }, [cooldown]);

  async function handleVerify(e: React.FormEvent) {
    e.preventDefault();
    const clean = code.replace(/\D/g, "").trim();
    if (clean.length !== 6) {
      setError("Please enter the 6-digit verification code / يرجى إدخال الكود المكون من 6 أرقام.");
      return;
    }
    setError(null);
    setStatusMsg(null);
    setPending(true);
    try {
      await verifyEmail({ email, code: clean });
      window.location.href = "/dashboard";
    } catch (err: any) {
      setError(err.message || "Verification failed");
      setPending(false);
    }
  }

  async function handleResend() {
    if (cooldown > 0 || resending) return;
    setError(null);
    setResending(true);
    try {
      const res = await resendVerification(email);
      setStatusMsg(res.message || "A new verification code has been sent to your email.");
      setCooldown(60);
    } catch (err: any) {
      setError(err.message || "Failed to resend code");
    } finally {
      setResending(false);
    }
  }

  return (
    <div className="flex flex-col space-y-6">
      <div className="flex flex-col items-center text-center space-y-2.5">
        <div className="w-14 h-14 rounded-2xl bg-cyan-500/15 border border-cyan-500/35 flex items-center justify-center shadow-[0_0_25px_rgba(34,211,238,0.2)]">
          <MailCheck className="w-7 h-7 text-cyan-400" />
        </div>
        <h1 className="text-2xl font-bold tracking-tight text-white">
          Verify your email
        </h1>
        <p className="text-xs sm:text-sm text-gray-400 leading-relaxed">
          We sent a 6-digit verification code to{" "}
          <span className="text-cyan-300 font-mono font-semibold">{email}</span>
          <br />
          <span className="text-[12px] text-gray-500">
            أرسلنا كود تحقق من 6 أرقام على بريدك الإلكتروني (تحقق من الـ Spam أيضاً)
          </span>
        </p>
      </div>

      <form onSubmit={handleVerify} className="flex flex-col space-y-4">
        <div className="space-y-2">
          <label htmlFor="otp-code" className="text-xs font-medium text-gray-300 block text-center">
            6-Digit Verification Code
          </label>
          <input
            id="otp-code"
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            required
            autoFocus
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
            placeholder="000000"
            className="w-full px-4 py-4 rounded-xl bg-black/50 border border-cyan-500/30 text-center text-2xl font-mono font-bold tracking-[0.55em] text-cyan-300 placeholder:text-gray-600 focus:outline-none focus:ring-2 focus:ring-cyan-400 transition-all"
          />
        </div>

        {statusMsg && (
          <p className="text-xs text-emerald-400 text-center bg-emerald-500/10 border border-emerald-500/20 rounded-xl px-3 py-2">
            {statusMsg}
          </p>
        )}

        {error && (
          <p className="text-xs text-red-400 text-center bg-red-500/10 border border-red-500/20 rounded-xl px-3 py-2" role="alert">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={pending || code.length !== 6}
          className="w-full flex items-center justify-center space-x-2 px-4 py-3 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 text-black font-bold hover:shadow-[0_0_20px_rgba(34,211,238,0.4)] transition-all disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
        >
          <span>{pending ? "Verifying…" : "Verify & Continue"}</span>
          {!pending && <ArrowRight className="w-4 h-4" />}
        </button>
      </form>

      <div className="flex items-center justify-between text-xs pt-1">
        {onBack ? (
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-gray-400 hover:text-white transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back</span>
          </button>
        ) : (
          <span />
        )}

        <button
          type="button"
          onClick={handleResend}
          disabled={cooldown > 0 || resending}
          className="inline-flex items-center gap-1.5 text-cyan-400 hover:text-cyan-300 disabled:text-gray-500 disabled:cursor-not-allowed transition-colors cursor-pointer font-medium"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${resending ? "animate-spin" : ""}`} />
          <span>{cooldown > 0 ? `Resend in ${cooldown}s` : resending ? "Sending…" : "Resend code"}</span>
        </button>
      </div>
    </div>
  );
}
