#!/usr/bin/env python3
"""
Download and process Statistics Canada census division data.

Downloads:
  1. Census Division cartographic boundary file (2021 Census)
  2. Population estimates by Census Division (Table 17-10-0139-01, 2001-2024)

Outputs:
  data/canada_cd.topo.json — TopoJSON with population data and peak decade
"""

import io
import json
import os
import subprocess
import sys
import zipfile
from pathlib import Path

import pandas as pd
import requests

DATA_DIR = Path(__file__).resolve().parent.parent / "data"
CACHE_DIR = DATA_DIR / "_cache"

BOUNDARY_URL = (
    "https://www12.statcan.gc.ca/census-recensement/2021/geo/sip-pis/"
    "boundary-limites/files-fichiers/lcd_000b21a_e.zip"
)
POPULATION_URL = "https://www150.statcan.gc.ca/n1/tbl/csv/17100139-eng.zip"


def download_file(url, dest_dir, desc="file"):
    """Download a ZIP and extract it. Skips if already cached."""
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


def load_boundaries():
    """Load Census Division boundaries as GeoDataFrame."""
    import geopandas as gpd

    cache = CACHE_DIR / "boundaries"
    shp_files = list(cache.glob("*.shp")) if cache.exists() else []
    if not shp_files:
        print("\n[1/3] Downloading Census Division boundaries...")
        download_file(BOUNDARY_URL, cache, "boundary shapefile (2021 Census)")
        shp_files = list(cache.glob("*.shp"))

    if not shp_files:
        sys.exit("ERROR: No .shp file found.")

    print(f"  Reading {shp_files[0].name}...")
    gdf = gpd.read_file(shp_files[0])
    gdf = gdf.to_crs(epsg=4326)
    print(f"  Loaded {len(gdf)} census divisions.")
    return gdf


def load_population():
    """Load population data, pre-filtering the large CSV for speed."""
    cache = CACHE_DIR / "population"
    filtered_path = cache / "filtered.csv"

    # Check if we already have a filtered file
    if filtered_path.exists() and filtered_path.stat().st_size > 1000:
        print(f"\n[2/3] Using pre-filtered population data...")
    else:
        # Download if raw CSV not present
        raw_csvs = [f for f in cache.glob("*.csv") if "MetaData" not in f.name
                     and f.stat().st_size > 100_000] if cache.exists() else []
        if not raw_csvs:
            print("\n[2/3] Downloading population estimates...")
            download_file(POPULATION_URL, cache, "population data (2001-2024)")
            raw_csvs = [f for f in cache.glob("*.csv") if "MetaData" not in f.name
                         and f.stat().st_size > 100_000]

        raw_csv = raw_csvs[0]
        print(f"  Pre-filtering {raw_csv.name} (this may take a moment)...")

        # Use grep for speed: extract header + "Both sexes","All ages" rows
        with open(raw_csv, "r", encoding="utf-8-sig") as fin:
            header = fin.readline()
        with open(filtered_path, "w", encoding="utf-8") as fout:
            fout.write(header)
            with open(raw_csv, "r", encoding="utf-8-sig") as fin:
                for line in fin:
                    if '"Both sexes","All ages"' in line:
                        fout.write(line)

        print(f"  Filtered to {sum(1 for _ in open(filtered_path))} rows.")

    df = pd.read_csv(filtered_path, encoding="utf-8-sig", low_memory=False)
    print(f"  Loaded {len(df)} population records.")
    return df


def extract_cduid(dguid):
    """Extract 4-digit CDUID from DGUID like '2016A00031001'."""
    if not isinstance(dguid, str) or len(dguid) < 13:
        return None
    return dguid[9:13]


def process_population(df):
    """Compute peak decade per census division."""
    print("\n  Processing population by decade...")

    # Normalize column names
    df.columns = [c.strip().upper() for c in df.columns]

    date_col = "REF_DATE"
    dguid_col = "DGUID"
    geo_col = "GEO"
    val_col = "VALUE"

    df["year"] = pd.to_numeric(df[date_col].astype(str).str[:4], errors="coerce")
    df["population"] = pd.to_numeric(df[val_col], errors="coerce")
    df["cduid"] = df[dguid_col].apply(extract_cduid)
    df = df.dropna(subset=["cduid", "population", "year"])
    df = df[df["cduid"].str.len() == 4]

    # Decade = floor to nearest 10
    df["decade"] = (df["year"] // 10 * 10).astype(int)

    # Max population per CD per decade
    decade_pop = df.groupby(["cduid", "decade"])["population"].max().reset_index()
    pop_wide = decade_pop.pivot(index="cduid", columns="decade", values="population")
    pop_wide.columns = [str(int(c)) for c in pop_wide.columns]

    # Geo names lookup
    geo_names = df.groupby("cduid")[geo_col].first().to_dict()

    cd_data = {}
    for cduid in pop_wide.index:
        row = pop_wide.loc[cduid].dropna()
        if len(row) == 0:
            continue
        pop_dict = {k: int(v) for k, v in row.items()}
        peak_decade = int(row.idxmax())
        cd_data[cduid] = {
            "population": pop_dict,
            "peak_decade": peak_decade,
            "peak_pop": int(row.max()),
            "latest_pop": int(row.iloc[-1]),
            "geo_name": geo_names.get(cduid, ""),
        }

    decades_found = sorted({d["peak_decade"] for d in cd_data.values()})
    print(f"  {len(cd_data)} census divisions across decades: {decades_found}")
    return cd_data


def merge_and_export(gdf, cd_data):
    """Merge population data with boundaries and export TopoJSON."""
    import topojson as tp

    print("\n[3/3] Merging and converting to TopoJSON...")

    for col in ["peak_decade", "peak_pop", "latest_pop", "population"]:
        gdf[col] = None

    for idx, row in gdf.iterrows():
        cduid = row.get("CDUID", "")
        data = cd_data.get(cduid, {})
        if data:
            gdf.at[idx, "peak_decade"] = data.get("peak_decade")
            gdf.at[idx, "peak_pop"] = data.get("peak_pop")
            gdf.at[idx, "latest_pop"] = data.get("latest_pop")
            gdf.at[idx, "population"] = json.dumps(data.get("population", {}))

    keep = ["CDUID", "CDNAME", "CDTYPE", "PRUID", "PRNAME",
            "peak_decade", "peak_pop", "latest_pop", "population", "geometry"]
    gdf = gdf[[c for c in keep if c in gdf.columns]]

    print("  Simplifying geometry...")
    topo = tp.Topology(gdf, toposimplify=0.001, prequantize=True)
    topo_dict = topo.to_dict()

    # Fix serialized types in properties
    obj_name = list(topo_dict["objects"].keys())[0]
    for geom in topo_dict["objects"][obj_name]["geometries"]:
        props = geom.get("properties", {})
        # Parse population JSON string back to object
        pop = props.get("population", "{}")
        if isinstance(pop, str):
            try:
                props["population"] = json.loads(pop)
            except Exception:
                props["population"] = {}
        # Ensure peak_decade is int
        pd_ = props.get("peak_decade")
        if pd_ is not None:
            try:
                props["peak_decade"] = int(float(pd_))
            except (ValueError, TypeError):
                pass
        # Ensure numeric fields are int or None
        for key in ("peak_pop", "latest_pop"):
            v = props.get(key)
            if v is not None:
                try:
                    props[key] = int(float(v))
                except (ValueError, TypeError):
                    pass

    outpath = DATA_DIR / "canada_cd.topo.json"
    with open(outpath, "w") as f:
        json.dump(topo_dict, f)

    size_mb = outpath.stat().st_size / (1024 * 1024)
    print(f"  Output: {outpath} ({size_mb:.1f} MB)")
    return outpath


def main():
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    CACHE_DIR.mkdir(parents=True, exist_ok=True)

    print("=" * 60)
    print("Canada Census Division — Data Preparation")
    print("Source: Statistics Canada")
    print("=" * 60)

    for pkg in ("geopandas", "topojson"):
        try:
            __import__(pkg)
        except ImportError:
            sys.exit(f"Missing: {pkg}. Install with: pip install {pkg}")

    gdf = load_boundaries()
    pop_df = load_population()
    cd_data = process_population(pop_df)
    outpath = merge_and_export(gdf, cd_data)

    # Summary
    print("\n" + "=" * 60)
    print("DONE!")
    print(f"Output: {outpath}")
    print("Serve with: python -m http.server 8000")
    print("Then open: http://localhost:8000")
    print("=" * 60)

    decades = {}
    for d in cd_data.values():
        p = d.get("peak_decade")
        if p:
            decades[p] = decades.get(p, 0) + 1
    print("\nPeak decade distribution:")
    for decade in sorted(decades):
        print(f"  {decade}s: {decades[decade]:>4} CDs  {'#' * decades[decade]}")


if __name__ == "__main__":
    main()
