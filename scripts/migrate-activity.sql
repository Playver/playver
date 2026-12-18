-- Activities (ActiveCollab 213): private/public visibility, draft lifecycle,
-- aggregate audience profile, registration method, and a change log for
-- future commercial matching. Run by scripts/migrate-activity.mjs (dev or
-- staging) — production gets this same file applied deliberately at release
-- time, BEFORE the code that reads these columns deploys.
--
-- Idempotent: safe to re-run. One transaction, serialized by an advisory
-- lock so two concurrent runs can't interleave.
BEGIN;
SELECT pg_advisory_xact_lock(461316213);

-- Existing events keep being public: the column is added with DEFAULT
-- 'public' (which fills every existing row), and only then is the default
-- switched to 'private' so rows inserted afterwards start private unless the
-- insert says otherwise. On a re-run ADD COLUMN IF NOT EXISTS is a no-op, so
-- nothing already private flips back to public.
ALTER TABLE "event" ADD COLUMN IF NOT EXISTS "visibility" text NOT NULL DEFAULT 'public';
ALTER TABLE "event" ALTER COLUMN "visibility" SET DEFAULT 'private';
DO $$ BEGIN
  ALTER TABLE "event" ADD CONSTRAINT "event_visibility_check" CHECK ("visibility" IN ('public','private'));
EXCEPTION WHEN duplicate_object THEN null; END $$;

-- Only 'draft' and 'scheduled' are stored. 'cancelled' comes from the
-- existing event.status column (which drives refunds); 'ongoing' and
-- 'completed' are derived from the dates when read, so they can't go stale.
ALTER TABLE "event" ADD COLUMN IF NOT EXISTS "lifecycle" text NOT NULL DEFAULT 'scheduled';
DO $$ BEGIN
  ALTER TABLE "event" ADD CONSTRAINT "event_lifecycle_check" CHECK ("lifecycle" IN ('draft','scheduled'));
EXCEPTION WHEN duplicate_object THEN null; END $$;

-- Aggregate audience estimates and commercial context (validated by
-- src/lib/activity.ts — never individual participant data).
ALTER TABLE "event" ADD COLUMN IF NOT EXISTS "activityProfile" jsonb NOT NULL DEFAULT '{}'::jsonb;

-- Registration method: none | external (with url) | playver. Separate from
-- the existing "registrationMode" (individual vs team). Existing events used
-- Playver registration.
ALTER TABLE "event" ADD COLUMN IF NOT EXISTS "activityRegistration" jsonb NOT NULL DEFAULT '{"mode":"playver"}'::jsonb;

CREATE INDEX IF NOT EXISTS "event_visibility_idx" ON "event" ("visibility");

-- Change log written in the same transaction as the event write, so a
-- future matching worker never misses or invents a change. Rows only for
-- organization-owned events (legacy personal events aren't eligible).
CREATE TABLE IF NOT EXISTS "activity_change" (
  "id"             bigserial PRIMARY KEY,
  "eventId"        text NOT NULL,
  "organizationId" text NOT NULL,
  "kind"           text NOT NULL CHECK ("kind" IN ('created','updated','status','visibility')),
  "createdAt"      timestamptz NOT NULL DEFAULT NOW(),
  "processedAt"    timestamptz
);
CREATE INDEX IF NOT EXISTS "activity_change_unprocessed_idx" ON "activity_change" ("id") WHERE "processedAt" IS NULL;

CREATE OR REPLACE FUNCTION record_activity_change() RETURNS trigger LANGUAGE plpgsql AS $body$
BEGIN
  IF NEW."organizationId" IS NULL THEN RETURN NULL; END IF;
  INSERT INTO "activity_change" ("eventId", "organizationId", "kind")
  VALUES (NEW.id, NEW."organizationId", CASE
    WHEN TG_OP = 'INSERT' THEN 'created'
    WHEN OLD.status IS DISTINCT FROM NEW.status OR OLD.lifecycle IS DISTINCT FROM NEW.lifecycle THEN 'status'
    WHEN OLD.visibility IS DISTINCT FROM NEW.visibility THEN 'visibility'
    ELSE 'updated' END);
  RETURN NULL;
END;
$body$;

DROP TRIGGER IF EXISTS "activity_changed" ON "event";
CREATE TRIGGER "activity_changed" AFTER INSERT OR UPDATE ON "event"
  FOR EACH ROW EXECUTE FUNCTION record_activity_change();

COMMIT;
