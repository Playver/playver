// /auth/forgot-password — request a reset link (linked from sign-in). The
// response is the same whether or not the email has an account.
import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/routing";
import AuthCard from "@/components/auth/AuthCard";
import EmailRequestForm from "@/components/auth/EmailRequestForm";

export default async function ForgotPasswordPage() {
  const t = await getTranslations("AuthEmail");
  return (
    <AuthCard title={t("forgotTitle")} subtitle={t("forgotBody")}>
      <EmailRequestForm mode="reset" />
      <p className="mt-6 text-center text-sm text-zinc-500">
        <Link href="/auth/signin" className="text-[#e21d12] font-semibold hover:underline">
          {t("backToSignIn")}
        </Link>
      </p>
    </AuthCard>
  );
}
