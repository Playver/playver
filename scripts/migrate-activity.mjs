// node scripts/migrate-activity.mjs
//
// Activities (ActiveCollab 213) — the SQL lives in migrate-activity.sql next
// to this file (also read by src/lib/activity.test.ts, so tests run exactly
// what ships). Adds event.visibility / lifecycle / activityProfile /
// activityRegistration and the activity_change log + trigger.
//
// Runs against DATABASE_URL only (dev, or staging via
// run-staging-migrations.mjs). It never touches PROD_DATABASE_URL — prod
// gets migrate-activity.sql applied deliberately at release time, with
// approval, BEFORE the code that reads these columns is deployed (the app
// does not create them lazily).
import { Pool } from "@neondatabase/serverless";
import { readFileSync } from "fs";
import { resolve, dirname } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const env = readFileSync(resolve(__dirname, "../.env.local"), "utf8");
const DATABASE_URL = env.match(/^DATABASE_URL=(.+)$/m)?.[1].trim();
if (!DATABASE_URL) { console.error("DATABASE_URL not found in .env.local"); process.exit(1); }

const SQL = readFileSync(resolve(__dirname, "migrate-activity.sql"), "utf8");

const pool = new Pool({ connectionString: DATABASE_URL });
const client = await pool.connect();
try {
  console.log("Running activity migration against DATABASE_URL...");
  await client.query(SQL);
  const { rows } = await client.query(
    `SELECT visibility, COUNT(*)::int AS n FROM "event" GROUP BY visibility ORDER BY visibility`
  );
  console.log("✓ Done. Events by visibility:", rows.map((r) => `${r.visibility}=${r.n}`).join(", ") || "(none)");
} catch (e) {
  await client.query("ROLLBACK").catch(() => {});
  throw e;
} finally {
  client.release();
  await pool.end();
}
