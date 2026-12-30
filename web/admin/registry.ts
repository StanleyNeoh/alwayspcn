import { Pool } from "pg";

// Read all version pointers in one statement, including inactive ancestors.
const query = `
with versions as (
 select 'pcn_paths' dataset, version, a.singleton is true active, published_at,
 metadata doc, (metadata->>'sourceBytes')::integer bytes,
 case when current_date - (metadata->>'accessed')::date >= (metadata->>'expireDays')::int then 'expired'
      when current_date - (metadata->>'accessed')::date >= (metadata->>'warnDays')::int then 'stale'
      else 'fresh' end freshness
 from pcn_versions left join pcn_active a using(version)
 union all
 select dataset,version,c.version is not null,published_at,publication,
 octet_length((publication->'data')::text),'no expiry policy'
 from pcn_assessments left join pcn_current_assessment c using(dataset,version)
)
select v.*,checked,case when dataset='pcn_paths' and freshness <> 'expired'
 and doc->'uses' ? 'display' then
 (select jsonb_agg(s) from (select id,name,path_type,walking,cycling from pcn_segments
 where version=v.version and id between 1 and 2147483647 order by id limit 6) s)
 end as sample
 from versions v left join dataset_checks using(dataset,version)
 order by dataset,active desc,published_at desc nulls last,version`;

export function publicUrl(value?: string) {
  if (!value || !URL.canParse(value)) return;
  const url = new URL(value);
  if (url.username || url.password || url.search || url.hash) return;
  if (
    url.protocol === "https:" ||
    (url.protocol === "http:" &&
      ["localhost", "127.0.0.1"].includes(url.hostname))
  )
    return url.href;
}

export async function registry(pool: Pool) {
  const result = await pool.query(query);
  const versions = result.rows.map(
    ({
      dataset,
      version,
      active,
      published_at,
      checked,
      doc,
      bytes,
      freshness,
      sample,
    }) => {
      const definition = doc.definition ?? doc;
      const sources =
        dataset === "pcn_paths"
          ? [doc, doc.supplement, ...Object.values(doc.plan ?? {})]
              .filter(Boolean)
              .map(
                ({
                  attribution,
                  processor,
                  sourceUrl,
                  accessed,
                  sha256,
                  licence,
                  licenceUrl,
                  uses,
                }) => ({
                  attribution,
                  processor,
                  url: publicUrl(sourceUrl),
                  accessed,
                  sha256,
                  licence,
                  licenceUrl: publicUrl(licenceUrl),
                  uses,
                }),
              )
          : [];
      const assessment = doc.assessment;
      return {
        dataset,
        version,
        active,
        published: published_at,
        checked,
        bytes,
        freshness,
        sources,
        schema: definition.schema,
        processor: definition.processor,
        validation: definition.validation,
        accessed: doc.accessed,
        policy: doc.warnDays
          ? `Warn after ${doc.warnDays} days, expire after ${doc.expireDays} days`
          : "Internal counts only",
        dependencies: definition.dependencies,
        inputs: doc.inputs ?? {},
        evidence: assessment
          ? {
              method: assessment.method,
              conclusion: assessment.conclusion,
              limitations: assessment.limitations,
              connectors: assessment.connectors,
              unknownCycling: assessment.unknownCycling,
              noCycling: assessment.noCycling,
              indicativeLoopFeatures: assessment.indicativeLoopFeatures,
              masterPlanFeatures: assessment.masterPlanFeatures,
            }
          : {
              method: "Nonnegative counts",
              limitations:
                "Review and Tracks counts describe different populations. Connectivity is unverified.",
            },
        preview: sample ?? (doc.data ? [doc.data] : []),
      };
    },
  );
  const airflow = publicUrl(process.env.APCN_AIRFLOW_URL);
  return {
    versions,
    airflow:
      airflow && new URL("dags/pcn_paths", airflow.replace(/\/?$/, "/")).href,
  };
}
