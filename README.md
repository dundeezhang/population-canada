# When Did Canada Peak?

Interactive map showing when each Canadian census division reached its peak population, coloured by decade.

Built with Next.js, D3, and data from Statistics Canada.

By [Dundee Zhang](https://dundeezhang.com) 2026, inspired by [Audrey Lo](https://audrlo.com/map).

## Getting Started

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Data Pipeline

The map data is pre-computed and checked into `public/data/map.json`. To regenerate it from source:

```bash
pip install -r scripts/requirements.txt
python scripts/prepare_data.py
```

This downloads census division boundaries and population estimates (Table 17-10-0139-01) from Statistics Canada, computes peak decades, and outputs a TopoJSON file.

## Deployment

```bash
npm run build
```

Deploy to Vercel, or any static host — the `public/` directory contains all required data.

## Data Source

[Statistics Canada, Table 17-10-0139-01](https://www150.statcan.gc.ca/t1/tbl1/en/tv.action?pid=1710013901) — Population estimates by census division, 1986-2022.
