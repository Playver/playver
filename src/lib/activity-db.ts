import { pool } from "./db";
import { lifecycleSql } from "./activity-schema";

// Internal projection for future commercial-matching services (not exposed
// over HTTP yet). Both public and private activities are eligible; the caller
// must supply the policy that checks the organization's commercial settings
// and the campaign's eligibility rules before any data is returned.
export async function readMatchingActivity(
  eventId: string,
  organizationId: string,
  eligible: (organizationId: string, eventId: string) => Promise<boolean>,
) {
  if (!(await eligible(organizationId, eventId))) return null;
  const result = await pool.query(
    `SELECT e.id, e."organizationId", e.title, e.sport, e."eventType", e.description, e.location,
       e."startDateTime", e."endDateTime", e."recurrenceRule", e."activityProfile", e.visibility,
       e."activityRegistration"->>'mode' AS "registrationMethod", ${lifecycleSql("e")} AS lifecycle
     FROM "event" e WHERE e.id=$1 AND e."organizationId"=$2`,
    [eventId, organizationId],
  );
  return result.rows[0] ?? null;
}
