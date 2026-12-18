import { revalidatePath } from "next/cache";
import { createEvent } from "@/app/actions/event";
import { requireOrganizationPermission } from "@/app/actions/organization";
import { ForbiddenError } from "@/lib/organizer-errors";
import { activityPatch, newActivity } from "@/lib/activity";
import { pool } from "@/lib/db";

import { projection, activityUpdate, hasRegistrationsSql, patchNeedsNoRegistrations } from "@/lib/activity-queries";
import { datesChanged, notifyEventRescheduled, toLocalMinute, validateReschedule } from "@/lib/event-reschedule";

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
    // Pre-check only to give a precise error; the UPDATE re-checks every
    // condition atomically, so a race can't slip past these rules.
    const existing = await pool.query(
      `SELECT status, title, sport, location, "registrationMode", "startDateTime", "endDateTime",
              ${hasRegistrationsSql("e")} AS "hasRegistrations"
       FROM "event" e WHERE e."organizationId"=$1 AND e.id=$2`,
      [organization.id, id],
    );
    const current = existing.rows[0];
    if (!current) return error("Activity not found", 404);
    if (current.status === "cancelled" && patch.lifecycle !== undefined)
      return error("Cancelled activities keep their cancelled status", 409);
    if (current.hasRegistrations && patchNeedsNoRegistrations(patch))
      return error(
        "This activity has registrations: it must keep Playver registration",
        409,
      );
    // A date change is a reschedule, exactly like editing the dates in the
    // organizer form: same rules, and everyone signed up is emailed.
    const rescheduled = datesChanged(current, patch);
    const newStart = patch.startDateTime ?? toLocalMinute(current.startDateTime);
    const newEnd = patch.endDateTime ?? toLocalMinute(current.endDateTime);
    if (rescheduled) {
      const problem = validateReschedule(current.status, newStart, newEnd, current.startDateTime);
      if (problem === "cancelled")
        return error("Cancelled activities can't be rescheduled", 409);
      if (problem === "start_in_past")
        return error("The new start must be in the future", 400);
    }
    const query = activityUpdate(organization.id, id, patch);
    const { rows } = await pool.query(query.text, query.values);
    if (!rows.length)
      return error("Invalid schedule: the end must not be before the start", 400);
    if (rescheduled)
      await notifyEventRescheduled({
        id,
        title: rows[0].title,
        sport: rows[0].sport,
        location: rows[0].location,
        registrationMode: rows[0].registrationMode,
        oldStartDateTime: current.startDateTime,
        newStartDateTime: newStart,
        newEndDateTime: newEnd,
      });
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
