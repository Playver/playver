// Server-only helpers behind the email-verification / password-reset flow
// configured in auth.ts.
//
// - claimSecurityEmail(): per-account throttle on verification/reset emails
//   (1 a minute, 5 a day per kind). Better Auth's own rate limit is per IP
//   and kept in memory per serverless instance, so on its own it wouldn't
//   stop someone flooding a victim's inbox from many IPs.
// - Unproven passwords: a password set by someone who never proved they own
//   the email must not survive the real owner taking the account over —
//   otherwise an attacker could sign up with your address first, wait for
//   you to verify (or sign in with Google), then log in with their password.
//   markContested()/stripUnprovenPassword() handle that.
//
// Self-creating table ("auth_email_send"), same pattern as organization_media.
import { pool } from "@/lib/db";

export type SecurityEmailKind = "verify" | "reset" | "existing" | "contested";

let ensurePromise: Promise<void> | null = null;
function ensureTable() {
  if (!ensurePromise) {
    ensurePromise = pool
      .query(`
        CREATE TABLE IF NOT EXISTS "auth_email_send" (
          id TEXT PRIMARY KEY,
          "userId" TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
          kind TEXT NOT NULL,
          "sentAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `)
      .then(() =>
        pool.query(`CREATE INDEX IF NOT EXISTS "auth_email_send_user_idx" ON "auth_email_send" ("userId", kind, "sentAt" DESC)`)
      )
      .then(() => undefined)
      .catch((err) => {
        ensurePromise = null;
        throw err;
      });
  }
  return ensurePromise;
}

/** True when an email of this kind may go out now (and records it). */
export async function claimSecurityEmail(userId: string, kind: Exclude<SecurityEmailKind, "contested">): Promise<boolean> {
  try {
    await ensureTable();
    const res = await pool.query(
      `INSERT INTO "auth_email_send" (id, "userId", kind)
       SELECT $1, $2, $3
       WHERE NOT EXISTS (
         SELECT 1 FROM "auth_email_send" WHERE "userId" = $2 AND kind = $3 AND "sentAt" > NOW() - INTERVAL '60 seconds'
       )
       AND (SELECT COUNT(*) FROM "auth_email_send" WHERE "userId" = $2 AND kind = $3 AND "sentAt" > NOW() - INTERVAL '24 hours') < 5
       RETURNING id`,
      [crypto.randomUUID(), userId, kind]
    );
    if (Math.random() < 0.02) {
      pool.query(`DELETE FROM "auth_email_send" WHERE kind <> 'contested' AND "sentAt" < NOW() - INTERVAL '2 days'`).catch(() => {});
    }
    return (res.rowCount ?? 0) > 0;
  } catch (err) {
    // Don't lock people out of verifying because the throttle table hiccuped.
    console.error("[account-security] throttle check failed, sending anyway:", err);
    return true;
  }
}

/**
 * Someone tried to sign up with the email of an account that isn't verified
 * yet. Whoever verifies it next must not inherit the first sign-up's password.
 */
export async function markContested(userId: string): Promise<void> {
  await ensureTable();
  await pool.query(
    `INSERT INTO "auth_email_send" (id, "userId", kind)
     SELECT $1, $2, 'contested'
     WHERE NOT EXISTS (SELECT 1 FROM "auth_email_send" WHERE "userId" = $2 AND kind = 'contested')`,
    [crypto.randomUUID(), userId]
  );
}

/** Called just before an email is marked verified by its verification link. */
export async function stripPasswordIfContested(userId: string): Promise<void> {
  await ensureTable();
  const res = await pool.query(
    `DELETE FROM "auth_email_send" WHERE "userId" = $1 AND kind = 'contested' RETURNING id`,
    [userId]
  );
  if ((res.rowCount ?? 0) > 0) await stripUnprovenPassword(userId);
}

/**
 * Removes the password (and any sessions) of an account whose email was
 * never verified. The verified owner then signs in via their link / Google,
 * and sets their own password with "Forgot password?".
 */
export async function stripUnprovenPassword(userId: string): Promise<void> {
  const user = await pool.query(`SELECT "emailVerified" FROM "user" WHERE id = $1`, [userId]);
  if (!user.rows[0] || user.rows[0].emailVerified) return;
  await pool.query(`DELETE FROM "account" WHERE "userId" = $1 AND "providerId" = 'credential'`, [userId]);
  await pool.query(`DELETE FROM "session" WHERE "userId" = $1`, [userId]);
}

/** The reset link was emailed to the address, so using it proves ownership. */
export async function markEmailVerified(userId: string): Promise<void> {
  await pool.query(`UPDATE "user" SET "emailVerified" = true, "updatedAt" = NOW() WHERE id = $1 AND "emailVerified" = false`, [userId]);
  await ensureTable();
  await pool.query(`DELETE FROM "auth_email_send" WHERE "userId" = $1 AND kind = 'contested'`, [userId]);
}

/** How many ways the account has to sign in (password, Google, …). */
export async function countSignInMethods(userId: string): Promise<number> {
  const res = await pool.query(
    `SELECT COUNT(*)::int AS n FROM "account" WHERE "userId" = $1 AND ("providerId" <> 'credential' OR password IS NOT NULL)`,
    [userId]
  );
  return res.rows[0]?.n ?? 0;
}
