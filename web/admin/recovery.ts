import { publicUrl } from "./registry";
import type { Pool } from "pg";

export async function lastAction(pool?: Pool) {
  if (!pool) return;
  return (
    await pool.query(
      "select action,target,requested,outcome from recovery_audit order by requested desc limit 1",
    )
  ).rows[0];
}

export async function recover(request: Request, actor: string, pool: Pool) {
  const input = await request.json().catch(() => null);
  if (
    !input ||
    Object.keys(input).some(
      (k) => k !== "action" && k !== "version" && k !== "expectedRun",
    )
  )
    return new Response(null, { status: 400 });
  const { action, version } = input;
  if (["refresh", "suspend", "resume", "retry"].includes(action))
    return schedule(pool, actor, action, undefined, input.expectedRun);
  if (typeof version !== "string" || !/^[a-f0-9]{64}$/.test(version))
    return new Response(null, { status: 400 });
  if (action === "backfill") return schedule(pool, actor, action, version);
  if (action !== "rollback") return new Response(null, { status: 400 });
  const { rows } = await pool.query(
    `with restored as (
 update pcn_active set version=$1 where version<>$1 and exists(select from recoverable_paths where version=$1)
 returning version)
 insert into recovery_audit(id,actor,action,target,outcome)
 values($2,$3,'rollback',$1,case when exists(select from restored) then 'restored' else 'blocked' end) returning outcome`,
    [version, crypto.randomUUID(), actor],
  );
  return Response.json(
    {
      message:
        rows[0].outcome === "restored"
          ? "Restored retained publication."
          : "Blocked. Check freshness, permissions and package compatibility.",
    },
    { status: rows[0].outcome === "restored" ? 200 : 409 },
  );
}

async function airflow(path: string, body?: object) {
  const base = publicUrl(process.env.APCN_AIRFLOW_URL);
  const token = process.env.APCN_AIRFLOW_TOKEN;
  if (!base || !token) throw Error();
  const response = await fetch(
    base.replace(/\/?$/, "/") + "api/v2/dags/pcn_paths" + path,
    {
      method: body ? (path ? "POST" : "PATCH") : "GET",
      headers: {
        Authorization: "Bearer " + token,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
      redirect: "error",
      signal: AbortSignal.timeout(4000),
    },
  );
  if (!response.ok) throw Error();
  return response.json();
}

export async function state() {
  const [dag, runs] = await Promise.all([
    airflow(""),
    airflow("/dagRuns?limit=1&order_by=-id"),
  ]);
  const run = runs.dag_runs[0];
  if (typeof dag.is_paused !== "boolean") throw Error();
  if (
    run &&
    (!["failed", "success", "queued", "running"].includes(run.state) ||
      typeof run.dag_run_id !== "string" ||
      !/^manual__[\w.+:-]{1,245}$/.test(run.dag_run_id))
  )
    throw Error();
  return { paused: dag.is_paused, run: run?.dag_run_id, state: run?.state };
}

async function schedule(
  pool: Pool,
  actor: string,
  action: string,
  version?: string,
  expectedRun?: string,
) {
  const id = crypto.randomUUID();
  await pool.query(
    "insert into recovery_audit(id,actor,action,target,outcome) values($1,$2,$3,$4,'pending')",
    [id, actor, action, version],
  );
  let outcome = "blocked",
    message = "Check suspension, latest failed run and version eligibility.";
  try {
    const { paused, run, state: latest } = await state();
    if (action === "suspend" || action === "resume") {
      const stop = action === "suspend";
      const result = await airflow("", { is_paused: stop });
      if (result.is_paused !== stop) throw Error();
      outcome = stop ? "suspended" : "resumed";
      message = stop ? "Suspended. Running tasks may finish." : "Resumed.";
    } else if (!paused) {
      if (action === "retry" && latest === "failed" && run === expectedRun) {
        await airflow("/dagRuns/" + encodeURIComponent(run) + "/clear", {
          dry_run: false,
          only_failed: true,
        });
        outcome = "accepted";
      } else if (
        action === "refresh" ||
        (action === "backfill" &&
          (
            await pool.query("select from recoverable_paths where version=$1", [
              version,
            ])
          ).rowCount)
      ) {
        await airflow("/dagRuns", {
          logical_date: null,
          conf: version ? { backfill: version } : {},
        });
        outcome = "accepted";
      }
      if (outcome === "accepted")
        message = "Accepted by Airflow. Check the run for completion.";
    }
  } catch {
    outcome = "unconfirmed";
    message = "Airflow unavailable. Verify the run before retrying.";
  }
  await pool.query("update recovery_audit set outcome=$2 where id=$1", [
    id,
    outcome,
  ]);
  return Response.json(
    { message },
    {
      status:
        outcome === "unconfirmed" ? 503 : outcome === "blocked" ? 409 : 200,
    },
  );
}
