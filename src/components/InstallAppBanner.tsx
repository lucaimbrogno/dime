"use client";

import { useEffect, useState } from "react";
import {
  Check,
  Copy,
  Download,
  PlusSquare,
  Share,
  Smartphone,
  X,
} from "lucide-react";
import { DimeLogo } from "./DimeLogo";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const DISMISS_KEY = "dime-install-dismissed-v1";

type PlatformKind =
  | "installed"
  | "native-prompt"
  | "ios-safari"
  | "ios-other"
  | "desktop-other";

interface InstallAppProps {
  /**
   * "banner": slim dismissible strip for the dashboard (hidden on non-installable desktop)
   * "row": calm settings row for /profile (hidden when already installed or unsupported)
   * "landing": clean visual strip for the landing page (always helpful, adapts per device)
   */
  variant: "banner" | "row" | "landing";
}

export function InstallAppPrompt({ variant }: InstallAppProps) {
  const [platform, setPlatform] = useState<PlatformKind | null>(null);
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [dismissed, setDismissed] = useState(false);
  const [showGuide, setShowGuide] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const isStandalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      Boolean((navigator as unknown as { standalone?: boolean }).standalone);

    if (isStandalone) {
      setPlatform("installed");
      return;
    }

    if (variant === "banner") {
      try {
        if (window.localStorage.getItem(DISMISS_KEY) === "1") {
          setDismissed(true);
        }
      } catch {
        // Ignore storage restrictions
      }
    }

    const ua = navigator.userAgent;
    const isIos =
      /iPad|iPhone|iPod/.test(ua) ||
      (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    const isIosOtherBrowser =
      isIos && /CriOS|FxiOS|EdgiOS|OPiOS|FBAN|FBAV|Instagram|Line/i.test(ua);

    if (isIos) {
      setPlatform(isIosOtherBrowser ? "ios-other" : "ios-safari");
    } else {
      setPlatform("desktop-other");
    }

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
      setPlatform("native-prompt");
    };

    const handleInstalled = () => {
      setDeferredPrompt(null);
      setPlatform("installed");
      setShowGuide(false);
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstall);
    window.addEventListener("appinstalled", handleInstalled);

    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
      window.removeEventListener("appinstalled", handleInstalled);
    };
  }, [variant]);

  useEffect(() => {
    if (!showGuide) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setShowGuide(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [showGuide]);

  function handleDismiss() {
    setDismissed(true);
    try {
      window.localStorage.setItem(DISMISS_KEY, "1");
    } catch {
      // Ignore storage errors
    }
  }

  async function handleAction() {
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === "accepted") {
        setPlatform("installed");
      }
      setDeferredPrompt(null);
      return;
    }
    setShowGuide(true);
  }

  async function handleCopyUrl() {
    try {
      await navigator.clipboard.writeText(window.location.origin);
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 2000);
    } catch {
      window.prompt("Copy link:", window.location.origin);
    }
  }

  if (!platform || platform === "installed") return null;

  const isDirectlyInstallable =
    platform === "native-prompt" ||
    platform === "ios-safari" ||
    platform === "ios-other";

  if ((variant === "banner" || variant === "row") && !isDirectlyInstallable) {
    return null;
  }
  if (variant === "banner" && dismissed) {
    return null;
  }

  return (
    <>
      {variant === "banner" && (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 px-3.5 py-3 flex items-center justify-between gap-3 shadow-xs">
          <div className="flex items-center gap-2.5 min-w-0">
            <DimeLogo size="sm" />
            <div className="min-w-0">
              <div className="text-xs font-semibold text-slate-900 dark:text-slate-50 truncate">
                Get the full-screen app
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                Faster access &amp; push alerts — no App Store needed
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => void handleAction()}
              className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-[0.98] text-white text-xs font-semibold px-3 py-1.5 transition"
            >
              <Download className="w-3.5 h-3.5" />
              Install
            </button>
            <button
              type="button"
              onClick={handleDismiss}
              aria-label="Dismiss install banner"
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {variant === "row" && (
        <div className="flex items-center justify-between gap-3 pt-4 mt-4 border-t border-slate-100 dark:border-slate-800">
          <div className="min-w-0">
            <div className="text-sm font-semibold text-slate-900 dark:text-slate-50 flex items-center gap-1.5">
              <Smartphone className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              Add to Home Screen
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Open Dime full-screen like a native app and unlock iPhone push
              alerts.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void handleAction()}
            className="shrink-0 inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 px-3.5 py-2 text-xs font-semibold transition"
          >
            <Download className="w-3.5 h-3.5" />
            How to install
          </button>
        </div>
      )}

      {variant === "landing" && (
        <section className="max-w-3xl mx-auto px-4 pb-16">
          <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3.5 min-w-0">
              <DimeLogo size="md" className="mt-0.5" />
              <div className="space-y-1 min-w-0">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-50">
                  Works like a native app on your phone
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  {platform === "native-prompt"
                    ? "Install Dime straight to your Home Screen in one tap—no App Store download required."
                    : "On iPhone, open dimesplit.app in Safari, tap Share, and choose Add to Home Screen for full-screen mode and push alerts."}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => void handleAction()}
              className="shrink-0 inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:border-emerald-400 dark:hover:border-emerald-600 text-slate-800 dark:text-slate-100 text-xs font-semibold px-4 py-2.5 transition"
            >
              <Download className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              {platform === "native-prompt" ? "Install Dime" : "See 2-step guide"}
            </button>
          </div>
        </section>
      )}

      {/* Visual Install Guide Bottom Sheet */}
      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-[2px] p-0 sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowGuide(false);
          }}
        >
          <div className="w-full max-w-sm rounded-t-3xl sm:rounded-3xl bg-white dark:bg-slate-900 shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="sm:hidden flex justify-center pt-2.5">
              <div className="w-10 h-1 rounded-full bg-slate-200 dark:bg-slate-700" />
            </div>

            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <DimeLogo size="sm" />
                <h3 className="text-base font-semibold text-slate-900 dark:text-slate-50">
                  Add Dime to Home Screen
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Close"
                className="p-2 -mr-1 rounded-full text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:pb-5 space-y-4">
              {platform === "ios-other" && (
                <div className="rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200/80 dark:border-amber-500/30 p-3 space-y-2 text-xs text-amber-900 dark:text-amber-200">
                  <p>
                    Apple only allows installing Home Screen apps from{" "}
                    <strong>Safari</strong>. Open{" "}
                    <span className="font-semibold">dimesplit.app</span> in
                    Safari first:
                  </p>
                  <button
                    type="button"
                    onClick={() => void handleCopyUrl()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-white dark:bg-slate-900 border border-amber-300/80 dark:border-amber-700 px-2.5 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-100"
                  >
                    {copiedUrl ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                        Copied link
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        Copy dimesplit.app
                      </>
                    )}
                  </button>
                </div>
              )}

              <ol className="space-y-3 text-sm text-slate-700 dark:text-slate-200">
                <li className="flex items-start gap-3">
                  <span className="w-6 h-6 rounded-full bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-xs font-bold inline-flex items-center justify-center shrink-0 mt-0.5">
                    1
                  </span>
                  <div className="space-y-0.5">
                    <div className="font-medium">
                      Tap the{" "}
                      <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 text-xs font-semibold align-middle">
                        <Share className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                        Share
                      </span>{" "}
                      button
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      At the bottom of Safari on iPhone (or top-right on iPad).
                    </p>
                  </div>
                </li>

                <li className="flex items-start gap-3">
                  <span className="w-6 h-6 rounded-full bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-xs font-bold inline-flex items-center justify-center shrink-0 mt-0.5">
                    2
                  </span>
                  <div className="space-y-0.5">
                    <div className="font-medium">
                      Tap{" "}
                      <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 text-xs font-semibold align-middle">
                        <PlusSquare className="w-3.5 h-3.5" />
                        Add to Home Screen
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Scroll down slightly in the share sheet if you don&apos;t
                      see it right away.
                    </p>
                  </div>
                </li>

                <li className="flex items-start gap-3">
                  <span className="w-6 h-6 rounded-full bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-xs font-bold inline-flex items-center justify-center shrink-0 mt-0.5">
                    3
                  </span>
                  <div className="space-y-0.5">
                    <div className="font-medium">
                      Tap <strong>Add</strong> — you&apos;re set
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Dime opens full-screen from your Home Screen and unlocks
                      push alerts.
                    </p>
                  </div>
                </li>
              </ol>

              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="w-full rounded-xl bg-slate-900 dark:bg-slate-100 hover:bg-slate-800 dark:hover:bg-white text-white dark:text-slate-900 text-sm font-semibold py-2.5 transition"
              >
                Got it
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
