"use client";

import * as React from "react";
import Link from "next/link";
import { GlassCard } from "@/components/effects/GlassCard";
import { ArrowLeft, Mail, CheckCircle2 } from "lucide-react";
import { forgotPassword } from "@/lib/api";

export default function ForgotPasswordPage() {
  const [email, setEmail] = React.useState("");
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [sentMessage, setSentMessage] = React.useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setPending(true);
    try {
      const res = await forgotPassword(email.trim().toLowerCase());
      setSentMessage(
        res.message ||
          "If an account with that email exists, we sent a password reset link. Please check your inbox."
      );
    } catch (err: any) {
      setError(err.message || "Could not send reset email. Please try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="w-full animate-fade-in">
      <GlassCard className="flex flex-col p-8 space-y-6 bg-gradient-to-br from-white/[0.06] via-transparent to-white/[0.02] backdrop-blur-none border-white/25 shadow-[0_16px_48px_rgba(0,0,0,0.45),inset_0_1px_1px_rgba(255,255,255,0.35),inset_0_-1px_1px_rgba(255,255,255,0.08)]">
        <div className="flex flex-col space-y-2 text-center mb-2">
          <div className="mx-auto mb-1 flex h-12 w-12 items-center justify-center rounded-2xl border border-cyan-400/30 bg-cyan-500/10 text-cyan-300">
            {sentMessage ? <CheckCircle2 className="h-6 w-6 text-emerald-400" /> : <Mail className="h-6 w-6" />}
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-white">
            {sentMessage ? "Check Your Email" : "Forgot Password?"}
          </h1>
          <p className="text-sm text-gray-300/80">
            {sentMessage
              ? sentMessage
              : "Enter your email address and we'll send you a secure reset link."}
          </p>
        </div>

        {!sentMessage ? (
          <form className="flex flex-col space-y-4" onSubmit={handleSubmit}>
            <div className="space-y-2">
              <label htmlFor="reset-email" className="text-sm font-medium text-gray-300">
                Email address
              </label>
              <input
                id="reset-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="agent@quazlink.com"
                className="w-full px-4 py-3 rounded-xl bg-white/[0.03] border border-white/20 text-white placeholder:text-gray-300/60 focus:outline-none focus:ring-2 focus:ring-[var(--color-quaz-cyan)] focus:bg-white/[0.07] transition-all"
              />
            </div>

            {error && (
              <p className="text-sm text-red-400" role="alert">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={pending}
              className="w-full flex items-center justify-center space-x-2 px-4 py-3 mt-2 rounded-xl bg-white text-black font-semibold hover:bg-gray-200 transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
            >
              <span>{pending ? "Sending…" : "Send Reset Link"}</span>
            </button>
          </form>
        ) : (
          <div className="space-y-3 text-center">
            <p className="text-xs text-gray-400">
              Didn&apos;t receive it? Check your spam folder or try again in a minute.
            </p>
            <button
              type="button"
              onClick={() => setSentMessage(null)}
              className="w-full px-4 py-2.5 rounded-xl bg-white/[0.04] border border-white/20 text-sm font-medium text-white hover:bg-white/[0.1] transition-colors"
            >
              Try another email
            </button>
          </div>
        )}

        <div className="pt-2 text-center">
          <Link
            href="/login"
            className="inline-flex items-center gap-1.5 text-sm text-[var(--color-quaz-cyan)] hover:underline"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Sign In</span>
          </Link>
        </div>
      </GlassCard>
    </div>
  );
}
