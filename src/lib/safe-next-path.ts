// Where to send someone after sign-in / sign-up / email verification. Only
// same-site paths are allowed ("/events/abc"), never "https://evil.com",
// "//evil.com" or "/\evil.com" (browsers treat the last two as other sites),
// so a crafted ?callbackUrl= link can't bounce people off Playver.
export function safeNextPath(value: string | null | undefined, fallback = "/dashboard"): string {
  if (!value || typeof value !== "string") return fallback;
  if (!value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) return fallback;
  if (/[\u0000-\u001f\\]/.test(value)) return fallback;
  return value;
}
