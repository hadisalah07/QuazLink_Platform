"use client";

import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { GlassCard } from "@/components/effects/GlassCard";
import { ArrowLeft, KeyRound, CheckCircle2 } from "lucide-react";
import { resetPassword } from "@/lib/api";

function ResetPasswordFormInner() {
  const params = useSearchParams();
  const email = params.get("email") || "";
  const token = params.get("token") || "";

  const [password, setPassword] = React.useState("");
  const [confirm, setConfirm] = React.useState("");
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [done, setDone] = React.useState(false);

  const linkInvalid = !email || !token;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }
    if (password !== confirm) {
      setError("Passwords do not match.");
      return;
    }
    setPending(true);
    try {
      await resetPassword({ email, token, password });
      setDone(true);
    } catch (err: any) {
      setError(err.message || "Reset link is invalid or expired.");
    } finally {
      setPending(false);
    }
  }

  return (
    <GlassCard className="flex flex-col p-8 space-y-6 bg-gradient-to-br from-white/[0.06] via-transparent to-white/[0.02] backdrop-blur-none border-white/25 shadow-[0_16px_48px_rgba(0,0,0,0.45),inset_0_1px_1px_rgba(255,255,255,0.35),inset_0_-1px_1px_rgba(255,255,255,0.08)]">
      <div className="flex flex-col space-y-2 text-center mb-2">
        <div className="mx-auto mb-1 flex h-12 w-12 items-center justify-center rounded-2xl border border-cyan-400/30 bg-cyan-500/10 text-cyan-300">
          {done ? <CheckCircle2 className="h-6 w-6 text-emerald-400" /> : <KeyRound className="h-6 w-6" />}
        </div>
        <h1 className="text-2xl font-bold tracking-tight text-white">
          {done ? "Password Updated" : "Set New Password"}
        </h1>
        <p className="text-sm text-gray-300/80">
          {done
            ? "Your password has been reset successfully. You can sign in now."
            : linkInvalid
              ? "This password reset link is incomplete or invalid."
              : `Choose a new password for ${email}`}
        </p>
      </div>

      {done ? (
        <Link
          href="/login"
          className="w-full flex items-center justify-center px-4 py-3 rounded-xl bg-white text-black font-semibold hover:bg-gray-200 transition-colors"
        >
          Go to Sign In →
        </Link>
      ) : linkInvalid ? (
        <Link
          href="/forgot-password"
          className="w-full flex items-center justify-center px-4 py-3 rounded-xl bg-white text-black font-semibold hover:bg-gray-200 transition-colors"
        >
          Request a new reset link
        </Link>
      ) : (
        <form className="flex flex-col space-y-4" onSubmit={handleSubmit}>
          <div className="space-y-2">
            <label htmlFor="new-password" className="text-sm font-medium text-gray-300">
              New password
            </label>
            <input
              id="new-password"
              type="password"
              required
              minLength={8}
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="At least 8 characters"
              className="w-full px-4 py-3 rounded-xl bg-white/[0.03] border border-white/20 text-white placeholder:text-gray-300/60 focus:outline-none focus:ring-2 focus:ring-[var(--color-quaz-cyan)] focus:bg-white/[0.07] transition-all"
            />
          </div>

          <div className="space-y-2">
            <label htmlFor="confirm-password" className="text-sm font-medium text-gray-300">
              Confirm new password
            </label>
            <input
              id="confirm-password"
              type="password"
              required
              minLength={8}
              autoComplete="new-password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              placeholder="Repeat password"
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
            className="w-full flex items-center justify-center px-4 py-3 mt-2 rounded-xl bg-white text-black font-semibold hover:bg-gray-200 transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
          >
            <span>{pending ? "Updating…" : "Update Password"}</span>
          </button>
        </form>
      )}

      {!done && (
        <div className="pt-2 text-center">
          <Link
            href="/login"
            className="inline-flex items-center gap-1.5 text-sm text-[var(--color-quaz-cyan)] hover:underline"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Sign In</span>
          </Link>
        </div>
      )}
    </GlassCard>
  );
}

export default function ResetPasswordPage() {
  return (
    <div className="w-full animate-fade-in">
      <React.Suspense
        fallback={
          <GlassCard className="p-8 text-center text-sm text-gray-300 bg-white/[0.03] backdrop-blur-none border-white/20">
            Loading…
          </GlassCard>
        }
      >
        <ResetPasswordFormInner />
      </React.Suspense>
    </div>
  );
}
