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
if (google && (!APCN_AUTH_DATABASE_URL || !APCN_URL || !BETTER_AUTH_SECRET))
  throw new Error(
    "Set APCN_AUTH_DATABASE_URL, APCN_URL and BETTER_AUTH_SECRET before enabling Google sign-in",
  );

const site = new URL(APCN_URL ?? "http://localhost:3000/");
if (!site.pathname.endsWith("/")) site.pathname += "/";
if (
  site.protocol !== "https:" &&
  !["localhost", "127.0.0.1"].includes(site.hostname)
)
  throw new Error("Use HTTPS for remote sign-in");

export const authPool = google
  ? new Pool({ connectionString: APCN_AUTH_DATABASE_URL })
  : undefined;
export const sessions = await createSessions(
  google
    ? {
        baseURL: new URL("api/auth", site).href,
        database: authPool!,
        secret: BETTER_AUTH_SECRET,
        advanced: {
          cookiePrefix: "alwayspcn",
          defaultCookieAttributes: { path: site.pathname },
        },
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
