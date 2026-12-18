"use client";
// Organizer-console status card for one activity: visibility, draft state
// and registration method at a glance, plus one-click Publish / Unpublish
// (ActiveCollab 213). Publishing never touches registrations or payments.
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { setEventVisibility } from "@/app/actions/event";

export function ActivityBadges({
  visibility,
  lifecycle,
  registrationMethod,
}: {
  visibility: "public" | "private";
  lifecycle: "draft" | "scheduled";
  registrationMethod: "none" | "external" | "playver";
}) {
  const t = useTranslations("Organizer");
  return (
    <div className="flex flex-wrap gap-1.5">
      <span
        className={`inline-flex rounded-full px-2.5 py-1 text-xs font-bold ${
          visibility === "public" ? "bg-green-50 text-green-700" : "bg-zinc-100 text-zinc-600"
        }`}
      >
        {visibility === "public" ? t("activityBadgePublic") : t("activityBadgePrivate")}
      </span>
      {lifecycle === "draft" && (
        <span className="inline-flex rounded-full bg-amber-50 px-2.5 py-1 text-xs font-bold text-amber-700">
          {t("activityBadgeDraft")}
        </span>
      )}
      <span className="inline-flex rounded-full bg-zinc-100 px-2.5 py-1 text-xs font-bold text-zinc-600">
        {t(`activityBadgeRegistration_${registrationMethod}`)}
      </span>
    </div>
  );
}

export default function EventPublishToggle({
  eventId,
  visibility,
  lifecycle,
  registrationMethod,
}: {
  eventId: string;
  visibility: "public" | "private";
  lifecycle: "draft" | "scheduled";
  registrationMethod: "none" | "external" | "playver";
}) {
  const t = useTranslations("Organizer");
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const next = visibility === "public" ? "private" : "public";

  function toggle() {
    setError("");
    startTransition(async () => {
      const result = await setEventVisibility(eventId, next);
      if (result.error) setError(result.error);
      else router.refresh();
    });
  }

  return (
    <div className="flex flex-col gap-3">
      <ActivityBadges visibility={visibility} lifecycle={lifecycle} registrationMethod={registrationMethod} />
      <p className="text-xs text-zinc-500">
        {visibility === "public" ? t("activityPublicHint") : t("activityPrivateHint")}
        {lifecycle === "draft" && ` ${t("activityDraftHint")}`}
      </p>
      <button
        type="button"
        onClick={toggle}
        disabled={isPending}
        className={`block w-full rounded-lg px-4 py-3 text-center text-sm font-semibold transition-colors disabled:opacity-60 ${
          next === "public"
            ? "bg-[#e21d12] text-white hover:bg-[#d41810]"
            : "border border-zinc-200 text-zinc-700 hover:bg-zinc-50"
        }`}
      >
        {isPending ? t("activitySaving") : next === "public" ? t("activityPublish") : t("activityUnpublish")}
      </button>
      {error && <p className="text-xs text-red-500">{error}</p>}
    </div>
  );
}
