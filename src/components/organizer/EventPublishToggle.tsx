"use client";
// Organizer-console status card for one activity: visibility, draft state
// and registration method at a glance, plus one-click Publish / Unpublish
// (ActiveCollab 213), plus Mark as ready / Move back to draft. Neither
// touches existing registrations or payments.
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { setEventLifecycle, setEventVisibility } from "@/app/actions/event";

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
  cancelled = false,
}: {
  eventId: string;
  visibility: "public" | "private";
  lifecycle: "draft" | "scheduled";
  registrationMethod: "none" | "external" | "playver";
  cancelled?: boolean;
}) {
  const t = useTranslations("Organizer");
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const nextVisibility = visibility === "public" ? "private" : "public";
  const nextLifecycle = lifecycle === "draft" ? "scheduled" : "draft";

  function run(action: () => Promise<{ error?: string }>) {
    setError("");
    startTransition(async () => {
      const result = await action();
      if (result.error) setError(result.error);
      else router.refresh();
    });
  }

  const primary = "bg-[#e21d12] text-white hover:bg-[#d41810]";
  const secondary = "border border-zinc-200 text-zinc-700 hover:bg-zinc-50";

  return (
    <div className="flex flex-col gap-4">
      <ActivityBadges visibility={visibility} lifecycle={lifecycle} registrationMethod={registrationMethod} />

      {/* Who can see it */}
      <div className="flex flex-col gap-2">
        <p className="text-xs font-bold uppercase tracking-wide text-zinc-400">{t("activityVisibilityLabel")}</p>
        <p className="text-sm text-zinc-600">
          <span className="font-semibold text-zinc-800">
            {visibility === "public" ? t("activityBadgePublic") : t("activityBadgePrivate")}
          </span>
          {" · "}
          {visibility === "public" ? t("activityPublicHint") : t("activityPrivateHint")}
        </p>
        <button
          type="button"
          onClick={() => run(() => setEventVisibility(eventId, nextVisibility))}
          disabled={isPending}
          className={`block w-full rounded-lg px-4 py-2.5 text-center text-sm font-semibold transition-colors disabled:opacity-60 ${
            nextVisibility === "public" ? primary : secondary
          }`}
        >
          {isPending ? t("activitySaving") : nextVisibility === "public" ? t("activityPublish") : t("activityUnpublish")}
        </button>
      </div>

      {/* Draft or ready */}
      {!cancelled && (
        <div className="flex flex-col gap-2">
          <p className="text-xs font-bold uppercase tracking-wide text-zinc-400">{t("activityStatusLabel")}</p>
          <p className="text-sm text-zinc-600">
            <span className="font-semibold text-zinc-800">
              {lifecycle === "draft" ? t("activityBadgeDraft") : t("activityBadgeReady")}
            </span>
            {" · "}
            {lifecycle === "draft" ? t("activityDraftHint") : t("activityReadyHint")}
          </p>
          <button
            type="button"
            onClick={() => run(() => setEventLifecycle(eventId, nextLifecycle))}
            disabled={isPending}
            className={`block w-full rounded-lg px-4 py-2.5 text-center text-sm font-semibold transition-colors disabled:opacity-60 ${
              nextLifecycle === "scheduled" ? primary : secondary
            }`}
          >
            {isPending ? t("activitySaving") : nextLifecycle === "scheduled" ? t("activityMarkReady") : t("activityMoveToDraft")}
          </button>
        </div>
      )}

      {error && <p className="text-xs text-red-500">{error}</p>}
    </div>
  );
}
