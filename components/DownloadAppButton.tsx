"use client";

import { useSyncExternalStore } from "react";

interface DownloadAppButtonProps {
  variant?: "compact" | "default" | string;
  className?: string;
}

const emptySubscribe = () => () => {};

export function DownloadAppButton({
  variant = "default",
  className = "",
}: DownloadAppButtonProps) {
  const isClient = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  if (!isClient) return null;

  const isStandalone =
    window.matchMedia("(display-mode: standalone)").matches ||
    Boolean((window.navigator as { standalone?: boolean }).standalone) ||
    Boolean(
      (
        window as {
          Capacitor?: { isNativePlatform?: () => boolean };
        }
      ).Capacitor?.isNativePlatform?.()
    );

  // Hide inside the installed Capacitor APK or standalone PWA
  if (isStandalone) return null;

  const isAndroid = /android/i.test(window.navigator.userAgent);
  const label =
    variant === "compact"
      ? "Get APK v1.3"
      : isAndroid
      ? "Download Android App (v1.3)"
      : "Download Android APK (v1.3)";

  const baseStyles =
    variant === "compact"
      ? "inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-medium text-emerald-700 transition hover:bg-emerald-100 active:scale-95"
      : variant === "secondary"
      ? "w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-6 py-3.5 text-base font-semibold text-slate-800 shadow-sm transition hover:bg-slate-100 active:scale-95"
      : "inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700 active:scale-95";

  const combinedClasses = `${baseStyles} ${className}`.trim();

  return (
    <a
      href="/downloads/ReceiptVault.apk?v=1.3"
      download="ReceiptVault.apk"
      className={combinedClasses}
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 20 20"
        fill="currentColor"
        className={variant === "compact" ? "h-3.5 w-3.5 shrink-0" : "h-4 w-4 shrink-0"}
        aria-hidden="true"
      >
        <path d="M10.75 2.75a.75.75 0 0 0-1.5 0v8.614L6.295 8.235a.75.75 0 1 0-1.09 1.03l4.25 4.5a.75.75 0 0 0 1.09 0l4.25-4.5a.75.75 0 0 0-1.09-1.03l-2.955 3.129V2.75Z" />
        <path d="M3.5 12.75a.75.75 0 0 0-1.5 0v2.5A2.75 2.75 0 0 0 4.75 18h10.5A2.75 2.75 0 0 0 18 15.25v-2.5a.75.75 0 0 0-1.5 0v2.5c0 .69-.56 1.25-1.25 1.25H4.75c-.69 0-1.25-.56-1.25-1.25v-2.5Z" />
      </svg>
      <span>{label}</span>
    </a>
  );
}

export default DownloadAppButton;