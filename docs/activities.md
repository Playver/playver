# Activity management — ActiveCollab 213

Organizers manage activities in the regular create/edit event form. The
form opens with **Publication**: who can see it (Public or Private) and
whether it's ready (Ready or Draft), with a one-line summary of what that
combination means. New activities start **private** and **ready**. Below the
basic info, **Activity details** (competition level, format, city / province /
country) and **Audience** (aggregate estimates) are optional add-on sections,
closed until the organizer adds them (like Categories and Agenda); removing
one clears its values back to unknown. Registration — through Playver, an
external link, or none — follows. The organizer's event page has two
controls: Publish / Unpublish and Mark as ready / Move back to draft. The
public event page shows an "About this activity" card with whichever details
and audience estimates were filled in (unknown values are left out).
Existing events stayed public. Published events keep their IDs and URLs.

**Dates:** changing the start or end in the edit form reschedules the event:
the new start must be in the future (when the start moves), cancelled events
can't be rescheduled, and everyone signed up gets the "Rescheduled" email with
the new start and end. The organizer button is now just "Cancel event". The
activities API below applies the same rules.

`/api/activities` is a backend endpoint (same session login) used for scripted
testing and future integrations; the screens don't need it.

Who can see a private activity: active members of its organization (any role;
editing still needs MANAGE_EVENTS), super admins, and anyone already registered
for it (individually, as a team captain or team member). Everyone else gets a
404, and it never appears in browsing, search, organization pages or athlete
profiles. Reminder emails still go to registered people whatever the visibility.

## Staging walkthrough

Sign into https://staging.playver.ca as a member with MANAGE_EVENTS and select
the organization. Use a test organization. The API uses the same session cookie
and active organization. In the browser console on that origin, run

```js
const activities = async (method, data, id) => {
  const url = "/api/activities" + (id ? "?id=" + encodeURIComponent(id) : "");
  const response = await fetch(url, {
    method, headers: {"Content-Type":"application/json"}, body: JSON.stringify(data)
  });
  const result = await response.json();
  if (!response.ok) throw Error(JSON.stringify(result));
  return result;
};
const {id} = await activities("POST", {
  title:"QA winter training", sport:"Soccer", eventType:"Training Session",
  startDateTime:"2027-12-10T10:00", endDateTime:"2027-12-10T12:00",
  location:"Montreal", profile:{
    country:"Canada", province:"Quebec", city:"Montreal", format:"in-person",
    participants:20, spectators:null, audienceTypes:["athletes","coaches"],
    ageGroups:["13-17","18-24"], origins:["local","regional"]
  }
});
await activities("GET", undefined, id);
```

Expect private, draft and registration mode none. Check discovery, search and
the direct /events/{id} link from a second, non-member session. The private
event must be absent. Then apply each change separately and inspect the result.

```js
await activities("PATCH", {lifecycle:"scheduled"}, id);
await activities("PATCH", {visibility:"public"}, id);
await activities("PATCH", {registration:{mode:"external",url:"https://example.org/register"}}, id);
await activities("PATCH", {registration:{mode:"playver"}}, id);
await activities("PATCH", {visibility:"private"}, id);
```

Staging additionally restricts public discovery to demo and own-organization
events. Use the direct link to test public access across organizations. The old
form may still show signup controls. Only public, non-draft Playver activities
accept new Playver signups, subject to the existing capacity, payment and date
restrictions. After unpublishing, registered players keep access to the event,
their registration and their payments; captains can still pay team fees and
confirm members of an existing team.

## Contract

- GET /api/activities lists the active organization's records. Add ?id=... for one.
- POST /api/activities returns 201 and an id. Required fields are title, sport,
  eventType, startDateTime and endDateTime. Use ISO local timestamps consistent
  with the existing event form. Optional fields include description, location,
  recurrenceRule (daysOfWeek, startDate, endDate), profile, registration and lifecycle.
- PATCH /api/activities?id=... returns the updated record. Omitted fields stay
  unchanged. Profile merges by key. Use null for unknown estimates or to clear
  a profile field. Arrays replace the previous selections. Registration replaces
  the entire setting. Send JSON from the same origin.
- Once an activity has registrations (any participant or active team), PATCH
  refuses (409) switching registration away from Playver. Date changes are
  allowed and reschedule the activity: start in the future when it moves,
  not on cancelled activities, and everyone signed up is emailed.
- Date-times are local wall-clock values like the existing form sends
  (`2027-03-01T10:00`). Values with `Z` or an offset are rejected (400),
  because the columns have no time zone and the offset would be dropped.
- Registration accepts none, external with an HTTP(S) URL, or playver.
  For Playver creation, registrationMode is individual or team, with optional
  capacity and team-only maxPlayersPerTeam. Existing forms retain Playver and
  scheduled defaults. Use the existing event editor for pricing, categories and teams.
- Lifecycle accepts draft and scheduled. Responses report draft, scheduled,
  ongoing, completed or cancelled: ongoing and completed are derived from the
  dates, cancelled from the event's status. Cancel through the existing
  cancelEvent action so refunds and notifications still run. Draft activities
  never accept new Playver registrations.
- See src/lib/activity.ts for exact types, age bands and allowed values.
  Never send participant identities. Travel requirements and overnight stays are optional.
- 400 malformed data or end before start, 401 signed out, 403 insufficient
  permission or cross-origin write, 404 activity not in your active
  organization, 409 change not allowed (registrations exist, or lifecycle change
  on a cancelled activity), 415 non-JSON write.

## Storage and matching

Schema lives in `scripts/migrate-activity.sql`, run by
`scripts/migrate-activity.mjs` (DATABASE_URL only) and by
`npm run db:migrate:staging`. The app does **not** create these columns lazily:
the migration must run on a database before code that reads them deploys there.
Production gets the same SQL applied deliberately at release time, with approval.
It is idempotent and runs in one transaction under an advisory lock.

Columns on `event`: `visibility` (public | private; existing rows public, new
rows default private), `lifecycle` (draft | scheduled), `activityProfile`
(jsonb, aggregate audience data only), `activityRegistration` (jsonb, none |
external + url | playver; existing rows playver).

Change log: an AFTER INSERT/UPDATE trigger on `event` writes one
`activity_change` row (eventId, organizationId, kind = created | updated |
status | visibility) per write of an organization-owned event, in the same
transaction, so a rolled-back write logs nothing. A future worker should claim
rows where `processedAt` IS NULL (partial index provided) and call
`readMatchingActivity` (src/lib/activity-db.ts) with a policy checking both
organization consent and campaign eligibility before using any data. Private
activities are eligible under the same policy. No worker, service credential or
matching algorithm exists yet; those come with the matching work.
