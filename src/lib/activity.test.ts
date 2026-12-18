import { activityUpdate, projection } from "./activity-queries";
import { describe, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { newActivity, activityPatch } from "./activity";
import { publicEvent, registrationOpen } from "./activity-schema";
import { readFileSync } from "fs";
import { resolve } from "path";

const base = {
  title: "Spring camp",
  sport: "Soccer",
  eventType: "Camp",
  startDateTime: "2027-03-01T10:00",
  endDateTime: "2027-03-01T12:00",
};
describe("Activity input", () => {
  it("defaults to draft, without registration or invented estimates", () => {
    expect(newActivity.parse(base)).toMatchObject({
      lifecycle: "draft",
      registration: { mode: "none" },
      profile: {},
    });
  });
  it("distinguishes unknown from zero and allows multiple age groups", () => {
    const profile = {
      participants: 0,
      spectators: null,
      ageGroups: ["0-12", "13-17"],
      origins: ["local", "regional"],
    };
    expect(newActivity.parse({ ...base, profile }).profile).toEqual(profile);
  });
  it.each([
    { visibility: "public" },
    { organizationId: "other" },
    { endDateTime: "2026-01-01T10:00" },
    { profile: { participants: -1 } },
    { profile: { names: ["Alice"] } },
    { profile: { ageGroups: ["invalid"] } },
    { registration: { mode: "external" } },
    { registration: { mode: "external", url: "javascript:alert(1)" } },
    { registrationMode: "team" },
    { startDateTime: "2027-03-01T10:00:00Z" },
    { startDateTime: "2027-03-01T10:00:00-05:00" },
    { lifecycle: "completed" },
    { lifecycle: "ongoing" },
  ])("rejects invalid create input %j", (bad) => {
    expect(newActivity.safeParse({ ...base, ...bad }).success).toBe(false);
  });
  it("accepts explicit Playver or external registration and independent publication", () => {
    expect(
      newActivity.safeParse({
        ...base,
        registration: { mode: "playver" },
        registrationMode: "team",
      }).success,
    ).toBe(true);
    expect(
      activityPatch.parse({
        registration: { mode: "external", url: "https://example.org" },
      }),
    ).not.toHaveProperty("visibility");
    expect(activityPatch.parse({ visibility: "public" })).toEqual({
      visibility: "public",
    });
    expect(activityPatch.safeParse({ lifecycle: "cancelled" }).success).toBe(
      false,
    );
  });
});

// The exact SQL that ships (scripts/migrate-activity.mjs reads this file).
const migrationSql = readFileSync(
  resolve(__dirname, "../../scripts/migrate-activity.sql"),
  "utf8",
);

// A trimmed copy of the pre-existing tables these queries touch.
const baseSchema = `
  CREATE TABLE "event"(id text primary key,"organizationId" text,"organizerId" text,status text not null default 'active',
    title text, sport text, "eventType" text, description text, location text,
    "startDateTime" timestamp default '2027-03-01', "endDateTime" timestamp default '2027-03-02',
    "updatedAt" timestamp, "recurrenceRule" jsonb, "registrationMode" text, capacity integer, "maxPlayersPerTeam" integer);
  CREATE TABLE "event_participant"(id text primary key,"eventId" text references "event","userId" text);
  CREATE TABLE "tournament_team"(id text primary key,"tournamentId" text references "event",status text default 'active');
  CREATE TABLE payment(event_id text references "event",amount int);
  INSERT INTO "event"(id,"organizationId") VALUES ('old','org');
  INSERT INTO payment VALUES ('old',500);`;

describe("Activity migration and queries", () => {
  it("keeps existing events public, defaults new rows private and is re-runnable", async () => {
    const db = new PGlite();
    try {
      await db.exec(baseSchema);
      await db.exec(migrationSql);
      await db.exec(migrationSql);
      await db.exec(`INSERT INTO "event"(id,"organizationId") VALUES ('new','org')`);
      const rows = (
        await db.query<{ id: string; visibility: string; lifecycle: string; reg: string }>(
          `SELECT id, visibility, lifecycle, "activityRegistration"->>'mode' AS reg FROM "event" ORDER BY id`,
        )
      ).rows;
      expect(rows).toEqual([
        { id: "new", visibility: "private", lifecycle: "scheduled", reg: "playver" },
        { id: "old", visibility: "public", lifecycle: "scheduled", reg: "playver" },
      ]);
      // A re-run must not flip a private event back to public.
      await db.exec(migrationSql);
      expect(
        (await db.query(`SELECT id FROM "event" e WHERE ${publicEvent("e")}`)).rows,
      ).toEqual([{ id: "old" }]);
      expect((await db.query("SELECT * FROM payment")).rows).toEqual([
        { event_id: "old", amount: 500 },
      ]);
      await expect(
        db.exec(`UPDATE "event" SET lifecycle='completed' WHERE id='old'`),
      ).rejects.toThrow();
    } finally {
      await db.close();
    }
  }, 30000);

  it("opens Playver registration only for public, non-draft, active Playver activities", async () => {
    const db = new PGlite();
    try {
      await db.exec(baseSchema);
      await db.exec(migrationSql);
      const open = async () =>
        (await db.query(`SELECT id FROM "event" e WHERE ${registrationOpen("e")} ORDER BY id`)).rows;
      expect(await open()).toEqual([{ id: "old" }]);
      await db.exec(`INSERT INTO "event"(id,"organizationId",lifecycle) VALUES ('new','org','draft')`);
      await db.exec(`UPDATE "event" SET visibility='public' WHERE id='new'`);
      expect(await open()).toEqual([{ id: "old" }]); // draft
      await db.exec(`UPDATE "event" SET lifecycle='scheduled',"activityRegistration"='{"mode":"none"}' WHERE id='new'`);
      expect(await open()).toEqual([{ id: "old" }]); // no registration
      await db.exec(`UPDATE "event" SET "activityRegistration"='{"mode":"external","url":"https://example.org"}' WHERE id='new'`);
      expect(await open()).toEqual([{ id: "old" }]); // external
      await db.exec(`UPDATE "event" SET "activityRegistration"='{"mode":"playver"}' WHERE id='new'`);
      expect(await open()).toHaveLength(2);
      await db.exec(`UPDATE "event" SET visibility='private' WHERE id='old'; UPDATE "event" SET status='cancelled' WHERE id='new'`);
      expect(await open()).toEqual([]);
    } finally {
      await db.close();
    }
  }, 30000);

  it("derives ongoing/completed from dates instead of storing them", async () => {
    const db = new PGlite();
    try {
      await db.exec(baseSchema);
      await db.exec(migrationSql);
      await db.exec(`
        INSERT INTO "event"(id,"organizationId","startDateTime","endDateTime") VALUES
          ('past','org',NOW() - interval '2 days',NOW() - interval '1 day'),
          ('now','org',NOW() - interval '1 hour',NOW() + interval '1 hour'),
          ('later','org',NOW() + interval '1 day',NOW() + interval '2 days');
        INSERT INTO "event"(id,"organizationId",lifecycle) VALUES ('draft','org','draft');
        INSERT INTO "event"(id,"organizationId",status) VALUES ('gone','org','cancelled');`);
      const rows = (
        await db.query<{ id: string; lifecycle: string }>(
          `SELECT id, lifecycle FROM (SELECT ${projection} FROM "event") x WHERE id <> 'old' ORDER BY id`,
        )
      ).rows;
      expect(rows).toEqual([
        { id: "draft", lifecycle: "draft" },
        { id: "gone", lifecycle: "cancelled" },
        { id: "later", lifecycle: "scheduled" },
        { id: "now", lifecycle: "ongoing" },
        { id: "past", lifecycle: "completed" },
      ]);
    } finally {
      await db.close();
    }
  }, 30000);

  it("scopes updates to the organization and protects registered activities", async () => {
    const db = new PGlite();
    try {
      await db.exec(baseSchema);
      await db.exec(migrationSql);
      const update = async (org: string, input: unknown) => {
        const q = activityUpdate(org, "old", activityPatch.parse(input));
        return (await db.query(q.text, q.values)).rows;
      };
      expect(await update("other", { visibility: "private" })).toEqual([]);
      expect(await update("org", { startDateTime: "2028-01-01T12:00" })).toEqual([]); // after end
      expect(
        await update("org", { profile: { participants: 100 }, visibility: "private" }),
      ).toMatchObject([{ visibility: "private", profile: { participants: 100 }, registration: { mode: "playver" } }]);
      expect(
        await update("org", { profile: { spectators: null }, registration: { mode: "none" } }),
      ).toMatchObject([{ profile: { participants: 100, spectators: null }, registration: { mode: "none" } }]);

      // Once someone has registered: registration can't leave Playver, but
      // dates can still change (the caller reschedules and notifies).
      await db.exec(`UPDATE "event" SET "activityRegistration"='{"mode":"playver"}' WHERE id='old';
        INSERT INTO "event_participant" VALUES ('p1','old','u1')`);
      expect(await update("org", { registration: { mode: "none" } })).toEqual([]);
      expect(await update("org", { endDateTime: "2027-03-03T00:00" })).toHaveLength(1);
      expect(await update("org", { visibility: "public", title: "Renamed" })).toMatchObject([
        { visibility: "public", title: "Renamed" },
      ]);

      // Lifecycle can't be changed on a cancelled activity.
      await db.exec(`UPDATE "event" SET status='cancelled' WHERE id='old'`);
      expect(await update("org", { lifecycle: "scheduled" })).toEqual([]);
    } finally {
      await db.close();
    }
  }, 30000);

  it("logs created, updated, status and visibility changes transactionally", async () => {
    const db = new PGlite();
    try {
      await db.exec(baseSchema);
      await db.exec(migrationSql);
      await db.exec(`INSERT INTO "event"(id,"organizationId") VALUES ('new','org')`);
      await db.exec(`INSERT INTO "event"(id,"organizerId") VALUES ('legacy','u1')`); // no org: not logged
      await db.exec(`UPDATE "event" SET title='x' WHERE id='new'`);
      await db.exec(`UPDATE "event" SET visibility='public' WHERE id='new'`);
      await db.exec(`UPDATE "event" SET lifecycle='draft' WHERE id='new'`);
      await db.exec(`UPDATE "event" SET status='cancelled' WHERE id='new'`);
      await db.exec(`BEGIN; UPDATE "event" SET title='rolled back' WHERE id='new'; ROLLBACK`);
      const kinds = (
        await db.query<{ eventId: string; kind: string }>(
          `SELECT "eventId", kind FROM "activity_change" ORDER BY id`,
        )
      ).rows;
      expect(kinds).toEqual([
        { eventId: "new", kind: "created" },
        { eventId: "new", kind: "updated" },
        { eventId: "new", kind: "visibility" },
        { eventId: "new", kind: "status" },
        { eventId: "new", kind: "status" },
      ]);
    } finally {
      await db.close();
    }
  }, 30000);
});
