// Server-only Better Auth instance — session checks in Server Components/
// actions use `auth.api.getSession({ headers })` from here. The Client
// Component counterpart (signIn/signUp/signOut/useSession) is auth-client.ts;
// don't import this file into a "use client" component.
//
// Email/password accounts must verify their email before they can sign in:
// sign-up creates the account and emails a link, but no session; the link
// (/api/auth/verify-email, valid 1 hour) marks the email verified, signs
// them in, and lands on /auth/verify-email. Signing in unverified re-sends
// the link instead. Google accounts arrive already verified. See
// src/lib/account-security.ts for the throttling and the protections
// against someone signing up with another person's email first.
import { betterAuth } from "better-auth";
import { Pool } from "@neondatabase/serverless";
import {
  sendWelcomeEmail,
  sendVerifyEmail,
  sendResetPasswordEmail,
  sendExistingAccountEmail,
} from "@/lib/emails";
import {
  claimSecurityEmail,
  markContested,
  markEmailVerified,
  stripPasswordIfContested,
  stripUnprovenPassword,
} from "@/lib/account-security";

const appURL = process.env.BETTER_AUTH_URL ?? "http://localhost:3000";
const isDev = process.env.NODE_ENV !== "production";

function logSecurityEmailError(what: string, err: unknown) {
  console.error(`[auth] failed to send ${what} email:`, err);
}

export const auth = betterAuth({
  baseURL: appURL,
  secret: process.env.BETTER_AUTH_SECRET,
  trustedOrigins: [
    appURL,
    process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : undefined,
    "https://playver.ca",
    "https://www.playver.ca",
    "https://staging.playver.ca",
    "http://localhost:3000",
    "http://localhost:3001",
  ].filter((v): v is string => Boolean(v)),
  database: new Pool({ connectionString: process.env.DATABASE_URL }),
  emailAndPassword: {
    enabled: true,
    requireEmailVerification: true,
    minPasswordLength: 8,
    resetPasswordTokenExpiresIn: 60 * 60,
    revokeSessionsOnPasswordReset: true,
    sendResetPassword: async ({ user, url }) => {
      if (!(await claimSecurityEmail(user.id, "reset"))) return;
      if (isDev) console.log(`[auth] reset-password link for ${user.email}: ${url}`);
      await sendResetPasswordEmail(user.email, { userName: user.name || "there", url }).catch((err) =>
        logSecurityEmailError("reset-password", err)
      );
    },
    onPasswordReset: async ({ user }) => {
      // The reset link went to their inbox, so this also proves the email.
      await markEmailVerified(user.id);
    },
    // Sign-up with an email that already has an account gets the same
    // response as a new one (no way to probe who's registered).
    onExistingUserSignUp: async ({ user }) => {
      if (!user.emailVerified) {
        // Not verified yet: whoever verifies it next mustn't inherit the
        // password the first sign-up chose (it may not have been them).
        await markContested(user.id);
        await auth.api
          .sendVerificationEmail({ body: { email: user.email, callbackURL: "/auth/verify-email" } })
          .catch((err) => logSecurityEmailError("verification", err));
        return;
      }
      if (!(await claimSecurityEmail(user.id, "existing"))) return;
      await sendExistingAccountEmail(user.email, { userName: user.name || "there" }).catch((err) =>
        logSecurityEmailError("existing-account", err)
      );
    },
  },
  emailVerification: {
    sendOnSignUp: true,
    sendOnSignIn: true,
    autoSignInAfterVerification: true,
    expiresIn: 60 * 60,
    sendVerificationEmail: async ({ user, url }) => {
      if (!(await claimSecurityEmail(user.id, "verify"))) return;
      if (isDev) console.log(`[auth] verification link for ${user.email}: ${url}`);
      await sendVerifyEmail(user.email, { userName: user.name || "there", url }).catch((err) =>
        logSecurityEmailError("verification", err)
      );
    },
    beforeEmailVerification: async (user) => {
      await stripPasswordIfContested(user.id);
    },
    afterEmailVerification: async (user) => {
      sendWelcomeEmail(user.email, { userName: user.name ?? "Athlete" }).catch(() => {});
    },
  },
  socialProviders: {
    google: {
      clientId: process.env.GOOGLE_CLIENT_ID ?? "",
      clientSecret: process.env.GOOGLE_CLIENT_SECRET ?? "",
    },
  },
  databaseHooks: {
    user: {
      create: {
        after: async (user) => {
          // Email/password sign-ups get their welcome once they verify
          // (afterEmailVerification above); Google sign-ups are verified now.
          if (user.email && user.emailVerified) {
            sendWelcomeEmail(user.email, { userName: user.name ?? "Athlete" }).catch(() => {});
          }
        },
      },
    },
    account: {
      create: {
        after: async (account) => {
          // Google is being linked to an existing account whose email was
          // never verified: Google proves the email, the old password doesn't,
          // so drop it before Better Auth marks the email verified.
          if (account.providerId !== "credential") await stripUnprovenPassword(account.userId);
        },
      },
    },
  },
});
