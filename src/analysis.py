"""Turn the raw DOSM tables into the numbers, chart data and written findings for the page."""
from pathlib import Path
import pandas as pd

RAW = Path(__file__).resolve().parent.parent / "data" / "raw"

CERT_LABELS = {"none": "No certificate", "spm": "SPM & below", "stpm": "STPM / certificate", "diploma": "Diploma", "degree": "Degree"}
CERT_ORDER = ["none", "spm", "stpm", "diploma", "degree"]

INDUSTRY_NAMES = {
    "A": "Agriculture, forestry & fishing", "B": "Mining & quarrying", "C": "Manufacturing", "D": "Electricity & gas supply",
    "E": "Water & waste management", "F": "Construction", "G": "Wholesale & retail trade", "H": "Transport & storage",
    "I": "Accommodation & food service", "J": "Information & communication", "K": "Finance & insurance", "L": "Real estate",
    "M": "Professional & technical", "N": "Admin & support services", "O": "Public administration & defence", "P": "Education",
    "Q": "Health & social work", "R": "Arts & recreation", "S": "Other services",
}
OCC_NAMES = {
    "managers": "Managers", "professionals": "Professionals", "technicians": "Technicians & associate professionals",
    "clerical": "Clerical support", "service_sales": "Service & sales", "agriculture": "Skilled agricultural",
    "craft": "Craft & related trades", "operators": "Plant & machine operators", "elementary": "Elementary occupations",
}


def load(name: str) -> pd.DataFrame:
    """Read data/raw/<name>.parquet, or <name>.csv if you downloaded the CSV by hand."""
    pq, csv = RAW / f"{name}.parquet", RAW / f"{name}.csv"
    if pq.exists():
        df = pd.read_parquet(pq)
    elif csv.exists():
        df = pd.read_csv(csv)
    else:
        raise FileNotFoundError(f"No data for {name}. Run:  python build.py --fetch")
    df["date"] = pd.to_datetime(df["date"])
    df["year"] = df["date"].dt.year
    for col in ("recipients", "wages_median", "wages_mean"):
        if col in df.columns:
            df[col] = pd.to_numeric(df[col], errors="coerce")
    return df


def rm(x) -> str:
    return f"RM{x:,.0f}"


def pct(x, digits=0) -> str:
    return f"{x:.{digits}f}%"


def cagr(first, last, years):
    return ((last / first) ** (1 / years) - 1) * 100 if first and years > 0 else float("nan")


def build_payload():
    cert = load("wages_certificate")
    ind = load("wages_industry")
    occ = load("wages_occupation")
    sta = load("wages_state")

    both_cert = cert[cert.sex == "both"].dropna(subset=["wages_median"])
    latest = int(both_cert.year.max())

    # ---- 1. pay by certificate over time ------------------------------------
    piv = both_cert.pivot_table(index="year", columns="certificate", values="wages_median")
    years = [int(y) for y in piv.index]
    series = []
    for key in CERT_ORDER:
        if key in piv.columns:
            vals = piv[key].dropna()
            series.append({"key": key, "label": CERT_LABELS[key], "values": [[int(y), float(v)] for y, v in vals.items()]})
    overall = piv["overall"].dropna() if "overall" in piv.columns else None

    # ---- 2. education premium over SPM -------------------------------------
    prem_series = []
    for key in ("degree", "diploma"):
        if key in piv.columns and "spm" in piv.columns:
            r = ((piv[key] / piv["spm"] - 1) * 100).dropna()
            prem_series.append({"key": key, "label": f"{CERT_LABELS[key]} vs SPM", "values": [[int(y), float(v)] for y, v in r.items()]})

    # ---- 3. gender gap by certificate (latest year) ------------------------
    g = cert[(cert.year == latest) & (cert.certificate.isin(CERT_ORDER)) & (cert.sex.isin(["male", "female"]))]
    gp = g.pivot_table(index="certificate", columns="sex", values="wages_median")
    gender = []
    for key in CERT_ORDER:
        if key in gp.index and {"male", "female"} <= set(gp.columns):
            m, f = float(gp.loc[key, "male"]), float(gp.loc[key, "female"])
            gender.append({"cert": CERT_LABELS[key], "male": m, "female": f, "ratio": f / m * 100})

    # ---- 4. industries by year ---------------------------------------------
    bi = ind[(ind.sex == "both") & (ind.section != "overall")].dropna(subset=["wages_median"])
    industry_items = []
    for code, grp in bi.groupby("section"):
        industry_items.append({"code": code, "name": INDUSTRY_NAMES.get(code, code),
                               "values": {int(y): float(v) for y, v in zip(grp.year, grp.wages_median)}})
    ind_years = sorted(int(y) for y in bi.year.unique())
    ind_overall = ind[(ind.sex == "both") & (ind.section == "overall") & (ind.year == latest)].wages_median
    ind_overall = float(ind_overall.iloc[0]) if len(ind_overall) else None

    # ---- 5. occupations (latest year) --------------------------------------
    bo = occ[(occ.sex == "both") & (occ.year == latest) & (occ.occupation != "overall")].dropna(subset=["wages_median", "recipients"])
    occupations = [{"key": k, "name": OCC_NAMES.get(k, k), "workers": float(w), "median": float(m)}
                   for k, w, m in zip(bo.occupation, bo.recipients, bo.wages_median)]

    # ---- 6. states (latest year) -------------------------------------------
    bs = sta[(sta.sex == "both") & (sta.year == latest)].dropna(subset=["wages_median"])
    national = bs[bs.state == "Malaysia"].wages_median
    national = float(national.iloc[0]) if len(national) else None
    states = [{"state": s, "median": float(m)} for s, m in zip(bs.state, bs.wages_median) if s != "Malaysia"]
    states.sort(key=lambda d: -d["median"])

    payload = {
        "latest": latest, "years": years, "cert_series": series, "premium_series": prem_series, "gender": gender,
        "industry": {"years": ind_years, "items": industry_items, "overall": ind_overall},
        "occupations": occupations, "states": {"national": national, "items": states},
    }
    return payload, findings(payload, piv, overall)


def findings(p, piv, overall):
    """Written findings, computed from the data so they stay correct when the data refreshes."""
    latest = p["latest"]
    out, kpis = {}, []
    c = {k: piv[k].dropna() for k in piv.columns}
    deg, dip, spm = (c.get("degree"), c.get("diploma"), c.get("spm"))

    if deg is not None and dip is not None and latest in deg.index and latest in dip.index:
        d, p2 = deg[latest], dip[latest]
        txt = f"In {latest}, degree holders earned a median of <b>{rm(d)}</b> a month, <b>{pct((d / p2 - 1) * 100)}</b> more than diploma holders ({rm(p2)})"
        if spm is not None and latest in spm.index:
            txt += f" and <b>{pct((d / spm[latest] - 1) * 100)}</b> more than workers with SPM or below ({rm(spm[latest])})"
        out["trend"] = txt + "."
        kpis += [(rm(d), f"Degree median pay, {latest}"), (rm(p2), f"Diploma median pay, {latest}"), (pct((d / p2 - 1) * 100), "Degree premium over diploma")]
        common = sorted(set(deg.index) & set(dip.index))
        if len(common) > 1:
            y0 = common[0]
            out["trend"] += (f" Between {y0} and {latest}, degree pay grew about <b>{pct(cagr(deg[y0], deg[latest], latest - y0), 1)}</b> a year "
                             f"and diploma pay about <b>{pct(cagr(dip[y0], dip[latest], latest - y0), 1)}</b> a year (before inflation).")

    for s in p["premium_series"]:
        if s["key"] == "degree" and len(s["values"]) > 1:
            (y0, v0), (y1, v1) = s["values"][0], s["values"][-1]
            word = "narrowed" if v1 < v0 else "widened"
            out["premium"] = f"The degree premium over SPM-level pay was <b>{pct(v0)}</b> in {y0} and <b>{pct(v1)}</b> in {y1}, so the gap has <b>{word}</b>."

    deg_g = next((g for g in p["gender"] if g["cert"] == "Degree"), None)
    if deg_g:
        out["gender"] = (f"Among degree holders in {latest}, women's median pay was <b>{pct(deg_g['ratio'])}</b> of men's "
                         f"({rm(deg_g['female'])} vs {rm(deg_g['male'])}). This is a raw comparison and does not adjust for job, hours or experience.")

    items = [(it["name"], it["code"], it["values"].get(latest)) for it in p["industry"]["items"]]
    items = sorted([i for i in items if i[2] is not None], key=lambda t: -t[2])
    if items:
        top = items[0]
        txt = f"The best-paid industry in {latest} was <b>{top[0]}</b> ({rm(top[2])} median)"
        ict = next(((i + 1, t) for i, t in enumerate(items) if t[1] == "J"), None)
        if ict:
            rank, t = ict
            txt += f". <b>Information &amp; communication</b>, where most IT graduates work, ranked <b>#{rank} of {len(items)}</b> at {rm(t[2])}"
            if p["industry"]["overall"]:
                txt += f", which is <b>{pct((t[2] / p['industry']['overall'] - 1) * 100)}</b> above the all-industry median of {rm(p['industry']['overall'])}"
            kpis.append((f"#{rank} of {len(items)}", f"ICT industry pay rank, {latest}"))
        out["industry"] = txt + "."

    occ = {o["key"]: o for o in p["occupations"]}
    if "professionals" in occ and "elementary" in occ:
        a, b = occ["professionals"]["median"], occ["elementary"]["median"]
        out["occupation"] = f"Professionals earned a median of <b>{rm(a)}</b>, about <b>{a / b:.1f}x</b> the {rm(b)} of elementary occupations."

    st = p["states"]["items"]
    if len(st) > 1:
        hi, lo = st[0], st[-1]
        out["state"] = (f"<b>{hi['state']}</b> had the highest median pay ({rm(hi['median'])}) and <b>{lo['state']}</b> the lowest ({rm(lo['median'])}), "
                        f"a gap of {rm(hi['median'] - lo['median'])} a month.")
    return out, kpis
