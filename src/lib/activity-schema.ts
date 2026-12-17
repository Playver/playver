// One transaction, serialized across cold starts. Legacy events remain public.
// Capture updates from existing edit, postponement and cancellation paths too.
export const activityDDL = `
DO $migration$
BEGIN
  PERFORM pg_advisory_xact_lock(461316213);
  IF to_regclass('activity_changes') IS NOT NULL THEN RETURN; END IF;
  ALTER TABLE "event"
    ADD COLUMN visibility text NOT NULL DEFAULT 'public' CHECK (visibility IN ('public','private')),
    ADD COLUMN "activityProfile" jsonb NOT NULL DEFAULT '{}',
    ADD COLUMN "activityRegistration" jsonb NOT NULL DEFAULT '{"mode":"playver"}',
    ADD COLUMN lifecycle text CHECK (lifecycle IN ('draft','scheduled','ongoing','completed','cancelled'));
  ALTER TABLE "event" ALTER COLUMN visibility SET DEFAULT 'private';
  CREATE TABLE activity_changes (
    id bigserial PRIMARY KEY, event_id text NOT NULL, organization_id text NOT NULL,
    kind text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
    processed_at timestamptz
  );
  CREATE FUNCTION record_activity_change() RETURNS trigger LANGUAGE plpgsql AS $body$
  BEGIN
    IF NEW.status = 'cancelled' THEN NEW.lifecycle := 'cancelled'; END IF;
    IF NEW."organizationId" IS NOT NULL THEN
      INSERT INTO activity_changes(event_id,organization_id,kind)
      VALUES (NEW.id,NEW."organizationId",CASE
        WHEN TG_OP = 'INSERT' THEN 'created'
        WHEN OLD.lifecycle IS DISTINCT FROM NEW.lifecycle OR OLD.status IS DISTINCT FROM NEW.status THEN 'status'
        ELSE 'updated' END);
    END IF;
    RETURN NEW;
  END;
  $body$;
  CREATE TRIGGER activity_changed BEFORE INSERT OR UPDATE ON "event"
    FOR EACH ROW EXECUTE FUNCTION record_activity_change();
END;
$migration$;`;

// Legacy reads can run before the first activity write initializes the schema.
export function publicEvent(alias: string) {
  return `COALESCE(to_jsonb(${alias})->>'visibility','public') = 'public'`;
}
export function registrationOpen(alias: string) {
  return `(${publicEvent(alias)} AND COALESCE(to_jsonb(${alias})->'activityRegistration'->>'mode','playver') = 'playver' AND ${alias}.status = 'active' AND COALESCE(to_jsonb(${alias})->>'lifecycle','scheduled') NOT IN ('completed','cancelled'))`;
}
