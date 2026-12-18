// SQL fragments shared by every query that decides whether an event is
// publicly visible or open for new Playver registrations. The columns come
// from scripts/migrate-activity.sql, which must run before this code deploys
// (there is no lazy, in-app DDL for them).

// Published and discoverable on Playver.
export function publicEvent(alias: string) {
  return `${alias}."visibility" = 'public'`;
}

// Accepting NEW Playver registrations (joining, paying, creating or joining a
// team). Actions on a registration that already exists — paying a team fee,
// confirming a team member, reading your own event — must not use this; they
// only check the event isn't cancelled, as before.
export function registrationOpen(alias: string) {
  return `(${publicEvent(alias)}
    AND ${alias}."activityRegistration"->>'mode' = 'playver'
    AND ${alias}.status = 'active'
    AND ${alias}."lifecycle" <> 'draft')`;
}

// Lifecycle as reported to organizers and matching services. Only draft /
// scheduled are stored; cancelled comes from event.status (which drives the
// refund workflow), ongoing / completed from the dates (compared with NOW()
// the same way the rest of event.ts does).
export function lifecycleSql(alias: string) {
  return `CASE
    WHEN ${alias}.status = 'cancelled' THEN 'cancelled'
    WHEN ${alias}."lifecycle" = 'draft' THEN 'draft'
    WHEN ${alias}."endDateTime" < NOW() THEN 'completed'
    WHEN ${alias}."startDateTime" <= NOW() THEN 'ongoing'
    ELSE 'scheduled' END`;
}
