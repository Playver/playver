// /auth/reset-password — the emailed reset link lands here via
// /api/auth/reset-password/:token, with ?token=… when it's still valid or
// ?error=INVALID_TOKEN when it's used up or expired.
import { getTranslations } from "next-intl/server";
import AuthCard from "@/components/auth/AuthCard";
import EmailRequestForm from "@/components/auth/EmailRequestForm";
import ResetPasswordForm from "@/components/auth/ResetPasswordForm";
import type { Metadata } from "next";

// The URL can carry a one-time token: never leak it to other sites or index it.
export const metadata: Metadata = { referrer: "no-referrer", robots: { index: false, follow: false } };

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string; error?: string }>;
}) {
  const [t, { token, error }] = await Promise.all([getTranslations("AuthEmail"), searchParams]);

  if (error || !token) {
    return (
      <AuthCard title={t("resetLinkInvalidTitle")} subtitle={t("resetLinkInvalid")}>
        <EmailRequestForm mode="reset" />
      </AuthCard>
    );
  }

  return (
    <AuthCard title={t("resetTitle")}>
      <ResetPasswordForm token={token} />
    </AuthCard>
  );
}
