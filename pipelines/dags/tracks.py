import os
from datetime import timedelta

from airflow.sdk import DAG, task

from pipelines.publication import TRACKS, publish_file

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
        return publish_file(
            os.environ["TRACKS_FILE"],
            os.getenv("LOOP_FILE"),
            os.getenv("URA_CONNECTORS_FILE"),
            os.getenv("URA_CYCLING_FILE"),
        )

    publish_tracks()
