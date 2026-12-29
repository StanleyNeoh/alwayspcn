// Keep explicit research deployments intact. New checkouts follow the latest
// validated snapshot and use the packaged release until their first refresh.
if (
  !process.env.ALWAYSPCN_PUBLIC_GRAPH &&
  !process.env.PCN_DATABASE_URL &&
  (!process.env.ALWAYSPCN_PUBLIC_AREA ||
    process.env.ALWAYSPCN_PUBLIC_AREA === "singapore")
) {
  process.env.ALWAYSPCN_PUBLIC_GRAPH = "current";
}
if (process.env.ALWAYSPCN_PUBLIC_GRAPH === "current")
  process.env.ALWAYSPCN_PUBLIC_AREA = "singapore";
