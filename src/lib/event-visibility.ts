// Event visibility. Two separate rules:
//  1. Private activities (event.visibility = 'private', ActiveCollab 213) are
//     excluded from all public discovery — lists, search, organization pages —
//     in every environment (eventVisibilitySql), and a single private event
//     can only be read by the people mayReadActivity allows.
//  2. Staging-only "demo restrictions": testers from different organizations
//     share one staging database, so there browsing additionally shows only
//     the curated demo events (event."isDemoDefault") and the viewer's own
//     organizations' events. Super admins are exempt from this rule (not from
//     rule 1). Public events stay openable by direct link even on staging.
import { publicEvent } from "@/lib/activity-schema";
import { cache } from "react";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { pool } from "@/lib/db";
import { getAppEnv } from "@/lib/env";

export type EventViewer =
  | { restricted: false }
  | { restricted: true; userId: string | null; organizationIds: string[] };

export const getEventViewer = cache(async (): Promise<EventViewer> => {
  if (getAppEnv() !== "staging") return { restricted: false };
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return { restricted: true, userId: null, organizationIds: [] };
  const [roleRes, orgRes] = await Promise.all([
    pool.query(`SELECT role FROM "user" WHERE id = $1`, [session.user.id]),
    pool.query(
      `SELECT "organizationId" FROM "organization_membership" WHERE "userId" = $1 AND status = 'active'`,
      [session.user.id],
    ),
  ]);
  if (roleRes.rows[0]?.role === "super_admin") return { restricted: false };
  return {
    restricted: true,
    userId: session.user.id,
    organizationIds: orgRes.rows.map((r) => r.organizationId as string),
  };
});

// SQL condition for "this viewer may see event <alias>" — appends its
// parameters to `params` and returns a fragment using their positions.
// Public visibility applies even to viewers exempt from staging restrictions.
export function eventVisibilitySql(
  viewer: EventViewer,
  alias: string,
  params: unknown[],
): string {
  if (!viewer.restricted) return publicEvent(alias);
  params.push(viewer.organizationIds);
  const orgParam = params.length;
  params.push(viewer.userId);
  const userParam = params.length;
  return `${publicEvent(alias)} AND (${alias}."isDemoDefault" = true
    OR ${alias}."organizationId" = ANY($${orgParam}::text[])
    OR (${alias}."organizationId" IS NULL AND ${alias}."organizerId" = $${userParam}))`;
}

// Whether the current viewer may read one event (its page, participants,
// form, categories, games...). Applies in every environment, including
// server actions invoked directly by event id. Public events: everyone.
// Private events: active members of the owning organization (any role —
// managing still needs MANAGE_EVENTS), super admins, the creator of a legacy
// event with no organization, and anyone already registered (individually,
// as a team captain or as a team member) so unpublishing never locks people
// out of an event they signed up or paid for.
export const mayReadActivity = cache(async (id: string) => {
  const { rows } = await pool.query(
    `SELECT "organizationId", "organizerId", ${publicEvent("e")} AS published FROM "event" e WHERE id=$1`,
    [id],
  );
  const row = rows[0];
  if (!row) return false;
  if (row.published) return true;
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return false;
  const userId = session.user.id;
  if (!row.organizationId && row.organizerId === userId) return true;
  const access = await pool.query(
    `SELECT
       EXISTS (SELECT 1 FROM "user" WHERE id = $1 AND role = 'super_admin')
       OR EXISTS (SELECT 1 FROM "organization_membership" WHERE "userId" = $1 AND "organizationId" = $2 AND status = 'active')
       OR EXISTS (SELECT 1 FROM "event_participant" WHERE "eventId" = $3 AND "userId" = $1)
       OR EXISTS (
         SELECT 1 FROM "tournament_team" tt
         LEFT JOIN "tournament_team_member" ttm ON ttm."teamId" = tt.id
         WHERE tt."tournamentId" = $3 AND (tt."captainId" = $1 OR ttm."userId" = $1)
       ) AS allowed`,
    [userId, row.organizationId, id],
  );
  return access.rows[0]?.allowed === true;
});
