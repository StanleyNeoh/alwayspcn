\set ON_ERROR_STOP on
\getenv publisher_password PUBLISHER_PASSWORD
\getenv viewer_password VIEWER_PASSWORD
\getenv airflow_password AIRFLOW_DB_PASSWORD

CREATE EXTENSION IF NOT EXISTS postgis;
CREATE ROLE publisher LOGIN PASSWORD :'publisher_password';
CREATE ROLE viewer LOGIN PASSWORD :'viewer_password';
CREATE ROLE airflow LOGIN PASSWORD :'airflow_password';
CREATE DATABASE airflow OWNER airflow;
REVOKE CONNECT ON DATABASE airflow FROM public;
REVOKE CONNECT ON DATABASE alwayspcn FROM public;
GRANT CONNECT ON DATABASE alwayspcn TO publisher, viewer;
GRANT CREATE ON SCHEMA public TO publisher;

SET ROLE publisher;
\ir ../../pipelines/publication.sql
GRANT SELECT (version, metadata, published_at) ON pcn_versions TO viewer;
GRANT SELECT ON pcn_segments, pcn_active, pcn_assessments, pcn_current_assessment,
  routing_versions, routing_active, dataset_checks TO viewer;
RESET ROLE;
