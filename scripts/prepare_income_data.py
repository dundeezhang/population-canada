#!/usr/bin/env python3
"""
Download and process Statistics Canada income data by census division.

Downloads:
  Table 98-10-0057-01 — Household income statistics by household type (2021 Census)
  Contains median household total income for 2015 and 2020 (in 2020 constant dollars)
  for all 293 census divisions.

Outputs:
  data/income_data.json — Income data keyed by CDUID
"""

import io
import json
import os
import sys
import zipfile
from pathlib import Path

import pandas as pd
import requests

DATA_DIR = Path(__file__).resolve().parent.parent / "data"
CACHE_DIR = DATA_DIR / "_cache"

# Table 98-10-0057-01: Household income statistics by household type
# 2021 Census — includes both 2020 and 2015 median income (in 2020 constant dollars)
INCOME_URL = "https://www150.statcan.gc.ca/n1/tbl/csv/98100057-eng.zip"


def download_file(url, dest_dir, desc="file"):
    """Download a ZIP and extract it."""
    dest_dir.mkdir(parents=True, exist_ok=True)
    print(f"  Downloading {desc}...")
    resp = requests.get(url, timeout=600, stream=True)
    resp.raise_for_status()
    total = int(resp.headers.get("content-length", 0))
    data = bytearray()
    for chunk in resp.iter_content(chunk_size=1024 * 512):
        data.extend(chunk)
        if total:
            print(f"\r  {len(data)*100//total}%", end="", flush=True)
    print()
    with zipfile.ZipFile(io.BytesIO(bytes(data))) as zf:
        zf.extractall(dest_dir)


def load_income():
    """Load income data from Table 98-10-0057-01."""
    cache = CACHE_DIR / "income"
    csv_files = [
        f for f in cache.glob("*.csv")
        if "MetaData" not in f.name and f.stat().st_size > 100_000
    ] if cache.exists() else []

    if not csv_files:
        print("\n[1/2] Downloading income data...")
        download_file(INCOME_URL, cache, "Table 98-10-0057-01 (2021 Census income)")
        csv_files = [
            f for f in cache.glob("*.csv")
            if "MetaData" not in f.name and f.stat().st_size > 100_000
        ]

    if not csv_files:
        sys.exit("ERROR: No income CSV found.")

    print(f"  Reading {csv_files[0].name}...")
    df = pd.read_csv(csv_files[0], encoding="utf-8-sig", low_memory=False)
    print(f"  Loaded {len(df)} records.")
    return df


def process_income(df):
    """Extract median household income by census division."""
    print("\n[2/2] Processing income data...")

    # Filter for overall totals (all household sizes, all household types)
    size_col = [c for c in df.columns if "Household size" in c][0]
    type_col = [c for c in df.columns if "Household type" in c][0]

    mask = (
        (df[size_col] == "Total - Households by household size")
        & (df[type_col].str.contains("Total", na=False))
    )
    totals = df[mask].copy()

    # Extract CDUID from DGUID and filter for CD level (geo code '03')
    totals["cduid"] = totals["DGUID"].str[9:13]
    totals["geo_level"] = totals["DGUID"].str[7:9]
    cd = totals[totals["geo_level"] == "03"].copy()

    print(f"  Found {len(cd)} census divisions.")

    # Find income columns
    inc_2020_col = [c for c in df.columns if "total income (2020)" in c.lower()][0]
    inc_2015_col = [c for c in df.columns if "total income (2015)" in c.lower()][0]

    # Also get after-tax income
    aft_2020_col = [c for c in df.columns if "after-tax income (2020)" in c.lower()][0]
    aft_2015_col = [c for c in df.columns if "after-tax income (2015)" in c.lower()][0]

    # Build income data dict
    income_data = {}
    for _, row in cd.iterrows():
        cduid = row["cduid"]
        inc_2020 = pd.to_numeric(row[inc_2020_col], errors="coerce")
        inc_2015 = pd.to_numeric(row[inc_2015_col], errors="coerce")
        aft_2020 = pd.to_numeric(row[aft_2020_col], errors="coerce")
        aft_2015 = pd.to_numeric(row[aft_2015_col], errors="coerce")

        # Build income-by-year dict (using income reference years)
        by_year = {}
        if not pd.isna(inc_2015):
            by_year["2015"] = int(inc_2015)
        if not pd.isna(inc_2020):
            by_year["2020"] = int(inc_2020)

        if not by_year:
            continue

        values = list(by_year.values())
        highest = max(values)
        highest_year = [y for y, v in by_year.items() if v == highest][0]

        income_data[cduid] = {
            "byYear": by_year,
            "latest": int(inc_2020) if not pd.isna(inc_2020) else None,
            "highest": highest,
            "highestYear": highest_year,
            "afterTax": {
                **({"2015": int(aft_2015)} if not pd.isna(aft_2015) else {}),
                **({"2020": int(aft_2020)} if not pd.isna(aft_2020) else {}),
            },
            "geo": row["GEO"],
        }

    # Summary stats
    latest_vals = [d["latest"] for d in income_data.values() if d["latest"]]
    if latest_vals:
        print(f"  2020 median income range: ${min(latest_vals):,} - ${max(latest_vals):,}")
        avg = sum(latest_vals) / len(latest_vals)
        print(f"  Mean: ${avg:,.0f}")

    return income_data


def main():
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    CACHE_DIR.mkdir(parents=True, exist_ok=True)

    print("=" * 60)
    print("Canada Census Division — Income Data Preparation")
    print("Source: Statistics Canada, Table 98-10-0057-01")
    print("=" * 60)

    df = load_income()
    income_data = process_income(df)

    outpath = DATA_DIR / "income_data.json"
    with open(outpath, "w") as f:
        json.dump(income_data, f, indent=2)

    size_kb = outpath.stat().st_size / 1024
    print(f"\n  Output: {outpath} ({size_kb:.0f} KB)")
    print(f"  {len(income_data)} census divisions with income data")

    # Distribution by income bracket
    brackets = [
        (0, 60000, "< $60K"),
        (60000, 72000, "$60K-$72K"),
        (72000, 84000, "$72K-$84K"),
        (84000, 100000, "$84K-$100K"),
        (100000, float("inf"), "> $100K"),
    ]
    print("\n  Income bracket distribution (2020):")
    for lo, hi, label in brackets:
        count = sum(
            1 for d in income_data.values()
            if d["latest"] and lo <= d["latest"] < hi
        )
        print(f"    {label:>12}: {count:3d} CDs  {'#' * count}")

    print("\n" + "=" * 60)
    print("DONE!")
    print("=" * 60)


if __name__ == "__main__":
    main()
