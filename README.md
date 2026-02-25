# Canada by the Numbers

Interactive maps exploring Canadian census data across population, income, and politics — all mapped by census division.

Built with Next.js, D3, and data from Statistics Canada.

By [Dundee Zhang](https://dundeezhang.com) 2026, inspired by [Audrey Lo](https://audrlo.com/map).

## Maps

- **Population** — When did each census division reach its peak population? Four decades of demographic shifts across 293 regions.
- **Income** — Median household income mapped across 293 census divisions, with 2015 and 2020 data from the 2021 Census.
- **Politics** — Coming soon. Federal election results by census division.

## Getting Started

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Data Pipeline

Map data is pre-computed and checked into `public/data/`. To regenerate from source:

```bash
pip install -r scripts/requirements.txt

# Population
python scripts/prepare_data.py

# Income
python scripts/prepare_income_data.py
node scripts/build_income_map_data.mjs
```

## Deployment

```bash
npm run build
```

Deploy to Vercel, or any static host — the `public/` directory contains all required data.

## Data Sources

- [Statistics Canada, Table 17-10-0139-01](https://www150.statcan.gc.ca/t1/tbl1/en/tv.action?pid=1710013901) — Population estimates by census division, 1986–2022.
- [Statistics Canada, Table 98-10-0057-01](https://www150.statcan.gc.ca/t1/tbl1/en/tv.action?pid=9810005701) — Household income statistics by household type, 2021 Census.
