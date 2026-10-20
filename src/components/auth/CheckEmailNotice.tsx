"use client";

// "Check your inbox" panel shown after sign-up, and on sign-in when the
// email isn't verified yet (Better Auth has just emailed a fresh link).
// Resend is limited server-side (src/lib/account-security.ts); the button
// cooldown here just keeps people from hammering it.
import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { authClient } from "@/lib/auth-client";
import { useLocalePath, verifyCallbackPath } from "./auth-paths";

const COOLDOWN_SECONDS = 60;

export default function CheckEmailNotice({
  email,
  next,
  onStartOver,
}: {
  email: string;
  next: string;
  onStartOver?: () => void;
}) {
  const t = useTranslations("AuthEmail");
  const localePath = useLocalePath();
  const [cooldown, setCooldown] = useState(COOLDOWN_SECONDS);
  const [status, setStatus] = useState<"idle" | "sending" | "sent" | "error">("idle");

  useEffect(() => {
    if (cooldown <= 0) return;
    const id = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(id);
  }, [cooldown]);

  async function resend() {
    setStatus("sending");
    const result = await authClient.sendVerificationEmail({
      email,
      callbackURL: verifyCallbackPath(localePath, next),
    });
    setStatus(result.error ? "error" : "sent");
    setCooldown(COOLDOWN_SECONDS);
  }

  return (
    <div className="flex flex-col items-center text-center gap-4" role="status">
      <div className="w-14 h-14 rounded-full bg-red-50 text-[#e21d12] flex items-center justify-center">
        <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <rect x="2" y="4" width="20" height="16" rx="2" /><path d="m22 7-10 6L2 7" />
        </svg>
      </div>
      <h2 className="text-xl font-bold text-zinc-900">{t("checkInboxTitle")}</h2>
      <p className="text-sm text-zinc-600 leading-relaxed">
        {t.rich("checkInboxBody", {
          email,
          strong: (chunks) => <strong className="text-zinc-900 break-all">{chunks}</strong>,
        })}
      </p>
      <p className="text-xs text-zinc-500">{t("checkInboxHint")}</p>

      <button
        type="button"
        onClick={resend}
        disabled={cooldown > 0 || status === "sending"}
        className="w-full py-3 text-sm font-semibold text-zinc-700 bg-white border border-zinc-200 rounded-lg hover:bg-zinc-50 disabled:opacity-60 transition-colors"
      >
        {status === "sending" ? "…" : cooldown > 0 ? t("resendIn", { seconds: cooldown }) : t("resend")}
      </button>
      {status === "sent" && <p className="text-xs text-green-700 font-medium">{t("resent")}</p>}
      {status === "error" && <p className="text-xs text-red-500 font-medium">{t("resendError")}</p>}

      {onStartOver && (
        <button type="button" onClick={onStartOver} className="text-sm text-[#e21d12] font-semibold hover:underline">
          {t("wrongEmail")}
        </button>
      )}
    </div>
  );
}
