from pathlib import Path
from uuid import uuid4

import psycopg
import pytest


@pytest.fixture
def db():
    with psycopg.connect() as conn:
        schema = "test_" + uuid4().hex
        conn.execute(f"create schema {schema}")
        conn.execute(f"set local search_path to {schema}, public")
        conn.execute(Path(__file__).with_name("publication.sql").read_text())
        yield conn
        conn.rollback()
