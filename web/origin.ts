/** Only public HTTPS download links can be included in the guest bundle. */
export function appDownloadUrl(value?: string) {
  const url = URL.parse(value ?? "");
  return url?.protocol === "https:" && !url.username && !url.password
    ? url.href
    : "";
}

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
