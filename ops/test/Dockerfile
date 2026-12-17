FROM postgis/postgis:16-3.5 AS postgres
COPY pipelines/publication.sql /opt/alwayspcn/pipelines/
COPY ops/test/init.sql /opt/alwayspcn/ops/test/
RUN echo '\i /opt/alwayspcn/ops/test/init.sql' > /docker-entrypoint-initdb.d/20-alwayspcn.sql

FROM apache/airflow:3.1.8-python3.12 AS airflow
RUN pip install --no-cache-dir "apache-airflow==3.1.8" "psycopg[binary]==3.3.10" "psycopg2-binary==2.9.11" "asyncpg==0.31.0" \
    && mkdir -p /opt/airflow/inputs /opt/airflow/state
COPY --chown=airflow:root pipelines /opt/alwayspcn/pipelines
ENV PYTHONPATH=/opt/alwayspcn \
    AIRFLOW__CORE__DAGS_FOLDER=/opt/alwayspcn/pipelines/dags
