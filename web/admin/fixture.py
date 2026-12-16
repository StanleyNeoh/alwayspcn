"""Seed a fresh disposable test database with two publications and one replay."""
import os
from pathlib import Path

import psycopg

from pipelines.test_publication import feature, ingest, sample
from pipelines.refresh import refresh

if not os.environ["PGDATABASE"].startswith("apcn_test_"):
    raise RuntimeError("Use a disposable apcn_test_ database")
with psycopg.connect() as db:
    db.execute("create extension if not exists postgis")
    db.execute("create table admin_fixture (id integer)")
    db.execute(Path("pipelines/publication.sql").read_text())
    for i in (1, 2, 2):
        ingest(db, sample(feature(i)), privateConfig="must-not-appear")
        refresh(db)
        db.commit()
