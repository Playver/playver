// Server-only helpers behind the email-verification / password-reset flow
// configured in auth.ts.
//
// - claimSecurityEmail(): per-account throttle on verification/reset emails
//   (1 a minute, 5 a day per kind). Better Auth's own rate limit is per IP
//   and kept in memory per serverless instance, so on its own it wouldn't
//   stop someone flooding a victim's inbox from many IPs.
// - Unproven passwords: a password set by someone who never proved they own
//   the email must not survive the real owner taking the account over —
//   otherwise an attacker could sign up with your address first, then once
//   you sign in with Google, log in with their password.
//   stripUnprovenPassword() handles that; a password reset (which proves the
//   email) replaces it too.
//
// Self-creating table ("auth_email_send"), same pattern as organization_media.
import { pool } from "@/lib/db";

export type SecurityEmailKind = "verify" | "reset" | "change" | "change-confirm";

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

/**
 * True when an email of this kind may go out now (and records it). With a
 * `target` (the address an email-change link goes to), the once-a-minute
 * limit is per address — so fixing a typo in the new address isn't blocked
 * — while the daily cap of 5 still counts every address together.
 */
export async function claimSecurityEmail(userId: string, kind: SecurityEmailKind, target?: string): Promise<boolean> {
  const stored = target ? `${kind}:${target.toLowerCase()}` : kind;
  try {
    await ensureTable();
    const res = await pool.query(
      `INSERT INTO "auth_email_send" (id, "userId", kind)
       SELECT $1, $2, $3
       WHERE NOT EXISTS (
         SELECT 1 FROM "auth_email_send" WHERE "userId" = $2 AND kind = $3 AND "sentAt" > NOW() - INTERVAL '60 seconds'
       )
       AND (
         SELECT COUNT(*) FROM "auth_email_send"
         WHERE "userId" = $2 AND (kind = $4 OR kind LIKE $4 || ':%') AND "sentAt" > NOW() - INTERVAL '24 hours'
       ) < 5
       RETURNING id`,
      [crypto.randomUUID(), userId, stored, kind]
    );
    if (Math.random() < 0.02) {
      pool.query(`DELETE FROM "auth_email_send" WHERE "sentAt" < NOW() - INTERVAL '2 days'`).catch(() => {});
    }
    return (res.rowCount ?? 0) > 0;
  } catch (err) {
    // Don't lock people out of verifying because the throttle table hiccuped.
    console.error("[account-security] throttle check failed, sending anyway:", err);
    return true;
  }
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
}

/**
 * Reads the payload of a Better Auth email-verification token (already
 * signature-checked by Better Auth before any hook sees it). `updateTo` is
 * set when the link is part of an email change rather than a sign-up.
 */
export function emailTokenPayload(token: string | null | undefined): { email?: string; updateTo?: string; requestType?: string } {
  try {
    return JSON.parse(Buffer.from((token ?? "").split(".")[1] ?? "", "base64url").toString("utf8"));
  } catch {
    return {};
  }
}

/** Whether the account signs in with Google (or any other social login). */
export async function hasSocialLogin(userId: string): Promise<boolean> {
  const res = await pool.query(
    `SELECT 1 FROM "account" WHERE "userId" = $1 AND "providerId" <> 'credential' LIMIT 1`,
    [userId]
  );
  return (res.rowCount ?? 0) > 0;
}
