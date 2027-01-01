# Singapore data pipeline

Run the refresh from the repository root with [uv](https://docs.astral.sh/uv/).

```sh
uv run --python 3.12 pipelines/sync.py
```

The command checks five government datasets and two OpenStreetMap extracts. It downloads changed inputs, validates them and publishes a release under `.temp/network/`. The planner starts with the [bundled release](../data/README.md) and picks up new releases without a restart.

## From sources to a release

| Module | Responsibility |
| --- | --- |
| [sources.py](network/sources.py) | Identify publishers and downloads, validate metadata and check file transfers. |
| [layers.py](network/layers.py) | Validate map geometry, preserve source IDs and build one SQLite spatial index per layer source. |
| [streets.py](network/streets.py) | Build street and place indexes from the country extract and validate the separate routing extract. |
| [places.py](network/places.py) | Collect Singapore locations, six-digit postal codes, addresses and aliases from nodes, ways and assembled areas. |
| [national.py](national.py) | Build the [walking and cycling graph](national.md) from connected OpenStreetMap ways. |
| [publish.py](network/publish.py) | Lock the publication directory, validate changes, switch the active manifest and retain releases for rollback. |

[Section reviews](network/sections.json) apply only to matching source hashes and feature IDs. A review can label a section on the map. It cannot grant routing access. Check the evidence and IDs against the source before updating a review.

Use [network operations](../docs/network-operations.md) for scheduling, status, expiry, rollback, [community map coverage](check_coverage.py) and [exporting a public bundle](bundle.py).

## Tests

Use the refresh script's dependencies and pytest. These tests run locally against fixtures and the packaged Singapore data.

```sh
uv run --python 3.12 --with-requirements pipelines/sync.py --with pytest python -m pytest -q pipelines
```

See [verification](../docs/verification.md) for browser, routing and deployment checks.
