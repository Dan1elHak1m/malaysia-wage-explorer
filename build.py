"""Build docs/index.html (one self-contained page).

    python build.py            use the data already in data/raw (downloads it if missing)
    python build.py --fetch    download the latest data first
"""
import json
import sys
from datetime import date
from html import escape
from pathlib import Path

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT / "src"))
import analysis  # noqa: E402
import fetch  # noqa: E402


def main():
    if "--fetch" in sys.argv or not any((fetch.RAW / f"{n}.{e}").exists() for n in fetch.DATASETS[:1] for e in ("parquet", "csv")):
        fetch.fetch_all()

    payload, (texts, kpis) = analysis.build_payload()

    kpi_html = "".join(f'<div class="kpi"><div class="kpi-v">{escape(v)}</div><div class="kpi-l">{escape(label)}</div></div>' for v, label in kpis)
    page = (ROOT / "src" / "template.html").read_text(encoding="utf-8")
    page = (page.replace("/*__D3__*/", (ROOT / "src" / "d3.min.js").read_text(encoding="utf-8"))
                .replace("/*__CHARTS__*/", (ROOT / "src" / "charts.js").read_text(encoding="utf-8"))
                .replace("/*__DATA__*/", "window.__DATA__ = " + json.dumps(payload) + ";")
                .replace("<!--KPIS-->", kpi_html)
                .replace("__LATEST__", str(payload["latest"]))
                .replace("__BUILT__", date.today().strftime("%d %B %Y")))
    for key in ("trend", "premium", "gender", "industry", "occupation", "state"):
        page = page.replace(f"<!--TXT_{key.upper()}-->", texts.get(key, ""))

    out = ROOT / "docs" / "index.html"
    out.parent.mkdir(exist_ok=True)
    out.write_text(page, encoding="utf-8")
    print(f"Built {out}  ({out.stat().st_size / 1024:.0f} KB)  |  latest data year: {payload['latest']}")


if __name__ == "__main__":
    main()
