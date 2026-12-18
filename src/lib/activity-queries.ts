import type { z } from "zod";
import type { activityPatch } from "./activity";
import { lifecycleSql } from "./activity-schema";

// What the activities API returns. Aggregate data only — no participant
// identities ever live in these columns.
export const projection = `id,title,sport,"eventType",description,location,"startDateTime","endDateTime",
 "recurrenceRule","registrationMode",capacity,"maxPlayersPerTeam",visibility,
 "activityProfile" AS profile,"activityRegistration" AS registration,
 ${lifecycleSql('"event"')} AS lifecycle`;

// An event "has registrations" when anyone has signed up individually or a
// team has registered. Such events keep their dates and Playver registration
// unless changed through the existing workflows (postponeEvent notifies and
// re-checks; switching registration away would strand paid registrants).
export const hasRegistrationsSql = (alias: string) => `(
  EXISTS (SELECT 1 FROM "event_participant" ep WHERE ep."eventId" = ${alias}.id)
  OR EXISTS (SELECT 1 FROM "tournament_team" tt WHERE tt."tournamentId" = ${alias}.id AND tt.status = 'active')
)`;

// Whether a patch needs the event to have no registrations.
export function patchNeedsNoRegistrations(patch: z.output<typeof activityPatch>) {
  return (
    patch.startDateTime !== undefined ||
    patch.endDateTime !== undefined ||
    (patch.registration !== undefined && patch.registration.mode !== "playver")
  );
}

export function activityUpdate(
  organizationId: string,
  id: string,
  patch: z.output<typeof activityPatch>,
) {
  // Only keys whitelisted by the strict patch schema may become identifiers.
  const values: unknown[] = [
    organizationId,
    id,
    patch.lifecycle !== undefined,
    patch.startDateTime ?? null,
    patch.endDateTime ?? null,
    patchNeedsNoRegistrations(patch),
  ];
  const assignments = Object.entries(patch)
    .filter(([, value]) => value !== undefined)
    .map(([key, value]) => {
      const param = values.push(
        key === "profile" || key === "registration" || key === "recurrenceRule"
          ? value === null ? null : JSON.stringify(value)
          : value,
      );
      if (key === "profile")
        return `"activityProfile"="activityProfile" || $${param}::jsonb`;
      if (key === "registration") return `"activityRegistration"=$${param}::jsonb`;
      if (key === "recurrenceRule") return `"recurrenceRule"=$${param}::jsonb`;
      return `"${key}"=$${param}`;
    });
  return {
    text: `UPDATE "event" SET ${assignments.join(",")}, "updatedAt"=now()
   WHERE "organizationId"=$1 AND id=$2
    AND (status <> 'cancelled' OR $3::boolean = false)
    AND COALESCE($4::timestamp,"startDateTime") <= COALESCE($5::timestamp,"endDateTime")
    AND ($6::boolean = false OR NOT ${hasRegistrationsSql('"event"')})
   RETURNING ${projection}`,
    values,
  };
}
