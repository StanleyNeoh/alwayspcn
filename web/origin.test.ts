import { expect, test } from "bun:test";
import { appDownloadUrl } from "./origin";

test("mobile links preserve public HTTPS listing parameters and omit invalid or credentialed URLs", () => {
  const link =
    "https://example.org/store/apps/details?id=sg.alwayspcn.app&hl=en";
  expect(appDownloadUrl(link)).toBe(link);
  for (const value of [
    undefined,
    "",
    "broken",
    "/local",
    "http://example.org",
    "javascript:alert(1)",
    "https://user:password@example.org",
  ]) {
    expect(appDownloadUrl(value)).toBe("");
  }
});
