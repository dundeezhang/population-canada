#!/usr/bin/env python3
"""
Download and process Canadian federal election results (1867–present).

Downloads:
  Lucas Czarnecki's cleaned dataset from GitHub:
  https://github.com/Lucas-Czarnecki/Canadian-Federal-Elections

Outputs:
  data/politics_data.json — Election results aggregated by census division
"""

import json
import os
import re
import sys
from pathlib import Path

import pandas as pd
import requests

DATA_DIR = Path(__file__).resolve().parent.parent / "data"
CACHE_DIR = DATA_DIR / "_cache"
MAP_JSON = Path(__file__).resolve().parent.parent / "public" / "data" / "map.json"

CSV_URL = (
    "https://raw.githubusercontent.com/Lucas-Czarnecki/"
    "Canadian-Federal-Elections/master/data/cleaned/master/"
    "FED_1867_present.csv"
)

# ── Party normalization ──────────────────────────────────────────────────────

PARTY_MAP = {
    # Liberal
    "Liberal": "Lib",
    "Liberal Party of Canada": "Lib",
    # Conservative variants
    "Conservative": "Con",
    "Conservative Party of Canada": "Con",
    "Progressive Conservative": "Con",
    "Progressive Conservative Party": "Con",
    "Liberal-Conservative": "Con",
    "Liberal Conservative": "Con",
    "Unionist": "Con",
    "National Liberal and Conservative": "Con",
    "National Government": "Con",
    # NDP / CCF
    "NDP": "NDP",
    "New Democratic Party": "NDP",
    "NDP-New Democratic Party": "NDP",
    "New Democrat": "NDP",
    "Co-operative Commonwealth Federation": "NDP",
    "CCF": "NDP",
    # Bloc Québécois
    "Bloc Québécois": "BQ",
    "Bloc Quebecois": "BQ",
    # Green
    "Green Party": "Grn",
    "Green Party of Canada": "Grn",
    # Reform / Alliance
    "Reform": "Ref",
    "Reform Party": "Ref",
    "Reform Party of Canada": "Ref",
    "Canadian Reform Conservative Alliance": "Ref",
    "Canadian Alliance": "Ref",
    # Social Credit
    "Social Credit": "SC",
    "Social Credit Party of Canada": "SC",
    "Ralliement des créditistes": "SC",
    "Ralliement des creditistes": "SC",
}

# Province name normalization (CSV → map.json province names)
PROVINCE_MAP = {
    "British Columbia": "British Columbia",
    "Alberta": "Alberta",
    "Saskatchewan": "Saskatchewan",
    "Manitoba": "Manitoba",
    "Ontario": "Ontario",
    "Quebec": "Quebec",
    "Québec": "Quebec",
    "New Brunswick": "New Brunswick",
    "Nova Scotia": "Nova Scotia",
    "Prince Edward Island": "Prince Edward Island",
    "Newfoundland and Labrador": "Newfoundland and Labrador",
    "Newfoundland": "Newfoundland and Labrador",
    "Northwest Territories": "Northwest Territories",
    "Nunavut": "Nunavut",
    "Yukon": "Yukon",
    "Yukon Territory": "Yukon",
}

# Province code (first 2 digits of CDUID) → province name
PROV_CODE_MAP = {
    "10": "Newfoundland and Labrador",
    "11": "Prince Edward Island",
    "12": "Nova Scotia",
    "13": "New Brunswick",
    "24": "Quebec",
    "35": "Ontario",
    "46": "Manitoba",
    "47": "Saskatchewan",
    "48": "Alberta",
    "59": "British Columbia",
    "60": "Yukon",
    "61": "Northwest Territories",
    "62": "Nunavut",
}


def normalize_party(name):
    """Normalize a party affiliation to a short key."""
    if not name or pd.isna(name):
        return "Oth"
    name = name.strip()
    if name in PARTY_MAP:
        return PARTY_MAP[name]
    # Try case-insensitive match
    lower = name.lower()
    for k, v in PARTY_MAP.items():
        if k.lower() == lower:
            return v
    # Substring matching for common patterns
    if "liberal" in lower and "conserv" not in lower:
        return "Lib"
    if "conserv" in lower:
        return "Con"
    if "ndp" in lower or "new demo" in lower:
        return "NDP"
    if "bloc" in lower and "béc" in lower.replace("bec", "béc"):
        return "BQ"
    if "green" in lower:
        return "Grn"
    if "reform" in lower or "alliance" in lower:
        return "Ref"
    if "social credit" in lower or "créditiste" in lower:
        return "SC"
    return "Oth"


def normalize_province(name):
    """Normalize province name to match map.json."""
    if not name or pd.isna(name):
        return None
    name = name.strip()
    return PROVINCE_MAP.get(name, name)


def clean_name(s):
    """Normalize a riding/CD name for fuzzy matching."""
    if not s:
        return ""
    s = s.lower().strip()
    # Remove accents (basic)
    s = (
        s.replace("é", "e")
        .replace("è", "e")
        .replace("ê", "e")
        .replace("ë", "e")
        .replace("à", "a")
        .replace("â", "a")
        .replace("î", "i")
        .replace("ï", "i")
        .replace("ô", "o")
        .replace("ù", "u")
        .replace("û", "u")
        .replace("ü", "u")
        .replace("ç", "c")
    )
    # Remove common suffixes/prefixes
    s = re.sub(r"\b(county|region|regional|district|municipality|division)\b", "", s)
    s = re.sub(r"\bno\.\s*\d+", "", s)
    # Remove punctuation and extra spaces
    s = re.sub(r"[^a-z0-9 ]", " ", s)
    s = re.sub(r"\s+", " ", s).strip()
    return s


def build_cd_lookup(map_data):
    """Build lookup structures for matching ridings to census divisions."""
    cds_by_province = {}  # province → list of {id, name, clean_name}
    cd_by_id = {}

    for r in map_data["regions"]:
        prov = r["pr"]
        cd_info = {
            "id": r["id"],
            "name": r["n"],
            "clean": clean_name(r["n"]),
        }
        cd_by_id[r["id"]] = cd_info
        cds_by_province.setdefault(prov, []).append(cd_info)

    return cds_by_province, cd_by_id


def match_riding_to_cd(riding_name, province, cds_by_province):
    """Try to match a riding to a census division within the same province."""
    cds = cds_by_province.get(province, [])
    if not cds:
        return None

    riding_clean = clean_name(riding_name)
    if not riding_clean:
        return None

    riding_words = set(riding_clean.split())

    # Exact match
    for cd in cds:
        if cd["clean"] == riding_clean:
            return cd["id"]

    # Check if CD name is contained in riding name or vice versa
    best_score = 0
    best_id = None
    for cd in cds:
        cd_words = set(cd["clean"].split())
        if not cd_words:
            continue
        # Word overlap score
        overlap = riding_words & cd_words
        if overlap:
            score = len(overlap) / max(len(cd_words), len(riding_words))
            if score > best_score and score >= 0.5:
                best_score = score
                best_id = cd["id"]

    return best_id


def download_csv():
    """Download election CSV (cached)."""
    cache = CACHE_DIR / "elections"
    cache.mkdir(parents=True, exist_ok=True)
    csv_path = cache / "FED_1867_present.csv"

    if csv_path.exists() and csv_path.stat().st_size > 100_000:
        print(f"  Using cached {csv_path.name}")
        return csv_path

    print("  Downloading election data from GitHub...")
    resp = requests.get(CSV_URL, timeout=120)
    resp.raise_for_status()
    csv_path.write_bytes(resp.content)
    print(f"  Downloaded {len(resp.content) / 1024:.0f} KB")
    return csv_path


def main():
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    CACHE_DIR.mkdir(parents=True, exist_ok=True)

    print("=" * 60)
    print("Canadian Federal Elections — Data Preparation")
    print("Source: Lucas Czarnecki / Canadian-Federal-Elections")
    print("=" * 60)

    # ── Load map data for CD matching ─────────────────────────
    print("\n[1/4] Loading map data...")
    if not MAP_JSON.exists():
        sys.exit(f"ERROR: {MAP_JSON} not found. Run build_map_data.mjs first.")
    map_data = json.loads(MAP_JSON.read_text())
    cds_by_province, cd_by_id = build_cd_lookup(map_data)
    print(f"  {len(cd_by_id)} census divisions loaded")

    # ── Download election CSV ─────────────────────────────────
    print("\n[2/4] Loading election data...")
    csv_path = download_csv()
    df = pd.read_csv(csv_path, encoding="utf-8", low_memory=False)
    print(f"  {len(df)} candidate records loaded")

    # ── Identify columns ──────────────────────────────────────
    # The CSV has varied column names across versions
    cols = df.columns.tolist()
    print(f"  Columns: {cols[:8]}...")

    # Try to find the key columns
    def find_col(patterns):
        for p in patterns:
            for c in cols:
                if p.lower() in c.lower():
                    return c
        return None

    province_col = find_col(["Province"])
    riding_col = find_col(["Constituency", "Riding", "Electoral"])
    party_col = find_col(["Political_Affiliation", "Party", "Affiliation"])
    votes_col = find_col(["Votes"])
    result_col = find_col(["Result"])
    date_col = find_col(["Election_Date", "Date"])

    if not all([province_col, riding_col, party_col, votes_col, date_col]):
        print(f"  WARNING: Missing columns. Found: prov={province_col}, "
              f"riding={riding_col}, party={party_col}, votes={votes_col}, date={date_col}")
        # Try alternative: just use what we have
        if not province_col:
            province_col = "Province"
        if not riding_col:
            riding_col = "Constituency"
        if not party_col:
            party_col = "Political_Affiliation"
        if not votes_col:
            votes_col = "Votes"
        if not date_col:
            date_col = "Election_Date"

    print(f"  Using columns: Province={province_col}, Riding={riding_col}, "
          f"Party={party_col}, Votes={votes_col}, Date={date_col}")

    # ── Filter to general elections only ──────────────────────
    type_col = find_col(["Election_Type"])
    if type_col and type_col in df.columns:
        before = len(df)
        df = df[df[type_col] == "General"].copy()
        print(f"  Filtered to General elections: {before} → {len(df)} records")

    # ── Process: extract year, normalize ──────────────────────
    print("\n[3/4] Processing election data...")

    # Extract election year
    df["year"] = pd.to_datetime(df[date_col], errors="coerce").dt.year
    df = df.dropna(subset=["year"])
    df["year"] = df["year"].astype(int)

    # Normalize party and province
    df["party_key"] = df[party_col].apply(normalize_party)
    df["prov_norm"] = df[province_col].apply(normalize_province)

    # Clean votes column
    df[votes_col] = pd.to_numeric(df[votes_col], errors="coerce").fillna(0).astype(int)

    elections = sorted(df["year"].unique())
    print(f"  {len(elections)} elections: {elections[0]}–{elections[-1]}")
    print(f"  Elections: {elections}")

    # ── Match ridings to CDs ──────────────────────────────────
    print("\n[4/4] Mapping ridings to census divisions...")

    # Build riding → CD mapping
    riding_cd_cache = {}
    match_count = 0
    fallback_count = 0
    total_ridings = 0

    # Get unique riding/province combos
    riding_provs = df[[riding_col, "prov_norm"]].drop_duplicates()
    total_ridings = len(riding_provs)

    for _, row in riding_provs.iterrows():
        riding = row[riding_col]
        prov = row["prov_norm"]
        key = (riding, prov)

        cd_id = match_riding_to_cd(riding, prov, cds_by_province)
        if cd_id:
            riding_cd_cache[key] = [cd_id]
            match_count += 1
        else:
            # Fallback: distribute to all CDs in province
            prov_cds = [cd["id"] for cd in cds_by_province.get(prov, [])]
            if prov_cds:
                riding_cd_cache[key] = prov_cds
                fallback_count += 1
            else:
                riding_cd_cache[key] = []

    print(f"  Direct matches: {match_count}/{total_ridings} "
          f"({match_count*100//total_ridings}%)")
    print(f"  Province fallback: {fallback_count}")
    print(f"  Unmatched: {total_ridings - match_count - fallback_count}")

    # ── Aggregate per CD per election ─────────────────────────
    # For each CD + election year: total votes per party
    cd_elections = {}  # cd_id → { year → { party_key → total_votes } }

    for _, row in df.iterrows():
        riding = row[riding_col]
        prov = row["prov_norm"]
        year = row["year"]
        party = row["party_key"]
        votes = row[votes_col]

        key = (riding, prov)
        cd_ids = riding_cd_cache.get(key, [])

        for cd_id in cd_ids:
            if cd_id not in cd_elections:
                cd_elections[cd_id] = {}
            if year not in cd_elections[cd_id]:
                cd_elections[cd_id][year] = {}
            cd_elections[cd_id][year][party] = (
                cd_elections[cd_id][year].get(party, 0) + votes
            )

    # ── Convert to vote percentages and determine winners ─────
    politics_data = {}

    for cd_id, years_data in cd_elections.items():
        el = {}
        for year, parties in sorted(years_data.items()):
            total_votes = sum(parties.values())
            if total_votes == 0:
                continue

            # Convert to integer percentages
            vote_pcts = {}
            for party, votes in parties.items():
                pct = round(votes * 100 / total_votes)
                if pct > 0:
                    vote_pcts[party] = pct

            # Determine winner
            winner = max(parties, key=parties.get)

            el[str(year)] = {
                "w": winner,
                "v": vote_pcts,
            }

        if el:
            politics_data[cd_id] = el

    # ── Output ────────────────────────────────────────────────
    outpath = DATA_DIR / "politics_data.json"
    with open(outpath, "w") as f:
        json.dump(politics_data, f, separators=(",", ":"))

    size_kb = outpath.stat().st_size / 1024
    print(f"\n  Output: {outpath} ({size_kb:.0f} KB)")
    print(f"  {len(politics_data)} census divisions with election data")
    print(f"  {len(elections)} elections spanning {elections[0]}–{elections[-1]}")

    # Party distribution for latest election
    latest = str(elections[-1])
    winners = {}
    for cd_id, el in politics_data.items():
        if latest in el:
            w = el[latest]["w"]
            winners[w] = winners.get(w, 0) + 1

    print(f"\n  {latest} election results by CD:")
    for party, count in sorted(winners.items(), key=lambda x: -x[1]):
        print(f"    {party:>4}: {count:3d} CDs")

    print("\n" + "=" * 60)
    print("DONE!")
    print("=" * 60)


if __name__ == "__main__":
    main()
