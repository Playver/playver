"use client";

// One email field + submit, for "send me a new verification link" (expired
// link) and "send me a password reset link". Always ends on the same
// neutral confirmation whether or not the address has an account.
import { useState } from "react";
import { useTranslations } from "next-intl";
import { authClient } from "@/lib/auth-client";
import { useLocalePath, verifyCallbackPath } from "./auth-paths";

export default function EmailRequestForm({
  mode,
  next = "/dashboard",
  initialEmail = "",
}: {
  mode: "verify" | "reset";
  next?: string;
  initialEmail?: string;
}) {
  const t = useTranslations("AuthEmail");
  const localePath = useLocalePath();
  const [email, setEmail] = useState(initialEmail);
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    const address = email.trim();
    const result =
      mode === "verify"
        ? await authClient.sendVerificationEmail({ email: address, callbackURL: verifyCallbackPath(localePath, next) })
        : await authClient.requestPasswordReset({ email: address, redirectTo: localePath("/auth/reset-password") });
    setLoading(false);
    if (result.error) {
      setError(result.error.status === 429 ? t("tooManyAttempts") : t("resendError"));
      return;
    }
    setDone(true);
  }

  if (done) {
    return (
      <p className="text-sm text-zinc-700 leading-relaxed" role="status">
        {t.rich(mode === "verify" ? "verifyRequestSent" : "resetRequestSent", {
          email: email.trim(),
          strong: (chunks) => <strong className="text-zinc-900 break-all">{chunks}</strong>,
        })}
      </p>
    );
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <label htmlFor="auth-email" className="text-sm font-semibold text-zinc-700">{t("emailLabel")}</label>
        <input
          id="auth-email"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          autoComplete="email"
          className="w-full px-4 py-3 text-sm bg-zinc-50 border border-zinc-200 rounded-lg outline-none focus:ring-2 focus:ring-red-200 placeholder:text-zinc-400 text-zinc-800 transition"
        />
      </div>
      {error && <p className="text-sm text-red-500 font-medium">{error}</p>}
      <button
        type="submit"
        disabled={loading}
        className="w-full py-3 text-sm font-semibold text-white rounded-lg bg-[#e21d12] hover:bg-[#d41810] disabled:opacity-60 transition-colors shadow-sm"
      >
        {loading ? "…" : mode === "verify" ? t("sendNewLink") : t("sendResetLink")}
      </button>
    </form>
  );
}
