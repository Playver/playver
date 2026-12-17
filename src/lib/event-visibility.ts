// All public discovery excludes private records. Staging additionally filters
// published activities to demos and the viewer's organizations. Public links
// remain shareable even on staging. Private links require management rights.
import { publicEvent } from "@/lib/activity-schema";
import { hasPermission } from "./organizer-permissions";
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

// Unlike staging discovery restrictions, private access applies in every
// environment, including server actions invoked directly by event id.
export const mayReadActivity = cache(async (id: string) => {
  const { rows } = await pool.query(
    `SELECT "organizationId", ${publicEvent("e")} AS published FROM "event" e WHERE id=$1`,
    [id],
  );
  const row = rows[0];
  if (!row) return false;
  if (row.published) return true;
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session || !row.organizationId) return false;
  const member = await pool.query(
    `SELECT role FROM organization_membership WHERE "userId"=$1 AND "organizationId"=$2 AND status='active'`,
    [session.user.id, row.organizationId],
  );
  return (
    !!member.rows[0] && hasPermission(member.rows[0].role, "MANAGE_EVENTS")
  );
});
