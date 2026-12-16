import os
from datetime import timedelta

from airflow.sdk import DAG, get_current_context, task

from pipelines.publication import TRACKS, publish_file
from pipelines.refresh import DEFINITIONS, levels, refresh

with DAG(
    dag_id=TRACKS["id"],
    description=TRACKS["description"],
    schedule=TRACKS["schedule"],
    catchup=False,
    max_active_runs=1,
    default_args={"owner": TRACKS["owner"], "retries": TRACKS["retries"]},
) as dag:

    @task(execution_timeout=timedelta(seconds=TRACKS["timeoutSeconds"]))
    def publish_tracks():
        version = get_current_context()["dag_run"].conf.get("backfill")
        if version is not None:
            import psycopg

            from pipelines.refresh import backfill

            with psycopg.connect() as worker:
                return backfill(worker, version)["version"]
        return publish_file(
            os.environ["TRACKS_FILE"],
            os.getenv("LOOP_FILE"),
            os.getenv("URA_CONNECTORS_FILE"),
            os.getenv("URA_CYCLING_FILE"),
            derive=False,
        )

    @task(execution_timeout=timedelta(seconds=TRACKS["timeoutSeconds"]))
    def assess(dataset):
        if get_current_context()["dag_run"].conf.get("backfill") is not None:
            return []
        import psycopg

        with psycopg.connect(autocommit=True) as worker:
            return refresh(worker, targets={dataset})

    tasks = {TRACKS["id"]: publish_tracks()}
    for name in levels(DEFINITIONS):
        if name == TRACKS["id"]:
            continue
        tasks[name] = assess.override(task_id=name)(name)
        for parent in DEFINITIONS[name]["dependencies"]:
            tasks[parent] >> tasks[name]
