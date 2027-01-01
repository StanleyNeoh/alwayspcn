import { betterAuth, type BetterAuthOptions } from "better-auth";
import { getMigrations } from "better-auth/db/migration";

export interface Account {
  id: string;
  admin: boolean;
}

export async function createSessions(
  options: (BetterAuthOptions & { baseURL: string }) | null,
  admins: string[],
) {
  if (options) await (await getMigrations(options)).runMigrations();
  const auth = options && betterAuth(options);
  const origin = options ? new URL(options.baseURL).origin : undefined;
  const cookie = auth && (await auth.$context).authCookies.sessionToken.name;
  function headersFor(request: Request) {
    const headers = new Headers(request.headers);
    const authorization = headers.get("authorization");
    if (authorization && cookie) {
      headers.delete("cookie");
      if (/^Bearer [a-zA-Z0-9._%+-]+$/.test(authorization))
        headers.set("cookie", cookie + "=" + authorization.slice(7));
    }
    return headers;
  }
  async function account(request: Request): Promise<Account | null> {
    if (!auth) return null;
    const result = await auth.api.getSession({ headers: headersFor(request) });
    if (!result) return null;
    const id = result.user.id;
    return { id, admin: admins.includes(id) };
  }
  async function protect(
    request: Request,
    permission: "account" | "admin",
    render: (account: Account) => Response | Promise<Response>,
  ) {
    const user = await account(request);
    if (!user) return new Response(null, { status: 401 });
    if (permission === "admin" && !user.admin)
      return new Response(null, { status: 403 });
    if (
      options &&
      !["GET", "HEAD"].includes(request.method) &&
      request.headers.get("origin") !== origin
    )
      return new Response(null, { status: 403 });
    const response = await render(user);
    response.headers.set("Cache-Control", "private, no-store");
    return response;
  }
  async function handle(request: Request) {
    const { pathname, search } = new URL(request.url);
    if (pathname === "/api/session") {
      return Response.json(
        {
          account: await account(request),
          google: !!options?.socialProviders?.google,
          authOrigin: options?.socialProviders?.google ? origin : undefined,
          audience:
            typeof options?.socialProviders?.google === "object"
              ? options.socialProviders.google.clientId
              : undefined,
        },
        {
          headers: { "Cache-Control": "private, no-store" },
        },
      );
    }
    if (pathname === "/api/auth/installed" && request.method === "POST") {
      if (
        !auth ||
        !options ||
        !cookie ||
        !options.socialProviders?.google ||
        request.headers.get("origin") !== origin
      )
        return new Response(null, { status: 403 });
      const token = (await request.json().catch(() => null))?.token;
      if (typeof token !== "string" || !token || token.length > 8192)
        return new Response(null, { status: 400 });
      const response = await auth.api.signInSocial({
        body: { provider: "google", idToken: { token } },
        asResponse: true,
      });
      const signed = response.headers
        .getSetCookie()
        .find((value) => value.startsWith(cookie + "="))
        ?.split(";")[0]
        ?.slice(cookie.length + 1);
      return response.ok && signed
        ? Response.json(
            { signed },
            { headers: { "Cache-Control": "no-store" } },
          )
        : new Response(null, { status: 401 });
    }
    const callback =
      pathname === "/api/auth/callback/google" && request.method === "GET";
    if (
      !auth ||
      !options ||
      (!callback &&
        !(
          request.method === "POST" &&
          ["/api/auth/sign-in/social", "/api/auth/sign-out"].includes(pathname)
        ))
    )
      return new Response(null, { status: 404 });
    const url = new URL(pathname + search, options.baseURL);
    if (!callback && request.headers.get("origin") !== origin)
      return new Response(null, { status: 403 });
    return auth.handler(
      new Request(url, {
        method: request.method,
        headers: headersFor(request),
        body: request.body,
      }),
    );
  }
  return { account, protect, handle };
}
