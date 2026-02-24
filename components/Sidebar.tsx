"use client";

import { memo, useEffect, useState } from "react";
import { type Region, getColor, fmtNum, fmtNumShort } from "@/lib/types";

interface Props {
  region: Region;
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

export default memo(function Sidebar({ region, onClose }: Props) {
  const [wiki, setWiki] = useState<WikiData | null | "loading" | "none">(
    "loading"
  );

  useEffect(() => {
    setWiki("loading");
    fetchWiki(region).then((data) => setWiki(data ?? "none"));
  }, [region.id]);

  const pop = region.population;
  const decades = Object.keys(pop).sort();
  const values = decades.map((d) => pop[d]);
  const maxPop = Math.max(...values, 1);

  const change =
    region.peakPop && region.latestPop
      ? region.peakPop === region.latestPop
        ? "At peak"
        : `${(((region.latestPop - region.peakPop) / region.peakPop) * 100).toFixed(1)}%`
      : "N/A";

  return (
    <div className="sidebar-overlay">
      <div className="sidebar-inner">
        <button className="sidebar-close" onClick={onClose}>
          &times;
        </button>

        <div className="sidebar-header">
          <h2>{region.name}</h2>
          <p>{region.province}</p>
        </div>

        <div className="stats-grid">
          <div className="stat-card">
            <div className="stat-label">Peak Decade</div>
            <div className="stat-value">
              {region.peakDecade != null ? (
                <span
                  className="decade-badge"
                  style={{ background: getColor(region.peakDecade) }}
                >
                  {region.peakDecade}s
                </span>
              ) : (
                "N/A"
              )}
            </div>
          </div>
          <div className="stat-card">
            <div className="stat-label">Peak Population</div>
            <div className="stat-value">{fmtNum(region.peakPop)}</div>
          </div>
          <div className="stat-card">
            <div className="stat-label">Latest Population</div>
            <div className="stat-value">{fmtNum(region.latestPop)}</div>
          </div>
          <div className="stat-card">
            <div className="stat-label">Change from Peak</div>
            <div className="stat-value">{change}</div>
          </div>
        </div>

        {/* Population bar chart — pure SVG */}
        {decades.length > 0 && (
          <div className="chart-container">
            <PopChart
              decades={decades}
              values={values}
              maxPop={maxPop}
              peakDecade={region.peakDecade}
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

/* ── Bar chart (pure SVG) ─────────────────────────────── */

function PopChart({
  decades,
  values,
  maxPop,
  peakDecade,
}: {
  decades: string[];
  values: number[];
  maxPop: number;
  peakDecade: number | null;
}) {
  const barW = 38;
  const gap = 6;
  const chartH = 120;
  const padTop = 18;
  const padBot = 22;
  const totalW = decades.length * (barW + gap) - gap;
  const totalH = chartH + padTop + padBot;

  return (
    <svg viewBox={`0 0 ${totalW} ${totalH}`}>
      {decades.map((d, i) => {
        const h = (values[i] / maxPop) * chartH;
        const x = i * (barW + gap);
        const y = padTop + chartH - h;
        const isPeak = parseInt(d) === peakDecade;
        return (
          <g key={d}>
            <rect
              x={x}
              y={y}
              width={barW}
              height={h}
              rx={1}
              fill={isPeak ? getColor(peakDecade) : "#d4d4d4"}
            />
            <text
              x={x + barW / 2}
              y={y - 3}
              textAnchor="middle"
              className="chart-val-label"
            >
              {fmtNumShort(values[i])}
            </text>
            <text
              x={x + barW / 2}
              y={padTop + chartH + 14}
              textAnchor="middle"
              className="chart-bar-label"
            >
              {d}s
            </text>
          </g>
        );
      })}
    </svg>
  );
}

/* ── Wikipedia fetching ───────────────────────────────── */

async function fetchWiki(region: Region): Promise<WikiData | null> {
  const province = region.province.replace(/ \/ .+$/, "");

  const terms: string[] = [];
  if (!/^Division No/i.test(region.name)) {
    // Try census-division-specific article names first to avoid
    // getting city articles instead of region articles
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
    const data = await tryWikiSummary(term);
    if (data) return data;
  }

  // Fallback: search API
  return wikiSearch(`${region.name} ${province} Canada`);
}

async function tryWikiSummary(term: string): Promise<WikiData | null> {
  try {
    const r = await fetch(
      `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(term)}`
    );
    if (!r.ok) return null;
    const data = await r.json();
    if (data.type === "disambiguation" || !data.extract) return null;
    return data;
  } catch {
    return null;
  }
}

async function wikiSearch(query: string): Promise<WikiData | null> {
  try {
    const r = await fetch(
      `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(query)}&format=json&origin=*&srlimit=1`
    );
    if (!r.ok) return null;
    const data = await r.json();
    const title = data.query?.search?.[0]?.title;
    if (!title) return null;
    return tryWikiSummary(title);
  } catch {
    return null;
  }
}

/* ── Wikipedia content ────────────────────────────────── */

function WikiContent({ data }: { data: WikiData }) {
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
      {data.extract_html ? (
        <div
          className="wiki-extract"
          dangerouslySetInnerHTML={{ __html: data.extract_html }}
        />
      ) : data.extract ? (
        <p className="wiki-extract">{data.extract}</p>
      ) : null}
      {data.content_urls?.desktop?.page && (
        <a
          className="wiki-link"
          href={data.content_urls.desktop.page}
          target="_blank"
          rel="noopener"
        >
          View the full article on Wikipedia &rarr;
        </a>
      )}
    </>
  );
}
