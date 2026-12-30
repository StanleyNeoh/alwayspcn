import { applicationOrigin } from "../web/origin";

export function client(
  site: string,
  send: (url: string, init: RequestInit) => Promise<Response> = fetch,
) {
  const origin = applicationOrigin(site);
  let token = "";
  function request(path: string, init: RequestInit = {}) {
    if (!/^[\w/-]+(\?.*)?$/.test(path)) throw Error("Invalid API path");
    const headers = new Headers(init.headers);
    if (token) headers.set("Authorization", "Bearer " + token);
    if (init.body) {
      headers.set("Origin", origin);
      headers.set("Content-Type", "application/json");
    }
    return send(origin + "/api/" + path, {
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
    origin,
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
