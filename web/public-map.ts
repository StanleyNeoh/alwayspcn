export function nationalMap() {
  try {
    return process.env.ALWAYSPCN_PUBLIC_AREA === "singapore";
  } catch {
    return false;
  }
}
