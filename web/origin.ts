// Web and installed clients share the same origin-root API.
export function applicationOrigin(value: string, allowHttpLoopback = false) {
  const url = new URL(value);
  const local =
    allowHttpLoopback &&
    url.protocol === "http:" &&
    ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if (
    (!local && url.protocol !== "https:") ||
    url.username ||
    url.password ||
    url.href !== url.origin + "/"
  )
    throw Error(
      "Use an HTTPS origin without a path, credentials, query or fragment",
    );
  return url.origin;
}
