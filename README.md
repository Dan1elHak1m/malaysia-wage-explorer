# Is a Degree Worth It in Malaysia?

An interactive data story built from official Department of Statistics Malaysia (DOSM) open data. It shows what Malaysian employees earn by **education level, industry, job type and state**, and answers one question for fresh graduates: *how much does a degree pay, and where does an IT graduate fit?*

**Live page:** https://dan1elhak1m.github.io/malaysia-wage-explorer/

<!-- Add a screenshot here after you build: ![Preview](docs/preview.png) -->

## What it shows

1. Median pay by certificate (none, SPM, STPM, diploma, degree) over time
2. The degree and diploma premium over SPM-level pay
3. The gender pay gap at each education level
4. An animated ranking of 19 industries by year (Information & communication highlighted)
5. Occupation groups: how many people work in each and what they earn
6. Median pay by state against the national median

All numbers in the written findings are calculated by the code, so they update by themselves when DOSM publishes new data.

## How it works

```
DOSM open data (parquet)  ->  pandas (src/analysis.py)  ->  JSON  ->  D3.js charts  ->  docs/index.html
        ^                                                                                  |
        +---------------- GitHub Action refreshes monthly and rebuilds ---------------------+
```

- `src/fetch.py` downloads four datasets: `wages_certificate`, `wages_industry`, `wages_occupation`, `wages_state`
- `src/analysis.py` cleans them, computes premiums, growth rates and rankings, and writes the findings
- `src/charts.js` draws the charts with D3 (no external requests, so the page works offline)
- `build.py` joins everything into one self-contained `docs/index.html`
- `.github/workflows/refresh.yml` re-downloads the data and rebuilds the page automatically

## Run it on your computer (Windows)

```bat
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
python build.py --fetch
start docs\index.html
```

If the download is blocked, open each dataset on https://open.dosm.gov.my/data-catalogue, download the CSV, and save it in `data\raw\` using the dataset name (for example `data\raw\wages_certificate.csv`). Then run `python build.py`.

## Method and limits

- Source: DOSM Salaries & Wages Survey, published through OpenDOSM / data.gov.my (CC BY 4.0)
- Values are medians as published (half of employees earn less); they are **not adjusted for inflation** here
- The gender comparison is raw. It does not control for job, hours or experience
- National and state medians mix many different jobs, so they describe groups, not individual salaries

## Ideas to extend it

- Adjust pay for inflation using DOSM's consumer price index data
- Add the graduate unemployment rate from DOSM's Labour Force Survey data
- Add a Malay language toggle

## Licence

Code: MIT. Data: DOSM, CC BY 4.0. Charts use D3.js (ISC).
