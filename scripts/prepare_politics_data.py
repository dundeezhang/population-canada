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
    "Conservative (1867-1942)": "Con",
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

# ── City/region keyword → CDUID for provinces with numbered CDs ──────────
# These provinces have census divisions named "Division No. X" with no
# meaningful geographic name, so we map riding keywords to CDs manually.

# Alberta CDs (4801–4819) — numbered only
# Source: Statistics Canada Census Division Reference Maps
KEYWORD_CD_MAP = {
    "Alberta": {
        "calgary": "4806",
        "medicine hat": "4801",
        "cypress": "4801",
        "lethbridge": "4802",
        "cardston": "4803",
        "warner": "4803",
        "pincher": "4803",
        "macleod": "4803",
        "crowsnest": "4803",
        "claresholm": "4804",
        "highwood": "4806",
        "okotoks": "4806",
        "banff": "4809",
        "canmore": "4809",
        "cochrane": "4806",
        "airdrie": "4806",
        "drumheller": "4805",
        "stettler": "4807",
        "hanna": "4804",
        "red deer": "4808",
        "lacombe": "4808",
        "innisfail": "4808",
        "ponoka": "4808",
        "camrose": "4810",
        "wainwright": "4807",
        "lloydminster": "4810",
        "vermilion": "4810",
        "edmonton": "4811",
        "sherwood park": "4811",
        "st albert": "4811",
        "spruce grove": "4811",
        "fort saskatchewan": "4811",
        "leduc": "4811",
        "beaumont": "4811",
        "wetaskiwin": "4812",
        "vegreville": "4810",
        "athabasca": "4813",
        "westlock": "4813",
        "barrhead": "4813",
        "peace river": "4817",
        "grande prairie": "4817",
        "fort mcmurray": "4816",
        "wood buffalo": "4816",
        "cold lake": "4812",
        "bonnyville": "4812",
        "yellowhead": "4814",
        "edson": "4814",
        "hinton": "4814",
        "whitecourt": "4813",
        "elk island": "4811",
        "lakeland": "4812",
        "parkland": "4811",
        "wild rose": "4809",
        "crowfoot": "4805",
        "battle river": "4807",
        "bow river": "4805",
        "foothills": "4806",
    },
    # Saskatchewan CDs (4701–4718) — numbered only
    "Saskatchewan": {
        "regina": "4706",
        "moose jaw": "4707",
        "swift current": "4708",
        "estevan": "4701",
        "weyburn": "4702",
        "assiniboia": "4703",
        "maple creek": "4704",
        "kindersley": "4712",
        "rosetown": "4711",
        "saskatoon": "4711",
        "prince albert": "4715",
        "north battleford": "4712",
        "battleford": "4712",
        "meadow lake": "4717",
        "yorkton": "4709",
        "melville": "4705",
        "melfort": "4714",
        "humboldt": "4710",
        "last mountain": "4706",
        "souris": "4702",
        "qu appelle": "4706",
        "churchill river": "4718",
        "desnethe": "4718",
        "palliser": "4706",
        "blackstrap": "4711",
        "cypress hills": "4704",
        "carlton": "4715",
        "mackenzie": "4715",
        "lake centre": "4706",
        "tisdale": "4714",
        "lanigan": "4710",
        "moose mountain": "4701",
        "long lake": "4706",
    },
    # Manitoba CDs (4601–4623) — numbered only
    "Manitoba": {
        "winnipeg": "4611",
        "st boniface": "4611",
        "kildonan": "4611",
        "elmwood": "4611",
        "transcona": "4611",
        "charleswood": "4611",
        "st james": "4611",
        "assiniboia": "4611",
        "st paul": "4611",
        "brandon": "4607",
        "souris": "4607",
        "portage": "4609",
        "neepawa": "4609",
        "dauphin": "4617",
        "swan river": "4620",
        "churchill": "4623",
        "keewatinook": "4622",
        "selkirk": "4613",
        "interlake": "4618",
        "lisgar": "4603",
        "marquette": "4607",
        "provencher": "4602",
        "macdonald": "4609",
        "lakeside": "4610",
        "riding mountain": "4615",
        "spruce woods": "4607",
        "saint boniface": "4611",
    },
    # Newfoundland and Labrador CDs (1001–1011) — numbered only
    "Newfoundland and Labrador": {
        "st john": "1001",
        "st johns": "1001",
        "mount pearl": "1001",
        "avalon": "1001",
        "conception bay": "1001",
        "bonavista": "1007",
        "trinity": "1007",
        "burin": "1003",
        "grand falls": "1006",
        "windsor": "1006",
        "gander": "1006",
        "exploits": "1006",
        "notre dame": "1008",
        "humber": "1009",
        "port au port": "1005",
        "st barbe": "1009",
        "corner brook": "1009",
        "labrador": "1010",
        "long range": "1009",
        "cape spear": "1001",
        "terra nova": "1007",
        "random": "1007",
        "burgeo": "1003",
        "coast of bays": "1004",
        "central newfoundland": "1006",
        "twillingate": "1008",
    },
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
    if "bloc" in lower and ("bec" in lower or "béc" in lower):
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
    # Remove common prefixes (French articles in Quebec CD names)
    s = re.sub(r"^(le |la |les |l )", "", s)
    # Remove common suffixes/prefixes
    s = re.sub(r"\b(county|region|regional|district|municipality|division)\b", "", s)
    s = re.sub(r"\bno\.\s*\d+", "", s)
    # Remove punctuation and extra spaces
    s = re.sub(r"[^a-z0-9 ]", " ", s)
    s = re.sub(r"\s+", " ", s).strip()
    return s


def build_cd_lookup(map_data):
    """Build lookup structures for matching ridings to census divisions."""
    cds_by_province = {}  # province → list of {id, name, clean, words}
    cd_by_id = {}

    for r in map_data["regions"]:
        prov = r["pr"]
        cleaned = clean_name(r["n"])
        cd_info = {
            "id": r["id"],
            "name": r["n"],
            "clean": cleaned,
            "words": set(cleaned.split()) if cleaned else set(),
        }
        cd_by_id[r["id"]] = cd_info
        cds_by_province.setdefault(prov, []).append(cd_info)

    return cds_by_province, cd_by_id


def match_riding_to_cd(riding_name, province, cds_by_province):
    """Match a riding to a census division using multiple strategies."""
    # Strategy 1: keyword lookup for numbered-CD provinces
    keyword_map = KEYWORD_CD_MAP.get(province, {})
    if keyword_map:
        riding_lower = riding_name.lower().replace("--", " ").replace("-", " ")
        riding_lower = riding_lower.replace(".", " ").replace("'", " ")
        # Try longest keyword matches first (more specific)
        for keyword in sorted(keyword_map.keys(), key=len, reverse=True):
            if keyword in riding_lower:
                return keyword_map[keyword]

    # Strategy 2: name-based matching for named CDs
    cds = cds_by_province.get(province, [])
    if not cds:
        return None

    riding_clean = clean_name(riding_name)
    if not riding_clean:
        return None

    riding_words = set(riding_clean.split())

    # 2a: Exact clean name match
    for cd in cds:
        if cd["clean"] and cd["clean"] == riding_clean:
            return cd["id"]

    # 2b: Check if any CD name is fully contained in the riding name
    #     e.g., riding "Kamouraska--Rivière-du-Loup" contains CD "Kamouraska"
    best_match = None
    best_len = 0
    for cd in cds:
        if not cd["clean"]:
            continue
        # CD name appears as substring of riding name
        if cd["clean"] in riding_clean and len(cd["clean"]) > best_len:
            best_len = len(cd["clean"])
            best_match = cd["id"]
        # Riding name appears as substring of CD name
        elif riding_clean in cd["clean"] and len(riding_clean) > best_len:
            best_len = len(riding_clean)
            best_match = cd["id"]

    if best_match and best_len >= 3:
        return best_match

    # 2c: First-word match (for ridings like "Toronto Centre" → CD "Toronto")
    if riding_words:
        first_word = riding_clean.split()[0]
        if len(first_word) >= 4:  # Skip very short words
            for cd in cds:
                if cd["clean"] == first_word:
                    return cd["id"]
                # Also check if first word of riding matches first word of CD
                cd_first = cd["clean"].split()[0] if cd["clean"] else ""
                if cd_first == first_word and len(first_word) >= 5:
                    return cd["id"]

    # 2d: Word overlap scoring (relaxed threshold)
    best_score = 0
    best_id = None
    for cd in cds:
        if not cd["words"]:
            continue
        overlap = riding_words & cd["words"]
        if overlap:
            # Weight by length of overlapping words (longer = more specific)
            weight = sum(len(w) for w in overlap)
            score = weight / max(
                sum(len(w) for w in cd["words"]),
                sum(len(w) for w in riding_words),
            )
            if score > best_score and score >= 0.4 and weight >= 5:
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
    cols = df.columns.tolist()
    print(f"  Columns: {cols[:8]}...")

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
    date_col = find_col(["Election_Date", "Date"])

    if not all([province_col, riding_col, party_col, votes_col, date_col]):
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

    missing = [
        name for name, col in [
            ("Province", province_col), ("Riding", riding_col),
            ("Party", party_col), ("Votes", votes_col), ("Date", date_col),
        ]
        if col not in df.columns
    ]
    if missing:
        sys.exit(f"ERROR: Required columns not found in DataFrame: {', '.join(missing)}\n"
                 f"  Available columns: {list(df.columns)}")

    print(f"  Using: Province={province_col}, Riding={riding_col}, "
          f"Party={party_col}, Votes={votes_col}, Date={date_col}")

    # ── Filter to general elections only ──────────────────────
    type_col = find_col(["Election_Type"])
    if type_col and type_col in df.columns:
        before = len(df)
        df = df[df[type_col] == "General"].copy()
        print(f"  Filtered to General elections: {before} → {len(df)} records")

    # ── Process: extract year, normalize ──────────────────────
    print("\n[3/4] Processing election data...")

    df["year"] = pd.to_datetime(df[date_col], errors="coerce").dt.year
    df = df.dropna(subset=["year"])
    df["year"] = df["year"].astype(int)

    df["party_key"] = df[party_col].apply(normalize_party)
    df["prov_norm"] = df[province_col].apply(normalize_province)

    df[votes_col] = pd.to_numeric(df[votes_col], errors="coerce").fillna(0).astype(int)

    # Drop candidates with unknown/unrecorded party affiliation
    unknown_affiliations = {"Unknown", "Opposition"}
    before_unk = len(df)
    df = df[~df[party_col].isin(unknown_affiliations)].copy()
    print(f"  Dropped {before_unk - len(df)} records with unknown party affiliation")

    elections = sorted(df["year"].unique())
    print(f"  {len(elections)} elections: {elections[0]}–{elections[-1]}")

    # ── Match ridings to CDs ──────────────────────────────────
    print("\n[4/4] Mapping ridings to census divisions...")

    riding_cd_cache = {}
    match_count = 0
    fallback_count = 0

    riding_provs = df[[riding_col, "prov_norm"]].drop_duplicates()
    total_ridings = len(riding_provs)
    unmatched_by_prov = {}

    for _, row in riding_provs.iterrows():
        riding = row[riding_col]
        prov = row["prov_norm"]
        key = (riding, prov)

        cd_id = match_riding_to_cd(riding, prov, cds_by_province)
        if cd_id:
            riding_cd_cache[key] = [cd_id]
            match_count += 1
        else:
            # Province-level fallback: distribute to all CDs in province
            # using equal weight (will be divided by count later)
            prov_cds = [cd["id"] for cd in cds_by_province.get(prov, [])]
            if prov_cds:
                riding_cd_cache[key] = prov_cds
                fallback_count += 1
                unmatched_by_prov.setdefault(prov, []).append(riding)
            else:
                riding_cd_cache[key] = []

    pct = match_count * 100 // total_ridings if total_ridings else 0
    print(f"  Direct matches: {match_count}/{total_ridings} ({pct}%)")
    print(f"  Province fallback: {fallback_count}")
    print(f"  Unmatched: {total_ridings - match_count - fallback_count}")

    # Show unmatched by province
    for prov in sorted(unmatched_by_prov.keys()):
        ridings = unmatched_by_prov[prov]
        print(f"    {prov}: {len(ridings)} unmatched")

    # ── Aggregate per CD per election ─────────────────────────
    # Two-pass approach:
    #   1. Direct-matched ridings: aggregate their votes normally
    #   2. Province-fallback ridings: compute province-level seat counts
    #      and distribute to CDs that have no direct data

    # Pass 1: direct matches only
    cd_elections = {}  # cd_id → { year → { party → total_votes } }
    cd_direct = set()  # CDs that have at least one directly-matched riding

    for _, row in df.iterrows():
        riding = row[riding_col]
        prov = row["prov_norm"]
        year = row["year"]
        party = row["party_key"]
        votes = row[votes_col]

        key = (riding, prov)
        cd_ids = riding_cd_cache.get(key, [])

        # Only process direct matches (single CD) in this pass
        if len(cd_ids) != 1:
            continue

        cd_id = cd_ids[0]
        cd_direct.add(cd_id)
        cd_elections.setdefault(cd_id, {}).setdefault(year, {})
        cd_elections[cd_id][year][party] = (
            cd_elections[cd_id][year].get(party, 0) + votes
        )

    # Pass 2: province-level aggregation for CDs with no direct data
    # For each province + year: compute overall party vote totals from
    # ALL ridings (direct + fallback) to get province-level result
    prov_year_votes = {}  # (prov, year) → { party → total_votes }

    for _, row in df.iterrows():
        prov = row["prov_norm"]
        year = row["year"]
        party = row["party_key"]
        votes = row[votes_col]

        k = (prov, year)
        prov_year_votes.setdefault(k, {})
        prov_year_votes[k][party] = prov_year_votes[k].get(party, 0) + votes

    # Assign province-level data to CDs that lack direct matches
    all_cd_ids = set(cd_by_id.keys())
    cds_without_direct = all_cd_ids - cd_direct

    for cd_id in cds_without_direct:
        prov = None
        for r in map_data["regions"]:
            if r["id"] == cd_id:
                prov = r["pr"]
                break
        if not prov:
            continue

        for year in elections:
            k = (prov, year)
            if k in prov_year_votes:
                cd_elections.setdefault(cd_id, {})
                cd_elections[cd_id][year] = dict(prov_year_votes[k])

    print(f"\n  CDs with direct riding data: {len(cd_direct)}")
    print(f"  CDs using province-level data: {len(cds_without_direct)}")

    # ── Convert to vote percentages and determine winners ─────
    politics_data = {}

    for cd_id, years_data in cd_elections.items():
        el = {}
        for year, parties in sorted(years_data.items()):
            total_votes = sum(parties.values())
            if total_votes == 0:
                continue

            vote_pcts = {}
            for party, votes in parties.items():
                pct = round(votes * 100 / total_votes)
                if pct > 0:
                    vote_pcts[party] = pct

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
