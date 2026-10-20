"use client";

// New-password form on /auth/reset-password. The token comes from the
// emailed link (Better Auth checked it before redirecting here and checks it
// again on submit); it works once and expires after an hour.
import { useState } from "react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/routing";
import { authClient } from "@/lib/auth-client";

export default function ResetPasswordForm({ token }: { token: string }) {
  const t = useTranslations("AuthEmail");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (password !== confirm) {
      setError(t("passwordsDontMatch"));
      return;
    }
    setLoading(true);
    setError("");
    const result = await authClient.resetPassword({ newPassword: password, token });
    setLoading(false);
    if (result.error) {
      setError(
        result.error.code === "PASSWORD_TOO_SHORT"
          ? t("passwordTooShort")
          : result.error.code === "INVALID_TOKEN"
            ? t("resetLinkInvalid")
            : t("resendError")
      );
      return;
    }
    setPassword("");
    setConfirm("");
    setDone(true);
  }

  if (done) {
    return (
      <div className="flex flex-col gap-4" role="status">
        <p className="text-sm text-zinc-700">{t("passwordUpdated")}</p>
        <Link href="/auth/signin" className="w-full text-center py-3 text-sm font-semibold text-white rounded-lg bg-[#e21d12] hover:bg-[#d41810] transition-colors shadow-sm">
          {t("goToSignIn")}
        </Link>
      </div>
    );
  }

  const inputClass =
    "w-full px-4 py-3 text-sm bg-zinc-50 border border-zinc-200 rounded-lg outline-none focus:ring-2 focus:ring-red-200 placeholder:text-zinc-400 text-zinc-800 transition";

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <label htmlFor="new-password" className="text-sm font-semibold text-zinc-700">{t("newPasswordLabel")}</label>
        <input id="new-password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={8} autoComplete="new-password" className={inputClass} />
        <p className="text-xs text-zinc-500">{t("passwordHint")}</p>
      </div>
      <div className="flex flex-col gap-1.5">
        <label htmlFor="confirm-password" className="text-sm font-semibold text-zinc-700">{t("confirmPasswordLabel")}</label>
        <input id="confirm-password" type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} required minLength={8} autoComplete="new-password" className={inputClass} />
      </div>
      {error && <p className="text-sm text-red-500 font-medium">{error}</p>}
      <button
        type="submit"
        disabled={loading}
        className="w-full py-3 text-sm font-semibold text-white rounded-lg bg-[#e21d12] hover:bg-[#d41810] disabled:opacity-60 transition-colors shadow-sm"
      >
        {loading ? "…" : t("savePassword")}
      </button>
    </form>
  );
}
