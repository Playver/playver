// /auth/email-change?to=<new address> — where both email-change links land
// (see ChangeEmailForm). After the approval link (sent to the old address)
// the account still has its old email: we say a confirmation link went to
// the new one. After the confirmation link, Better Auth has switched the
// email and signed them in. ?error=… means the link expired or was invalid.
import type { Metadata } from "next";
import { headers } from "next/headers";
import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/routing";
import { auth } from "@/lib/auth";
import AuthCard from "@/components/auth/AuthCard";

export const metadata: Metadata = { referrer: "no-referrer", robots: { index: false, follow: false } };

const buttonClass =
  "block w-full text-center py-3 text-sm font-semibold text-white rounded-lg bg-[#e21d12] hover:bg-[#d41810] transition-colors shadow-sm";

export default async function EmailChangePage({
  searchParams,
}: {
  searchParams: Promise<{ to?: string; error?: string }>;
}) {
  const [t, { to, error }] = await Promise.all([getTranslations("AuthEmail"), searchParams]);
  const newEmail = (to ?? "").trim().toLowerCase();

  if (error) {
    return (
      <AuthCard title={error === "TOKEN_EXPIRED" ? t("linkExpiredTitle") : t("linkInvalidTitle")} subtitle={t("emailChangeLinkProblem")}>
        <Link href="/dashboard/settings" className={buttonClass}>{t("backToSettings")}</Link>
      </AuthCard>
    );
  }

  const session = await auth.api.getSession({ headers: await headers() });
  if (session && newEmail && session.user.email.toLowerCase() === newEmail) {
    return (
      <AuthCard title={t("emailChangedTitle")} subtitle={t("emailChangedBody", { email: session.user.email })}>
        <Link href="/dashboard/settings" className={buttonClass}>{t("backToSettings")}</Link>
      </AuthCard>
    );
  }

  return (
    <AuthCard
      title={t("emailChangeApprovedTitle")}
      subtitle={newEmail ? t("emailChangeApprovedBody", { email: newEmail }) : t("emailChangeApprovedBodyGeneric")}
    />
  );
}
