// User-account-level emails (not tied to a specific event/team/tournament):
// welcome on sign-up, email verification / password reset, and
// org-role-change notifications.
import { resend, securityResend, FROM, BASE_URL, layout, ctaButton, detail, detailTable, escapeHtml } from "./_shared";

// ── Welcome (new sign-up) ────────────────────────────────────────────────────

export async function sendWelcomeEmail(to: string, data: { userName: string }) {
  const userName = escapeHtml(data.userName);
  const html = layout(`
    <p style="margin:0 0 6px;font-size:13px;font-weight:700;text-transform:uppercase;letter-spacing:.08em;color:#e21d12;">Welcome to Playver</p>
    <h1 style="margin:0 0 24px;font-size:26px;font-weight:900;color:#18181b;line-height:1.2;">Hey ${userName}, let's play! 🏅</h1>
    <p style="margin:0 0 16px;font-size:15px;color:#52525b;line-height:1.6;">Your Playver account is ready. Here's what you can do:</p>

    <table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:24px;">
      <tr><td style="padding:8px 0;font-size:14px;color:#3f3f46;">🏟&nbsp;&nbsp;<strong>Join events</strong> — find pickup games, tournaments, and open gyms near you.</td></tr>
      <tr><td style="padding:8px 0;font-size:14px;color:#3f3f46;">👥&nbsp;&nbsp;<strong>Join a team</strong> — team up with other athletes in your sport.</td></tr>
      <tr><td style="padding:8px 0;font-size:14px;color:#3f3f46;">📅&nbsp;&nbsp;<strong>Get reminders</strong> — we'll ping you 24 h and 2 h before every event you join.</td></tr>
    </table>

    <center>${ctaButton(`${BASE_URL}/events`, "Browse events →")}</center>
  `);

  await resend.emails.send({ from: FROM, to, subject: `Welcome to Playver, ${data.userName}!`, html });
}

// ── Account security (verify email, reset password) ──────────────────────────
// Links are single-purpose and expire (see src/lib/auth.ts). Resend returns
// errors instead of throwing, so these surface them for the caller to log.

async function sendSecurityEmail(to: string, subject: string, html: string) {
  const { error } = await securityResend(to).emails.send({ from: FROM, to, subject, html });
  if (error) throw new Error(`Resend: ${error.message}`);
}

const ignoreNote = (what: string) =>
  `<p style="margin:28px 0 0;font-size:13px;color:#a1a1aa;line-height:1.6;">If you didn't ${what}, you can ignore this email — nothing will change.</p>`;

export async function sendVerifyEmail(to: string, data: { userName: string; url: string }) {
  const html = layout(`
    <p style="margin:0 0 6px;font-size:13px;font-weight:700;text-transform:uppercase;letter-spacing:.08em;color:#e21d12;">Confirm your email</p>
    <h1 style="margin:0 0 24px;font-size:26px;font-weight:900;color:#18181b;line-height:1.2;">Hi ${escapeHtml(data.userName)}, one last step.</h1>
    <p style="margin:0;font-size:15px;color:#52525b;line-height:1.6;">Confirm that this is your email address to finish creating your Playver account. The link works once and expires in 1 hour.</p>
    <center>${ctaButton(escapeHtml(data.url), "Confirm my email →")}</center>
    ${ignoreNote("create a Playver account")}
  `);
  await sendSecurityEmail(to, "Confirm your email for Playver", html);
}

export async function sendResetPasswordEmail(to: string, data: { userName: string; url: string }) {
  const html = layout(`
    <p style="margin:0 0 6px;font-size:13px;font-weight:700;text-transform:uppercase;letter-spacing:.08em;color:#e21d12;">Password reset</p>
    <h1 style="margin:0 0 24px;font-size:26px;font-weight:900;color:#18181b;line-height:1.2;">Choose a new password</h1>
    <p style="margin:0;font-size:15px;color:#52525b;line-height:1.6;">Hi ${escapeHtml(data.userName)}, use the button below to set a new password for your Playver account. The link works once and expires in 1 hour. Setting a new password signs you out everywhere else.</p>
    <center>${ctaButton(escapeHtml(data.url), "Set a new password →")}</center>
    ${ignoreNote("ask to reset your password")}
  `);
  await sendSecurityEmail(to, "Reset your Playver password", html);
}

// ── Email change (Account Settings) ──────────────────────────────────────────
// 1. approval link to the current address, 2. confirmation link to the new
// one, 3. notice to the old address once the switch is done.

export async function sendEmailChangeApprovalEmail(to: string, data: { userName: string; newEmail: string; url: string }) {
  const html = layout(`
    <p style="margin:0 0 6px;font-size:13px;font-weight:700;text-transform:uppercase;letter-spacing:.08em;color:#e21d12;">Email change request</p>
    <h1 style="margin:0 0 24px;font-size:26px;font-weight:900;color:#18181b;line-height:1.2;">Approve your new email address</h1>
    <p style="margin:0;font-size:15px;color:#52525b;line-height:1.6;">Hi ${escapeHtml(data.userName)}, someone signed in to your Playver account asked to change its email to <strong>${escapeHtml(data.newEmail)}</strong>. If that was you, approve it below — we'll then send a confirmation link to the new address. The link works once and expires in 1 hour.</p>
    <center>${ctaButton(escapeHtml(data.url), "Approve the change →")}</center>
    <p style="margin:28px 0 0;font-size:13px;color:#a1a1aa;line-height:1.6;">If you didn't ask for this, don't click the button — your email stays the same. We recommend changing your password.</p>
  `);
  await sendSecurityEmail(to, "Approve your new Playver email address", html);
}

export async function sendVerifyNewEmail(to: string, data: { userName: string; url: string }) {
  const html = layout(`
    <p style="margin:0 0 6px;font-size:13px;font-weight:700;text-transform:uppercase;letter-spacing:.08em;color:#e21d12;">Confirm your new email</p>
    <h1 style="margin:0 0 24px;font-size:26px;font-weight:900;color:#18181b;line-height:1.2;">Hi ${escapeHtml(data.userName)}, one last step.</h1>
    <p style="margin:0;font-size:15px;color:#52525b;line-height:1.6;">Confirm that this is your email address to start using it for your Playver account. Until you do, your account keeps its previous email. The link works once and expires in 1 hour.</p>
    <center>${ctaButton(escapeHtml(data.url), "Confirm my new email →")}</center>
    ${ignoreNote("ask to change your Playver email")}
  `);
  await sendSecurityEmail(to, "Confirm your new email for Playver", html);
}

export async function sendEmailChangedNoticeEmail(to: string, data: { userName: string; newEmail: string }) {
  const html = layout(`
    <p style="margin:0 0 6px;font-size:13px;font-weight:700;text-transform:uppercase;letter-spacing:.08em;color:#e21d12;">Account update</p>
    <h1 style="margin:0 0 24px;font-size:26px;font-weight:900;color:#18181b;line-height:1.2;">Your email address was changed</h1>
    <p style="margin:0;font-size:15px;color:#52525b;line-height:1.6;">Hi ${escapeHtml(data.userName)}, your Playver account now uses <strong>${escapeHtml(data.newEmail)}</strong>. This address will no longer receive emails about your account.</p>
    <p style="margin:16px 0 0;font-size:13px;color:#a1a1aa;line-height:1.6;">If you didn't make this change, reset your password from the sign-in page right away and contact the Playver team.</p>
  `);
  await sendSecurityEmail(to, "Your Playver email address was changed", html);
}

// ── Role changed (by admin) ───────────────────────────────────────────────────

function formatRole(role: string) {
  return role === "super_admin" ? "Super Admin" : role.charAt(0).toUpperCase() + role.slice(1);
}

export async function sendRoleChangedEmail(to: string, data: {
  userName: string;
  oldRole: string;
  newRole: string;
}) {
  const newLabel = formatRole(data.newRole);
  const oldLabel = formatRole(data.oldRole);
  const isPromotion = data.newRole === "organizer" || data.newRole === "super_admin";

  const html = layout(`
    <p style="margin:0 0 6px;font-size:13px;font-weight:700;text-transform:uppercase;letter-spacing:.08em;color:#e21d12;">Account update</p>
    <h1 style="margin:0 0 24px;font-size:26px;font-weight:900;color:#18181b;line-height:1.2;">Your role has been updated${isPromotion ? " 🎉" : ""}.</h1>
    <p style="margin:0 0 28px;font-size:15px;color:#52525b;line-height:1.6;">Hi ${data.userName}, a Playver administrator has updated your account role.</p>

    ${detailTable(
      detail("📋", "Previous role", oldLabel),
      detail("✅", "New role", newLabel),
    )}

    ${isPromotion ? `<p style="margin:24px 0 0;font-size:14px;color:#52525b;line-height:1.6;">As an <strong>${newLabel}</strong>, you now have access to additional features on Playver.</p>` : ""}

    <center>${ctaButton(`${BASE_URL}/dashboard`, "Go to dashboard →")}</center>
  `);

  await resend.emails.send({
    from: FROM,
    to,
    subject: `Your Playver role has been updated to ${newLabel}`,
    html,
  });
}
