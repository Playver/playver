import { activityUpdate } from "./activity-queries";
import { describe, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { newActivity, activityPatch } from "./activity";
import { activityDDL, publicEvent, registrationOpen } from "./activity-schema";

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
it("upgrades legacy events once, protects private records and emits transactional changes", async () => {
  const db = new PGlite();
  try {
    await db.exec(`CREATE TABLE "event"(id text primary key,"organizationId" text,status text default 'active', title text, sport text, "eventType" text, description text, location text, "startDateTime" timestamp default '2027-03-01', "endDateTime" timestamp default '2027-03-02', "updatedAt" timestamp, "recurrenceRule" jsonb, "registrationMode" text, capacity integer, "maxPlayersPerTeam" integer);
 CREATE TABLE payment(event_id text references "event",amount int);
 INSERT INTO "event" VALUES ('old','org','active');
 INSERT INTO payment VALUES ('old',500);`);
    const visible = async () =>
      (
        await db.query(
          `SELECT id FROM "event" e WHERE ${publicEvent("e")} ORDER BY id`,
        )
      ).rows;
    const open = async () =>
      (
        await db.query(
          `SELECT id FROM "event" e WHERE ${registrationOpen("e")} ORDER BY id`,
        )
      ).rows;
    expect(await open()).toEqual([{ id: "old" }]);
    await db.exec(activityDDL);
    await db.exec(activityDDL);
    await db.exec("BEGIN");
    const update = async (org: string, input: unknown) => {
      const q = activityUpdate(org, "old", activityPatch.parse(input));
      return (await db.query(q.text, q.values)).rows;
    };
    expect(await update("other", { visibility: "private" })).toEqual([]);
    expect(await update("org", { startDateTime: "2028-01-01T12:00" })).toEqual(
      [],
    );
    expect(
      await update("org", {
        profile: { participants: 100 },
        visibility: "private",
      }),
    ).toMatchObject([
      {
        visibility: "private",
        profile: { participants: 100 },
        registration: { mode: "playver" },
      },
    ]);
    expect(
      await update("org", {
        profile: { spectators: null },
        registration: { mode: "none" },
      }),
    ).toMatchObject([
      {
        visibility: "private",
        profile: { participants: 100, spectators: null },
        registration: { mode: "none" },
      },
    ]);
    await db.exec("ROLLBACK");

    await db.exec(
      `INSERT INTO "event"(id,"organizationId") VALUES ('new','org')`,
    );
    expect(await visible()).toEqual([{ id: "old" }]);
    expect(await open()).toEqual([{ id: "old" }]);
    await db.exec(
      `UPDATE "event" SET visibility='public',"activityRegistration"='{"mode":"none"}' WHERE id='new'`,
    );
    expect(await visible()).toHaveLength(2);
    expect(await open()).toHaveLength(1);
    await db.exec(
      `UPDATE "event" SET "activityRegistration"='{"mode":"external","url":"https://example.org"}' WHERE id='new'`,
    );
    expect(await open()).toHaveLength(1);
    await db.exec(
      `UPDATE "event" SET "activityRegistration"='{"mode":"playver"}',lifecycle='ongoing' WHERE id='new'`,
    );
    expect(await open()).toHaveLength(2);
    await db.exec(
      `UPDATE "event" SET visibility='private' WHERE id='old'; UPDATE "event" SET status='cancelled' WHERE id='new'`,
    );
    expect(await visible()).toEqual([{ id: "new" }]);
    expect(await open()).toHaveLength(0);
    expect((await db.query("SELECT * FROM payment")).rows).toEqual([
      { event_id: "old", amount: 500 },
    ]);
    await db.exec(`BEGIN; UPDATE "event" SET visibility='public'; ROLLBACK`);
    expect(
      (
        await db.query<{ kind: string }>(
          "SELECT kind FROM activity_changes ORDER BY id",
        )
      ).rows.map((r) => r.kind),
    ).toEqual(["created", "updated", "updated", "status", "updated", "status"]);
  } finally {
    await db.close();
  }
}, 30000);
