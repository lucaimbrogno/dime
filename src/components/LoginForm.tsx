"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Loader2, MailCheck } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { DimeLogo } from "./DimeLogo";
import { ThemeToggle } from "./ThemeToggle";

interface LoginFormProps {
  nextPath: string;
  initialError?: string | null;
}

type Step = "email" | "sent" | "password";

function getInitialErrorMessage(code?: string | null): string | null {
  if (!code) return null;
  if (code === "pkce") {
    return "That sign-in link opened in a different browser than where you requested it. Try requesting a fresh link in Safari, or enter the 6-digit code if your email has one.";
  }
  if (code === "expired") {
    return "That sign-in link expired or was already used. Send yourself a fresh one below.";
  }
  return "We couldn't complete sign-in from that link. Try again below.";
}

export function LoginForm({ nextPath, initialError }: LoginFormProps) {
  const router = useRouter();
  const [step, setStep] = useState<Step>("email");
  const [email, setEmail] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [showCodeBox, setShowCodeBox] = useState(false);
  const [password, setPassword] = useState("");

  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [error, setError] = useState<string | null>(
    getInitialErrorMessage(initialError),
  );
  const [notice, setNotice] = useState<string | null>(null);

  const safeNext =
    nextPath.startsWith("/") && !nextPath.startsWith("//") ? nextPath : "/";

  // Handle implicit-flow hash tokens (#access_token=... or #error_description=...) if Supabase redirects with a hash
  useEffect(() => {
    if (typeof window === "undefined" || !window.location.hash) return;
    const hashParams = new URLSearchParams(window.location.hash.slice(1));
    const accessToken = hashParams.get("access_token");
    const refreshToken = hashParams.get("refresh_token");
    const hashError = hashParams.get("error_description");

    if (hashError) {
      setError(hashError.replace(/\+/g, " "));
      return;
    }

    if (accessToken && refreshToken) {
      const supabase = createClient();
      void supabase.auth
        .setSession({ access_token: accessToken, refresh_token: refreshToken })
        .then(({ error: sessionErr }) => {
          if (!sessionErr) {
            router.push(safeNext);
            router.refresh();
          } else {
            setError(sessionErr.message);
          }
        });
    }
  }, [router, safeNext]);

  async function sendMagicLink(targetEmail: string) {
    const supabase = createClient();
    const redirectTo = `${window.location.origin}/auth/callback?next=${encodeURIComponent(safeNext)}`;
    const { error: otpError } = await supabase.auth.signInWithOtp({
      email: targetEmail,
      options: {
        shouldCreateUser: true,
        emailRedirectTo: redirectTo,
      },
    });
    if (otpError) {
      const lower = otpError.message.toLowerCase();
      if (lower.includes("rate limit") || lower.includes("429")) {
        throw new Error(
          "Too many sign-in emails sent recently (Supabase's default limit is 2/hour). Wait a few minutes or sign in with password below.",
        );
      }
      throw otpError;
    }
  }

  async function handleSendLink(e: React.FormEvent) {
    e.preventDefault();
    const cleanEmail = email.trim();
    if (!cleanEmail) return;
    setError(null);
    setNotice(null);
    setLoading(true);
    try {
      await sendMagicLink(cleanEmail);
      setOtpCode("");
      setStep("sent");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send link");
    } finally {
      setLoading(false);
    }
  }

  async function handleVerifyCode(rawCode: string) {
    const digits = rawCode.replace(/\D/g, "").slice(0, 6);
    if (digits.length !== 6 || loading) return;
    setError(null);
    setNotice(null);
    setLoading(true);
    try {
      const supabase = createClient();
      const { error: verifyErr } = await supabase.auth.verifyOtp({
        email: email.trim(),
        token: digits,
        type: "email",
      });
      if (verifyErr) throw verifyErr;
      router.push(safeNext);
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "That code didn't match. Check your email and try again.",
      );
      setLoading(false);
    }
  }

  async function handleResend() {
    if (resending) return;
    setError(null);
    setNotice(null);
    setResending(true);
    try {
      await sendMagicLink(email.trim());
      setNotice("Sent a fresh sign-in link.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not resend link");
    } finally {
      setResending(false);
    }
  }

  async function handlePasswordSignIn(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const supabase = createClient();
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (signInError) throw signInError;
      router.push(safeNext);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not sign in");
      setLoading(false);
    }
  }

  const inputClass =
    "w-full h-11 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 px-3.5 text-base sm:text-sm text-slate-900 dark:text-slate-50 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:bg-white dark:focus:bg-slate-800 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15 focus:outline-none transition";

  return (
    <div className="min-h-screen flex flex-col">
      <div className="max-w-md w-full mx-auto px-4 pt-5 flex items-center justify-between">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 transition"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Home
        </Link>
        <ThemeToggle />
      </div>

      <main className="flex-1 flex items-center justify-center px-4 py-8">
        <div className="w-full max-w-sm space-y-6">
          <div className="text-center space-y-2">
            <DimeLogo size="lg" className="mx-auto shadow-sm" />
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
              Sign in to Dime
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {safeNext.startsWith("/join/")
                ? "Enter your email to join your friend's trip."
                : "Split trips in any currency and settle up simply."}
            </p>
          </div>

          <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-5 sm:p-6 shadow-xs space-y-4">
            {error && (
              <div className="rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800/60 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-300 leading-relaxed">
                {error}
              </div>
            )}

            {notice && (
              <div className="rounded-xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200/80 dark:border-emerald-500/30 px-3.5 py-2.5 text-xs text-emerald-900 dark:text-emerald-200">
                {notice}
              </div>
            )}

            {step === "email" && (
              <form onSubmit={handleSendLink} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                    Email
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    autoComplete="email"
                    autoFocus
                    className={inputClass}
                    required
                  />
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full h-11 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-[0.98] disabled:opacity-60 text-white text-sm font-semibold shadow-xs transition inline-flex items-center justify-center gap-2"
                >
                  {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                  Continue
                </button>

                <p className="text-[11px] text-center text-slate-400 dark:text-slate-500">
                  We&apos;ll email you a 1-tap sign-in link — no password
                  needed.
                </p>

                <div className="pt-1 text-center">
                  <button
                    type="button"
                    onClick={() => {
                      setError(null);
                      setNotice(null);
                      setStep("password");
                    }}
                    className="text-xs font-medium text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 transition"
                  >
                    Use password instead
                  </button>
                </div>
              </form>
            )}

            {step === "sent" && (
              <div className="space-y-4 text-center py-1">
                <div className="w-12 h-12 rounded-2xl bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 mx-auto flex items-center justify-center">
                  <MailCheck className="w-6 h-6" />
                </div>
                <div className="space-y-1">
                  <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">
                    Check your email
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                    Tap the sign-in link we sent to{" "}
                    <span className="font-semibold text-slate-700 dark:text-slate-200">
                      {email.trim()}
                    </span>{" "}
                    to open Dime.
                  </p>
                </div>

                {showCodeBox ? (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      void handleVerifyCode(otpCode);
                    }}
                    className="space-y-2.5 pt-1 text-left"
                  >
                    <input
                      type="text"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      maxLength={6}
                      value={otpCode}
                      onChange={(e) => {
                        const digits = e.target.value
                          .replace(/\D/g, "")
                          .slice(0, 6);
                        setOtpCode(digits);
                        if (digits.length === 6) {
                          void handleVerifyCode(digits);
                        }
                      }}
                      placeholder="6-digit code"
                      autoFocus
                      className="w-full h-12 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 px-3.5 text-center text-lg font-bold tracking-[0.3em] tabular-nums text-slate-900 dark:text-slate-50 placeholder:text-slate-400 placeholder:tracking-normal placeholder:font-normal placeholder:text-sm focus:bg-white dark:focus:bg-slate-800 focus:border-emerald-500 focus:outline-none transition"
                    />
                    <button
                      type="submit"
                      disabled={loading || otpCode.length < 6}
                      className="w-full h-10 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-semibold transition inline-flex items-center justify-center gap-2"
                    >
                      {loading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      Verify code
                    </button>
                  </form>
                ) : (
                  <button
                    type="button"
                    onClick={() => setShowCodeBox(true)}
                    className="text-xs font-medium text-slate-400 hover:text-slate-600 dark:hover:text-slate-300"
                  >
                    Have a 6-digit code instead?
                  </button>
                )}

                <div className="flex items-center justify-center gap-4 pt-1 text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      setStep("email");
                      setShowCodeBox(false);
                      setError(null);
                      setNotice(null);
                    }}
                    className="font-medium text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
                  >
                    Change email
                  </button>
                  <span className="text-slate-300 dark:text-slate-700">·</span>
                  <button
                    type="button"
                    onClick={() => void handleResend()}
                    disabled={resending}
                    className="font-semibold text-emerald-700 dark:text-emerald-400 hover:underline disabled:opacity-50"
                  >
                    {resending ? "Sending..." : "Resend link"}
                  </button>
                </div>
              </div>
            )}

            {step === "password" && (
              <form onSubmit={handlePasswordSignIn} className="space-y-3.5">
                <button
                  type="button"
                  onClick={() => {
                    setStep("email");
                    setError(null);
                  }}
                  className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Back to 1-tap email link
                </button>

                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                    Email
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    autoComplete="email"
                    className={inputClass}
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                    Password
                  </label>
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    autoComplete="current-password"
                    minLength={6}
                    className={inputClass}
                    required
                  />
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full h-11 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-[0.98] disabled:opacity-60 text-white text-sm font-semibold shadow-xs transition inline-flex items-center justify-center gap-2"
                >
                  {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                  Sign in
                </button>
              </form>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
