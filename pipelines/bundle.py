# /// script
# requires-python = ">=3.12"
# dependencies = [
#   "osmium==4.4.0", "scipy==1.16.3", "shapely==2.2.0",
#   "requests==2.34.2", "defusedxml==0.7.1",
# ]
# ///
"""Copy only the six redistributable data products into a clean release directory."""

import json
import shutil
import sys
from pathlib import Path
from tempfile import TemporaryDirectory

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from pipelines.network.publish import SCHEMA, identity, valid
from pipelines.network.sources import GOVERNMENT, OSM, SODL


def bundle(source, target):
    if target.exists():
        raise ValueError("Choose a new output directory")
    release = json.loads((source / "current.json").read_bytes())
    if (
        release["schema"] != SCHEMA
        or identity(release["sources"]) != release["version"]
    ):
        raise ValueError("Damaged publication")
    records = {key: release["sources"][key] for key in (*GOVERNMENT, "osm")}
    target.parent.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(dir=target.parent) as temp:
        output = Path(temp)
        for name, record in records.items():
            expected = OSM["licenceUrl"] if name == "osm" else SODL
            page = OSM["sourceUrl"] if name == "osm" else GOVERNMENT[name].page
            if (
                record["sourceUrl"] != page
                or record["licenceUrl"] != expected
                or not valid(source, record)
            ):
                raise ValueError("Failed release checks for " + name)
            files = [record["file"]]
            if name == "osm":
                files.extend([record["graph"]["file"], record["places"]])
            for file in files:
                shutil.copyfile(source / file, output / file)
        manifest = dict(schema=SCHEMA, version=identity(records), sources=records)
        (output / "current.json").write_text(
            json.dumps(manifest, sort_keys=True, indent=2) + "\n"
        )
        output.rename(target)
        return manifest["version"]


if __name__ == "__main__":
    import argparse

    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("target", type=Path)
    args = parser.parse_args()
    print(bundle(args.source, args.target))
