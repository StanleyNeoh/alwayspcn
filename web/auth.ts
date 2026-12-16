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
  async function account(request: Request): Promise<Account | null> {
    if (!auth) return null;
    const result = await auth.api.getSession({ headers: request.headers });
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
      request.headers.get("origin") !== new URL(options.baseURL).origin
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
        },
        {
          headers: { "Cache-Control": "private, no-store" },
        },
      );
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
    const url = options.baseURL + pathname.slice("/api/auth".length) + search;
    if (!callback && request.headers.get("origin") !== new URL(url).origin)
      return new Response(null, { status: 403 });
    return auth.handler(
      new Request(url, {
        method: request.method,
        headers: request.headers,
        body: request.body,
      }),
    );
  }
  return { account, protect, handle };
}
