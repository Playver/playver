import { revalidatePath } from "next/cache";
import { createEvent } from "@/app/actions/event";
import { requireOrganizationPermission } from "@/app/actions/organization";
import { ForbiddenError } from "@/lib/organizer-errors";
import { activityPatch, newActivity } from "@/lib/activity";
import { ensureActivities } from "@/lib/activity-db";
import { pool } from "@/lib/db";

import { projection, activityUpdate } from "@/lib/activity-queries";

function error(message: string, status = 400) {
  return Response.json({ error: message }, { status });
}

async function handle(request: Request) {
  if (request.method !== "GET") {
    if (
      request.headers.get("content-type")?.split(";")[0] !== "application/json"
    )
      return error("Expected JSON", 415);
    const origin = request.headers.get("origin");
    if (origin && origin !== new URL(request.url).origin)
      return error("Forbidden", 403);
  }
  try {
    const { organization } =
      await requireOrganizationPermission("MANAGE_EVENTS");
    const id = new URL(request.url).searchParams.get("id");
    if (request.method === "POST") {
      const result = newActivity.safeParse(await request.json());
      if (!result.success)
        return Response.json({ issues: result.error.issues }, { status: 400 });
      const { profile, lifecycle, registration, ...data } = result.data;
      const created = await createEvent({
        ...data,
        location: data.location ?? profile.venue ?? profile.city ?? "",
        registrationMode: data.registrationMode ?? "individual",
        activity: { profile, lifecycle, registration },
      });
      return Response.json(created, { status: 201 });
    }
    await ensureActivities();
    if (request.method === "GET") {
      const { rows } = await pool.query(
        `SELECT ${projection} FROM "event" WHERE "organizationId"=$1 AND ($2::text IS NULL OR id=$2) ORDER BY "startDateTime" DESC`,
        [organization.id, id],
      );
      return id === null
        ? Response.json(rows)
        : rows.length
          ? Response.json(rows[0])
          : error("Activity not found", 404);
    }
    if (!id) return error("Missing id");
    const result = activityPatch.safeParse(await request.json());
    if (!result.success)
      return Response.json({ issues: result.error.issues }, { status: 400 });
    const patch = result.data;
    const query = activityUpdate(organization.id, id, patch);
    const { rows } = await pool.query(query.text, query.values);
    if (!rows.length)
      return error("Activity unavailable or invalid schedule/status", 404);
    revalidatePath("/events");
    revalidatePath("/organizer/events");
    revalidatePath("/events/" + id);
    return Response.json(rows[0]);
  } catch (e) {
    if (e instanceof ForbiddenError) return error("Forbidden", 403);
    if (e instanceof Error && e.message === "Unauthorized")
      return error("Unauthorized", 401);
    if (e instanceof SyntaxError) return error("Invalid JSON");
    throw e;
  }
}
export { handle as POST, handle as GET, handle as PATCH };
