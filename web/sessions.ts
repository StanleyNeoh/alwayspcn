import { applicationOrigin } from "./origin";
import { Pool } from "pg";
import { createSessions } from "./auth";

const {
  APCN_AUTH_DATABASE_URL,
  APCN_URL,
  GOOGLE_CLIENT_ID,
  GOOGLE_CLIENT_SECRET,
  BETTER_AUTH_SECRET,
  APCN_ADMIN_IDS,
} = process.env;
const google = GOOGLE_CLIENT_ID && GOOGLE_CLIENT_SECRET;
if (process.env.APCN_REQUIRE_ACCOUNTS === "true" || google) {
  const missing = [
    "APCN_AUTH_DATABASE_URL",
    "APCN_URL",
    "GOOGLE_CLIENT_ID",
    "GOOGLE_CLIENT_SECRET",
    "BETTER_AUTH_SECRET",
  ].filter((key) => !process.env[key]?.trim());
  if (missing.length)
    throw new Error(
      `Missing runtime settings for Google sign-in: ${missing.join(", ")}`,
    );
}

const origin = APCN_URL && applicationOrigin(APCN_URL, true);

export const authPool = google
  ? new Pool({ connectionString: APCN_AUTH_DATABASE_URL })
  : undefined;
export const sessions = await createSessions(
  google
    ? {
        baseURL: origin + "/api/auth",
        database: authPool!,
        secret: BETTER_AUTH_SECRET,
        advanced: { cookiePrefix: "alwayspcn" },
        account: {
          accountLinking: { enabled: false },
          encryptOAuthTokens: true,
        },
        session: {
          expiresIn: 86400,
          disableSessionRefresh: true,
          storeSessionInDatabase: true,
        },
        socialProviders: {
          google: {
            clientId: GOOGLE_CLIENT_ID!,
            clientSecret: GOOGLE_CLIENT_SECRET!,
            prompt: "select_account",
          },
        },
      }
    : null,
  APCN_ADMIN_IDS?.split(",").map((id) => id.trim()) ?? [],
);
