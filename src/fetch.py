"""Download the DOSM datasets used by this project (open data, CC BY 4.0)."""
from pathlib import Path
import requests

RAW = Path(__file__).resolve().parent.parent / "data" / "raw"
BASE = "https://storage.dosm.gov.my/labour/{name}.parquet"
DATASETS = ["wages_certificate", "wages_industry", "wages_occupation", "wages_state"]


def fetch_all():
    """Download every dataset. If one fails but an older copy exists, keep the old copy."""
    RAW.mkdir(parents=True, exist_ok=True)
    for name in DATASETS:
        url = BASE.format(name=name)
        target = RAW / f"{name}.parquet"
        try:
            r = requests.get(url, timeout=60, headers={"User-Agent": "wage-explorer (portfolio project)"})
            r.raise_for_status()
            target.write_bytes(r.content)
            print(f"downloaded {name}  ({len(r.content) / 1024:.0f} KB)")
        except Exception as exc:  # network problem, changed URL, etc.
            if target.exists():
                print(f"WARNING: could not download {name} ({exc}). Using the saved copy.")
            else:
                raise SystemExit(
                    f"Could not download {name} from {url}\n{exc}\n"
                    f"Fix: open https://open.dosm.gov.my/data-catalogue/{name}, download the CSV, "
                    f"and save it as data/raw/{name}.csv"
                )


if __name__ == "__main__":
    fetch_all()
