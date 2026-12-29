# /// script
# requires-python = ">=3.12"
# dependencies = [
#   "osmium==4.4.0", "scipy==1.16.3", "shapely==2.2.0",
#   "requests==2.34.2", "defusedxml==0.7.1",
# ]
# ///
"""Refresh Singapore data once. Safe to invoke from cron or a task runner."""

import argparse
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from pipelines.network.publish import lock, refresh, rollback

ROOT = Path(__file__).resolve().parents[1]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--directory", type=Path, default=ROOT / ".temp" / "network")
    group = parser.add_mutually_exclusive_group()
    group.add_argument(
        "--guide", type=Path, help="Authorized community KML for local use"
    )
    group.add_argument(
        "--remove-guide", action="store_true", help="Withdraw the local guide layer"
    )
    group.add_argument(
        "--rollback", help="Activate a retained, intact release by digest"
    )
    parser.add_argument(
        "--force",
        action="store_true",
        help="Download even when upstream metadata is unchanged",
    )
    args = parser.parse_args()
    root = args.directory.resolve()
    if root == ROOT / "data" / "singapore":
        parser.error("Choose a runtime directory separate from the bundled publication")
    try:
        with lock(root):
            if args.rollback:
                print(rollback(root, args.rollback))
                return 0
            report = refresh(
                root, guide=args.guide, force=args.force, remove_guide=args.remove_guide
            )
        print(json.dumps(report, sort_keys=True, indent=2))
        return int(bool(report["errors"]))
    except (OSError, ValueError, KeyError) as error:
        parser.exit(1, f"Cannot update network: {error}\n")


if __name__ == "__main__":
    sys.exit(main())
