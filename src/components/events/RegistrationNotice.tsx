// Shown on an event page instead of Playver's join/register buttons when the
// activity doesn't take Playver sign-ups (ActiveCollab 213): registration is
// handled elsewhere (external link), there's no online registration, or
// sign-ups aren't open yet (draft, or a private activity).
import { getTranslations } from "next-intl/server";

export default async function RegistrationNotice({
  method,
  externalUrl,
}: {
  method: "none" | "external" | "playver";
  externalUrl?: string;
}) {
  const t = await getTranslations("EventDetails");
  if (method === "external" && externalUrl) {
    return (
      <a
        href={externalUrl}
        target="_blank"
        rel="noopener noreferrer nofollow"
        className="block rounded-lg bg-[#e21d12] px-4 py-3 text-center text-sm font-semibold text-white hover:bg-[#d41810] transition-colors"
      >
        {t("registerExternally")}
      </a>
    );
  }
  return (
    <p className="rounded-lg bg-zinc-100 px-4 py-3 text-center text-sm text-zinc-600">
      {method === "none" ? t("noOnlineRegistration") : t("registrationNotOpenYet")}
    </p>
  );
}
