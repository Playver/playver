// Shared "the event's dates changed" logic. Used by the organizer edit form
// (updateEvent), the old postponeEvent action and the activities API, so a
// date change behaves the same way wherever it's made: same validation, and
// everyone signed up gets the "Rescheduled" email. Deliberately NOT in a
// "use server" file — exporting these from one would make them callable
// from the browser.
import { pool } from "@/lib/db";
import { sendEventPostponedEmail } from "@/lib/emails";
import { isTeamEvent } from "@/lib/event-type";

export { datesChanged, toLocalMinute, validateReschedule, type RescheduleError } from "./event-dates";

export async function getEventSignupRecipients(
  eventId: string,
  isTournament: boolean,
): Promise<{ userId: string; name: string | null; email: string }[]> {
  if (isTournament) {
    const result = await pool.query(
      `SELECT DISTINCT u.id as "userId", u.name, u.email FROM (
         SELECT "captainId" as "userId" FROM "tournament_team" WHERE "tournamentId" = $1
         UNION
         SELECT ttm."userId" FROM "tournament_team_member" ttm
         JOIN "tournament_team" tt ON tt.id = ttm."teamId"
         WHERE tt."tournamentId" = $1
       ) participants
       JOIN "user" u ON u.id = participants."userId"
       WHERE u.email IS NOT NULL`,
      [eventId],
    );
    return result.rows;
  }
  const result = await pool.query(
    `SELECT DISTINCT u.id as "userId", u.name, u.email FROM "event_participant" ep
     JOIN "user" u ON u.id = ep."userId"
     WHERE ep."eventId" = $1 AND u.email IS NOT NULL`,
    [eventId],
  );
  return result.rows;
}

// Fire-and-forget, like the rest of the app's transactional emails.
export async function notifyEventRescheduled(event: {
  id: string;
  title: string;
  sport: string;
  location: string;
  registrationMode: string;
  oldStartDateTime: Date | string;
  newStartDateTime: string;
  newEndDateTime: string;
}) {
  const recipients = await getEventSignupRecipients(event.id, isTeamEvent(event));
  for (const recipient of recipients) {
    sendEventPostponedEmail(recipient.email, {
      userName: recipient.name ?? "Athlete",
      eventTitle: event.title,
      sport: event.sport,
      location: event.location,
      oldStartDateTime: new Date(event.oldStartDateTime).toISOString(),
      newStartDateTime: new Date(event.newStartDateTime).toISOString(),
      newEndDateTime: new Date(event.newEndDateTime).toISOString(),
      eventId: event.id,
    }).catch(() => {});
  }
  return recipients.length;
}
