# Activity management API — ActiveCollab 213

The existing organizer form still uses the event server actions. The new controls
are backend-only pending design approval. Creating through either path always
starts private. Published events keep their original IDs and URLs.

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
form may still show signup controls. Only public Playver activities accept new
Playver signups, subject to the existing capacity, payment and date restrictions.
Verify existing registrations and payments remain after unpublishing.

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
- Registration accepts none, external with an HTTP(S) URL, or playver.
  For Playver creation, registrationMode is individual or team, with optional
  capacity and team-only maxPlayersPerTeam. Existing forms retain Playver and
  scheduled defaults. Use the existing event editor for pricing, categories and teams.
- Lifecycle accepts draft, scheduled, ongoing and completed. Use the existing
  cancelEvent action for cancelled so refunds and notifications still run.
  Legacy records without explicit lifecycle derive it from dates and cancellation.
- See src/lib/activity.ts for exact types, age bands and allowed values.
  Never send participant identities. Travel requirements and overnight stays are optional.
- 400 malformed data, 401 signed out, 403 insufficient permission or cross-origin
  write, 404 unavailable activity or incompatible schedule/status, 415 non-JSON write.

## Storage and matching

The first authorized activity API read or event write initializes the schema using
the deployment's DATABASE_URL. The database role needs ALTER, CREATE and TRIGGER
privileges. No reset, reseed or separate production connection is required.
Existing events start public with Playver registration. The change queue records
IDs and change kinds in the same transaction. A future worker should claim
unprocessed activity_changes rows and call readMatchingActivity with a policy
checking both organization consent and campaign eligibility before using any data.
Private activities are eligible under the same policy. No worker or matching
algorithm is enabled here. Keep processed_at null until a change has been handled.
