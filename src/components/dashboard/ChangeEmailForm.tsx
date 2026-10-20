"use client";

// "Email address" card on /dashboard/settings. Asking for a new address
// changes nothing yet: Better Auth emails an approval link to the current
// (verified) address, then a confirmation link to the new one, and only
// switches the account once that second link is clicked (auth.ts
// user.changeEmail). Accounts whose current email was never verified skip
// the approval step — that's how a typo'd address gets fixed. Accounts that
// sign in with Google can't change it (the email is Google's; auth.ts
// refuses it server-side too) — they just get a note.
import { useState } from "react";
import { useTranslations } from "next-intl";
import { authClient } from "@/lib/auth-client";
import { useLocalePath } from "@/components/auth/auth-paths";

export default function ChangeEmailForm({
  currentEmail,
  verified,
  usesGoogle,
}: {
  currentEmail: string;
  verified: boolean;
  usesGoogle: boolean;
}) {
  const t = useTranslations("DashboardSettings");
  const localePath = useLocalePath();
  const [editing, setEditing] = useState(false);
  const [newEmail, setNewEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [sentTo, setSentTo] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const address = newEmail.trim().toLowerCase();
    setError("");
    if (address === currentEmail.toLowerCase()) {
      setError(t("emailSame"));
      return;
    }
    setLoading(true);
    const result = await authClient.changeEmail({
      newEmail: address,
      callbackURL: localePath(`/auth/email-change?to=${encodeURIComponent(address)}`),
    });
    setLoading(false);
    if (result.error) {
      setError(
        result.error.code === "USER_ALREADY_EXISTS"
          ? t("emailTaken")
          : result.error.code === "EMAIL_MANAGED_BY_GOOGLE"
            ? t("emailGoogleNote")
          : result.error.status === 429
            ? t("emailTooMany")
            : t("emailChangeError")
      );
      return;
    }
    setSentTo(address);
    setEditing(false);
    setNewEmail("");
  }

  return (
    <div className="bg-white rounded-2xl border border-zinc-200 shadow-sm p-8 max-w-lg mb-6">
      <h2 className="text-base font-bold text-zinc-900 mb-6">{t("emailTitle")}</h2>

      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-zinc-900 break-all">{currentEmail}</p>
          {usesGoogle ? (
            <p className="text-xs font-medium mt-0.5 text-zinc-600 inline-flex items-center gap-1.5">
              <svg width="12" height="12" viewBox="0 0 48 48" aria-hidden>
                <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/>
                <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/>
                <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/>
                <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/>
              </svg>
              {t("emailConnectedGoogle")}
            </p>
          ) : (
            <p className={`text-xs font-medium mt-0.5 ${verified ? "text-green-700" : "text-amber-700"}`}>
              {verified ? t("emailVerified") : t("emailNotVerified")}
            </p>
          )}
        </div>
        {!editing && !usesGoogle && (
          <button
            type="button"
            onClick={() => { setEditing(true); setSentTo(null); setError(""); }}
            className="px-4 py-2 text-sm font-semibold text-zinc-700 border border-zinc-200 rounded-lg hover:bg-zinc-50 transition-colors"
          >
            {t("emailChange")}
          </button>
        )}
      </div>

      {usesGoogle && <p className="mt-5 text-sm text-zinc-600 leading-relaxed">{t("emailGoogleNote")}</p>}

      {sentTo && (
        <p className="mt-5 text-sm text-zinc-700 leading-relaxed bg-zinc-50 border border-zinc-200 rounded-lg p-4" role="status">
          {t.rich(verified ? "emailSentApproval" : "emailSentConfirm", {
            current: currentEmail,
            next: sentTo,
            strong: (chunks) => <strong className="text-zinc-900 break-all">{chunks}</strong>,
          })}
        </p>
      )}

      {editing && (
        <form onSubmit={onSubmit} className="mt-5 flex flex-col gap-3">
          <label htmlFor="new-email" className="text-sm font-semibold text-zinc-700">{t("newEmailLabel")}</label>
          <input
            id="new-email"
            type="email"
            value={newEmail}
            onChange={(e) => setNewEmail(e.target.value)}
            required
            autoComplete="email"
            className="w-full px-4 py-3 text-sm bg-zinc-50 border border-zinc-200 rounded-lg outline-none focus:ring-2 focus:ring-red-200"
          />
          <p className="text-xs text-zinc-500">{verified ? t("emailHowApproval") : t("emailHowConfirm")}</p>
          {error && <p className="text-sm text-red-500 font-medium" role="alert">{error}</p>}
          <div className="flex gap-2">
            <button
              type="submit"
              disabled={loading}
              className="px-6 py-2.5 text-sm font-semibold text-white rounded-lg bg-[#e21d12] hover:bg-[#d41810] disabled:opacity-60 transition-colors shadow-sm"
            >
              {loading ? "…" : t("emailSend")}
            </button>
            <button
              type="button"
              onClick={() => { setEditing(false); setError(""); setNewEmail(""); }}
              className="px-4 py-2.5 text-sm font-semibold text-zinc-600 rounded-lg hover:bg-zinc-50"
            >
              {t("emailCancel")}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
