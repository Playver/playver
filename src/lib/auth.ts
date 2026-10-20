// Server-only Better Auth instance — session checks in Server Components/
// actions use `auth.api.getSession({ headers })` from here. The Client
// Component counterpart (signIn/signUp/signOut/useSession) is auth-client.ts;
// don't import this file into a "use client" component.
//
// Email/password accounts must verify their email before they can sign in:
// sign-up creates the account and emails a link, but no session; the link
// (/api/auth/verify-email, valid 1 hour) marks the email verified, signs
// them in, and lands on /auth/verify-email. Signing in unverified is
// refused and the form re-sends the link. Google accounts arrive already
// verified. Signing up with an email that already has an account is
// refused (hooks.before), and so is changing to one.
// See src/lib/account-security.ts for the email throttling and why a
// never-verified password is dropped when Google is linked.
import { betterAuth } from "better-auth";
import { APIError, createAuthMiddleware, getSessionFromCtx } from "better-auth/api";
import { Pool } from "@neondatabase/serverless";
import {
  sendWelcomeEmail,
  sendVerifyEmail,
  sendResetPasswordEmail,
  sendEmailChangeApprovalEmail,
  sendVerifyNewEmail,
  sendEmailChangedNoticeEmail,
} from "@/lib/emails";
import { claimSecurityEmail, emailTokenPayload, markEmailVerified, stripUnprovenPassword } from "@/lib/account-security";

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
      // The reset link went to their inbox, so this also proves the email
      // (and replaces any password someone else chose for it).
      await markEmailVerified(user.id);
    },
  },
  hooks: {
    // An email can only have one account. Better Auth would otherwise
    // answer a duplicate sign-up with a fake success; we tell them instead,
    // and the form points them to sign-in / "Forgot password?".
    before: createAuthMiddleware(async (ctx) => {
      if (ctx.path !== "/sign-up/email" && ctx.path !== "/change-email") return;
      if (ctx.path === "/change-email") {
        // Google accounts keep Google's (already verified) email; changing
        // it here would split their sign-in from their Playver email.
        const session = await getSessionFromCtx(ctx);
        const accounts = session ? await ctx.context.internalAdapter.findAccounts(session.user.id) : [];
        if (accounts.some((a) => a.providerId !== "credential")) {
          throw new APIError("FORBIDDEN", {
            code: "EMAIL_MANAGED_BY_GOOGLE",
            message: "This account signs in with Google, so its email can't be changed here.",
          });
        }
      }
      const field = ctx.path === "/change-email" ? ctx.body?.newEmail : ctx.body?.email;
      const email = typeof field === "string" ? field.trim().toLowerCase() : "";
      if (email && (await ctx.context.internalAdapter.findUserByEmail(email))) {
        throw new APIError("UNPROCESSABLE_ENTITY", {
          code: "USER_ALREADY_EXISTS",
          message: "An account with this email already exists.",
        });
      }
    }),
  },
  emailVerification: {
    sendOnSignUp: true,
    // Off: the sign-in form requests the link itself (SignInForm.tsx) so it
    // can carry the right return page.
    sendOnSignIn: false,
    autoSignInAfterVerification: true,
    expiresIn: 60 * 60,
    // Also used for the new address during an email change (user.email is
    // then the new address and the token carries `updateTo`).
    sendVerificationEmail: async ({ user, url, token }) => {
      const isEmailChange = Boolean(emailTokenPayload(token).updateTo);
      const allowed = isEmailChange
        ? await claimSecurityEmail(user.id, "change-confirm", user.email)
        : await claimSecurityEmail(user.id, "verify");
      if (!allowed) return;
      if (isDev) console.log(`[auth] verification link for ${user.email}: ${url}`);
      const send = isEmailChange ? sendVerifyNewEmail : sendVerifyEmail;
      await send(user.email, { userName: user.name || "there", url }).catch((err) =>
        logSecurityEmailError("verification", err)
      );
    },
    afterEmailVerification: async (user, request) => {
      const payload = emailTokenPayload(request ? new URL(request.url).searchParams.get("token") : null);
      if (payload.updateTo && payload.email) {
        // Email change finished: tell the old address.
        sendEmailChangedNoticeEmail(payload.email, { userName: user.name || "there", newEmail: user.email }).catch(
          (err) => logSecurityEmailError("email-changed", err)
        );
        return;
      }
      sendWelcomeEmail(user.email, { userName: user.name ?? "Athlete" }).catch(() => {});
    },
  },
  // Changing your email (Account Settings): if the current email is
  // verified, the current address must approve first; the new address then
  // gets a confirmation link, and the account switches only once that's
  // clicked. Until then the old email stays in place.
  user: {
    changeEmail: {
      enabled: true,
      sendChangeEmailConfirmation: async ({ user, newEmail, url }) => {
        if (!(await claimSecurityEmail(user.id, "change", newEmail))) return;
        if (isDev) console.log(`[auth] change-email approval link for ${user.email}: ${url}`);
        await sendEmailChangeApprovalEmail(user.email, { userName: user.name || "there", newEmail, url }).catch(
          (err) => logSecurityEmailError("change-email approval", err)
        );
      },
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
