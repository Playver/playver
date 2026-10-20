"use client";

// Locale-prefixed in-app paths handed to Better Auth as callback/redirect
// URLs (it redirects there from /api/auth/*, outside next-intl's routing).
// "en" has no prefix, "fr" gets /fr — see src/i18n/routing.ts.
import { useLocale } from "next-intl";
import { routing } from "@/i18n/routing";

export function useLocalePath() {
  const locale = useLocale();
  const prefix = locale === routing.defaultLocale ? "" : `/${locale}`;
  return (path: string) => `${prefix}${path}`;
}

export function verifyCallbackPath(localePath: (p: string) => string, next: string) {
  return localePath(`/auth/verify-email?next=${encodeURIComponent(next)}`);
}
