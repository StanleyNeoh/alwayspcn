export function client(
  site: string,
  send: (url: string, init: RequestInit) => Promise<Response> = fetch,
) {
  const base = new URL(site);
  if (
    base.protocol !== "https:" ||
    base.username ||
    base.password ||
    base.search ||
    base.hash
  )
    throw Error("Use an HTTPS application URL");
  if (!base.pathname.endsWith("/")) base.pathname += "/";
  let token = "";
  function request(path: string, init: RequestInit = {}) {
    if (!/^[\w/-]+(\?.*)?$/.test(path)) throw Error("Invalid API path");
    const headers = new Headers(init.headers);
    if (token) headers.set("Authorization", "Bearer " + token);
    if (init.body) {
      headers.set("Origin", base.origin);
      headers.set("Content-Type", "application/json");
    }
    return send(base.href + "api/" + path, {
      ...init,
      headers,
      redirect: "error",
      credentials: "omit",
    });
  }
  async function json(path: string, init?: RequestInit) {
    const result = await request(path, init);
    if (!result.ok) throw Error("Request failed");
    return result.json();
  }
  return {
    request,
    json,
    session(value: string) {
      token = value;
    },
    async logout() {
      const call = request("auth/sign-out", { method: "POST", body: "{}" });
      token = "";
      if (!(await call).ok) throw Error("Could not revoke remote session");
    },
  };
}
