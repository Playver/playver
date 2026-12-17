import { pool } from "./db";
import { activityDDL } from "./activity-schema";
let ready: Promise<void> | undefined;
export function ensureActivities() {
  return (ready ??= pool
    .query(activityDDL)
    .then(() => {})
    .catch((error) => {
      ready = undefined;
      throw error;
    }));
}

// Internal projection only. Callers must resolve eligibility before reading data.
export async function readMatchingActivity(
  eventId: string,
  organizationId: string,
  eligible: (organizationId: string, eventId: string) => Promise<boolean>,
) {
  if (!(await eligible(organizationId, eventId))) return null;
  await ensureActivities();
  const result = await pool.query(
    `SELECT id,"organizationId",title,sport,"eventType",description,location,
 "startDateTime","endDateTime","recurrenceRule","activityProfile",visibility,status,lifecycle
 FROM "event" WHERE id=$1 AND "organizationId"=$2`,
    [eventId, organizationId],
  );
  return result.rows[0] ?? null;
}
