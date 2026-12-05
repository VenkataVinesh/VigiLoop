"""Agency feeds from the command line (for a cron job, or to update the demo snapshot).

    .venv/bin/python -m backend.intel refresh     fetch every listed feed now
    .venv/bin/python -m backend.intel tag         re-tag recent items with Apertus (needs INTEL_MODEL_TAGGING=1)
    .venv/bin/python -m backend.intel snapshot    save the stored items to backend/intel/snapshot.json
    .venv/bin/python -m backend.intel status      show each source and the item counts
"""
import json
import sys

from .. import store
from . import service


def main(command: str) -> None:
    if command == "refresh":
        result = service.refresh()
        for row in result["sources"]:
            print(f"{row['source']:28} {row['status']:9} items={row['items']:4} new={row['new_items']:4} {row['ms']} ms")
    elif command == "tag":
        print("re-tagged with Apertus:", service.tag_with_model())
    elif command == "snapshot":
        print(json.dumps(service.write_snapshot()))
    elif command == "status":
        with store.connect() as db:
            for row in service.sources_status(db):
                print(f"{row['id']:28} {row['status']:9} stored={row['stored_items']:4} last={row['fetched_at']}")
            print(json.dumps(service.item_counts(db)))
    else:
        print(__doc__)
        sys.exit(2)


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "")
