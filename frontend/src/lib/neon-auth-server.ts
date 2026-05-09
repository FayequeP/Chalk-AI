import { createNeonAuth } from "@neondatabase/auth/next/server";

let auth: ReturnType<typeof createNeonAuth> | null = null;

export function getNeonAuth() {
  if (auth) {
    return auth;
  }

  const baseUrl =
    process.env.NEON_AUTH_BASE_URL ??
    process.env.NEXT_PUBLIC_NEON_AUTH_BASE_URL;
  const cookieSecret = process.env.NEON_AUTH_COOKIE_SECRET;

  if (!baseUrl) {
    throw new Error(
      "NEON_AUTH_BASE_URL is required in frontend/.env.local for Neon Auth API routes.",
    );
  }

  if (!cookieSecret || cookieSecret.length < 32) {
    throw new Error(
      "NEON_AUTH_COOKIE_SECRET must be at least 32 characters for Neon Auth API routes.",
    );
  }

  auth = createNeonAuth({
    baseUrl,
    cookies: {
      secret: cookieSecret,
    },
  });

  return auth;
}
