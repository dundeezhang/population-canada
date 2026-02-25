"use client";

import { memo, useEffect, useState } from "react";
import DOMPurify from "dompurify";
import {
  type IncomeRegion,
  getIncomeColor,
  fmtIncome,
  fmtIncomeShort,
  INCOME_BRACKETS,
} from "@/lib/types";

interface Props {
  region: IncomeRegion;
  onClose: () => void;
}

interface WikiData {
  title: string;
  extract?: string;
  extract_html?: string;
  thumbnail?: { source: string };
  content_urls?: { desktop?: { page?: string } };
  titles?: { canonical?: string };
}

export default memo(function IncomeSidebar({ region, onClose }: Props) {
  const [wiki, setWiki] = useState<WikiData | null | "loading" | "none">(
    "loading"
  );

  useEffect(() => {
    const controller = new AbortController();
    setWiki("loading");
    fetchWiki(region, controller.signal).then((data) => {
      if (!controller.signal.aborted) setWiki(data ?? "none");
    });
    return () => controller.abort();
  }, [region.id]);

  const inc = region.income;
  const years = Object.keys(inc).sort();
  const values = years.map((y) => inc[y]);
  const maxInc = Math.max(...values, 1);

  // Find the bracket for current income
  const bracket = INCOME_BRACKETS.find(
    (b) =>
      region.medianIncome != null &&
      region.medianIncome >= b.min &&
      region.medianIncome < b.max
  );

  // Income change between earliest and latest
  const change =
    years.length >= 2
      ? (() => {
          const earliest = inc[years[0]];
          const latest = inc[years[years.length - 1]];
          if (!earliest || !latest) return "N/A";
          const pct = ((latest - earliest) / earliest) * 100;
          return pct >= 0 ? `+${pct.toFixed(1)}%` : `${pct.toFixed(1)}%`;
        })()
      : "N/A";

  // After-tax income (latest)
  const afterTaxYears = Object.keys(region.afterTax).sort();
  const latestAfterTax =
    afterTaxYears.length > 0
      ? region.afterTax[afterTaxYears[afterTaxYears.length - 1]]
      : null;

  return (
    <div className="sidebar-overlay">
      <div className="sidebar-inner">
        <button className="sidebar-close" onClick={onClose} aria-label="Close">
          &times;
        </button>

        <div className="sidebar-header">
          <h2>{region.name}</h2>
          <p>{region.province}</p>
        </div>

        <div className="stats-grid">
          <div className="stat-card">
            <div className="stat-label">Income Bracket</div>
            <div className="stat-value">
              {bracket ? (
                <span
                  className="decade-badge"
                  style={{
                    background: bracket.color,
                    color: bracket.min >= 72000 ? "#fff" : "#1a1a1a",
                  }}
                >
                  {bracket.label}
                </span>
              ) : (
                "N/A"
              )}
            </div>
          </div>
          <div className="stat-card">
            <div className="stat-label">Median Income (2020)</div>
            <div className="stat-value">{fmtIncome(region.medianIncome)}</div>
          </div>
          <div className="stat-card">
            <div className="stat-label">After-Tax (2020)</div>
            <div className="stat-value">{fmtIncome(latestAfterTax)}</div>
          </div>
          <div className="stat-card">
            <div className="stat-label">Change (2015&ndash;2020)</div>
            <div className="stat-value">{change}</div>
          </div>
        </div>

        {/* Income bar chart */}
        {years.length > 0 && (
          <div className="chart-container">
            <IncomeChart
              years={years}
              values={values}
              maxInc={maxInc}
              highestYear={region.highestYear}
              medianIncome={region.medianIncome}
            />
          </div>
        )}

        {/* Wikipedia */}
        <div className="wiki-section">
          <h3>Wikipedia</h3>
          {wiki === "loading" && (
            <p className="wiki-loading">Loading article&hellip;</p>
          )}
          {wiki === "none" && (
            <p className="wiki-not-found">
              No Wikipedia article found for this census division.
            </p>
          )}
          {wiki != null && wiki !== "loading" && wiki !== "none" && (
            <WikiContent data={wiki} />
          )}
        </div>
      </div>
    </div>
  );
});

/* ── Income bar chart (pure SVG) ──────────────────────── */

function IncomeChart({
  years,
  values,
  maxInc,
  highestYear,
  medianIncome,
}: {
  years: string[];
  values: number[];
  maxInc: number;
  highestYear: string | null;
  medianIncome: number | null;
}) {
  const barW = 58;
  const gap = 8;
  const chartH = 120;
  const padTop = 18;
  const padBot = 22;
  const totalW = years.length * (barW + gap) - gap;
  const totalH = chartH + padTop + padBot;

  return (
    <svg viewBox={`0 0 ${totalW} ${totalH}`}>
      {years.map((y, i) => {
        const h = (values[i] / maxInc) * chartH;
        const x = i * (barW + gap);
        const yPos = padTop + chartH - h;
        const isHighest = y === highestYear;
        return (
          <g key={y}>
            <rect
              x={x}
              y={yPos}
              width={barW}
              height={h}
              rx={1}
              fill={isHighest ? getIncomeColor(medianIncome) : "#d4d4d4"}
            />
            <text
              x={x + barW / 2}
              y={yPos - 3}
              textAnchor="middle"
              className="chart-val-label"
            >
              {fmtIncomeShort(values[i])}
            </text>
            <text
              x={x + barW / 2}
              y={padTop + chartH + 14}
              textAnchor="middle"
              className="chart-bar-label"
            >
              {y}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

/* ── Wikipedia fetching ───────────────────────────────── */

async function fetchWiki(region: IncomeRegion, signal?: AbortSignal): Promise<WikiData | null> {
  const province = region.province.replace(/ \/ .+$/, "");

  const terms: string[] = [];
  if (!/^Division No/i.test(region.name)) {
    switch (region.type) {
      case "RM":
        terms.push(`Regional Municipality of ${region.name}`);
        terms.push(`${region.name} Region`);
        break;
      case "CDR":
        terms.push(`${region.name} Region`);
        terms.push(`Regional Municipality of ${region.name}`);
        break;
      case "RD":
        terms.push(`${region.name} Regional District`);
        break;
      case "MRC":
        terms.push(`${region.name} Regional County Municipality`);
        terms.push(`${region.name} MRC`);
        break;
      case "CTY":
        terms.push(`${region.name} County, ${province}`);
        terms.push(`${region.name} County`);
        break;
      case "CT":
        terms.push(`${region.name} County, ${province}`);
        break;
      case "DIS":
        terms.push(`${region.name} District, ${province}`);
        terms.push(`District of ${region.name}`);
        break;
      case "DM":
        terms.push(`District Municipality of ${region.name}`);
        terms.push(`${region.name} District, ${province}`);
        break;
      case "UC":
        terms.push(`United Counties of ${region.name}`);
        break;
      case "REG":
        terms.push(`${region.name} Region, ${province}`);
        terms.push(`${region.name} Region`);
        break;
      case "TER":
      case "TÉ":
        terms.push(`${region.name}, ${province}`);
        break;
    }
    terms.push(`${region.name}, ${province}`);
    terms.push(region.name);
  } else {
    terms.push(province);
  }

  for (const term of terms) {
    if (signal?.aborted) return null;
    const data = await tryWikiSummary(term, signal);
    if (data) return data;
  }

  return wikiSearch(`${region.name} ${province} Canada`, signal);
}

async function tryWikiSummary(term: string, signal?: AbortSignal): Promise<WikiData | null> {
  try {
    const r = await fetch(
      `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(term)}`,
      { signal: signal ?? AbortSignal.timeout(5000) }
    );
    if (!r.ok) return null;
    const data = await r.json();
    if (data.type === "disambiguation" || !data.extract) return null;
    return data;
  } catch {
    return null;
  }
}

async function wikiSearch(query: string, signal?: AbortSignal): Promise<WikiData | null> {
  try {
    const r = await fetch(
      `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(query)}&format=json&origin=*&srlimit=1`,
      { signal: signal ?? AbortSignal.timeout(5000) }
    );
    if (!r.ok) return null;
    const data = await r.json();
    const title = data.query?.search?.[0]?.title;
    if (!title) return null;
    return tryWikiSummary(title, signal);
  } catch {
    return null;
  }
}

/* ── Wikipedia content ────────────────────────────────── */

function WikiContent({ data }: { data: WikiData }) {
  const cleanExtract = data.extract_html
    ? DOMPurify.sanitize(data.extract_html)
    : null;

  return (
    <>
      {data.thumbnail?.source && (
        <img
          className="wiki-thumbnail"
          src={data.thumbnail.source}
          alt=""
          loading="lazy"
        />
      )}
      {cleanExtract ? (
        <div
          className="wiki-extract"
          dangerouslySetInnerHTML={{ __html: cleanExtract }}
        />
      ) : data.extract ? (
        <p className="wiki-extract">{data.extract}</p>
      ) : null}
      {data.content_urls?.desktop?.page && (
        <a
          className="wiki-link"
          href={data.content_urls.desktop.page}
          target="_blank"
          rel="noopener noreferrer"
        >
          View the full article on Wikipedia &rarr;
        </a>
      )}
    </>
  );
}
