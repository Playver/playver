// /auth/verify-email — where the emailed verification link lands, after
// /api/auth/verify-email has checked the token. Success: Better Auth has
// marked the email verified and signed them in (auth.ts
// autoSignInAfterVerification). Failure: ?error=TOKEN_EXPIRED / INVALID_TOKEN
// / USER_NOT_FOUND, and they can ask for a new link.
import { headers } from "next/headers";
import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/routing";
import { auth } from "@/lib/auth";
import { countSignInMethods } from "@/lib/account-security";
import { safeNextPath } from "@/lib/safe-next-path";
import AuthCard from "@/components/auth/AuthCard";
import EmailRequestForm from "@/components/auth/EmailRequestForm";
import type { Metadata } from "next";

// The URL can carry a one-time token: never leak it to other sites or index it.
export const metadata: Metadata = { referrer: "no-referrer", robots: { index: false, follow: false } };

const buttonClass =
  "block w-full text-center py-3 text-sm font-semibold text-white rounded-lg bg-[#e21d12] hover:bg-[#d41810] transition-colors shadow-sm";

export default async function VerifyEmailPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; next?: string }>;
}) {
  const [t, { error, next }] = await Promise.all([getTranslations("AuthEmail"), searchParams]);
  const nextPath = safeNextPath(next);

  if (error) {
    return (
      <AuthCard
        title={error === "TOKEN_EXPIRED" ? t("linkExpiredTitle") : t("linkInvalidTitle")}
        subtitle={t("linkProblemBody")}
      >
        <EmailRequestForm mode="verify" next={nextPath} />
      </AuthCard>
    );
  }

  const session = await auth.api.getSession({ headers: await headers() });

  if (!session?.user.emailVerified) {
    // Link already used (it signs you in only the first time), or the page
    // was opened directly.
    return (
      <AuthCard title={t("verifiedTitle")} subtitle={t("verifiedSignInBody")}>
        <Link href={`/auth/signin?callbackUrl=${encodeURIComponent(nextPath)}`} className={buttonClass}>
          {t("goToSignIn")}
        </Link>
      </AuthCard>
    );
  }

  // Their password was removed because someone else may have chosen it
  // (see account-security.ts) — have them pick their own.
  if ((await countSignInMethods(session.user.id)) === 0) {
    return (
      <AuthCard title={t("verifiedTitle")} subtitle={t("setPasswordBody")}>
        <EmailRequestForm mode="reset" initialEmail={session.user.email} />
      </AuthCard>
    );
  }

  return (
    <AuthCard title={t("verifiedTitle")} subtitle={t("verifiedBody")}>
      <Link href={nextPath} className={buttonClass}>
        {t("continue")}
      </Link>
    </AuthCard>
  );
}
