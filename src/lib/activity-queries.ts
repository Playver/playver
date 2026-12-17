import type { z } from "zod";
import type { activityPatch } from "./activity";

export const projection = `id,title,sport,"eventType",description,location,"startDateTime","endDateTime",
 "recurrenceRule","registrationMode",capacity,"maxPlayersPerTeam",visibility,
 "activityProfile" AS profile,"activityRegistration" AS registration,
 CASE WHEN status='cancelled' THEN 'cancelled' ELSE COALESCE(lifecycle,
 CASE WHEN "endDateTime" < now() THEN 'completed' WHEN "startDateTime" > now() THEN 'scheduled' ELSE 'ongoing' END) END AS lifecycle`;

export function activityUpdate(
  organizationId: string,
  id: string,
  patch: z.output<typeof activityPatch>,
) {
  // Only keys whitelisted by the strict patch schema may become identifiers.
  const values: unknown[] = [
    organizationId,
    id,
    !!patch.lifecycle,
    patch.startDateTime ?? null,
    patch.endDateTime ?? null,
  ];
  const assignments = Object.entries(patch).map(([key, value]) => {
    const column =
      key === "profile"
        ? "activityProfile"
        : key === "registration"
          ? "activityRegistration"
          : key;
    const param = values.push(value);
    if (key === "profile")
      return `"activityProfile"="activityProfile" || $${param}::jsonb`;
    return `"${column}"=$${param}`;
  });
  return {
    text: `UPDATE "event" SET ${assignments.join(",")}, "updatedAt"=now()
   WHERE "organizationId"=$1 AND id=$2
    AND (status <> 'cancelled' OR $3::boolean = false)
    AND COALESCE($4::timestamp,"startDateTime") <= COALESCE($5::timestamp,"endDateTime")
   RETURNING ${projection}`,
    values,
  };
}
