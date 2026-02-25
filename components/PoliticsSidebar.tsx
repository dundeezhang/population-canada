"use client";

import { memo, useEffect, useState, useCallback } from "react";
import DOMPurify from "dompurify";
import {
  type PoliticsRegion,
  PARTY_COLORS,
  PARTY_NAMES,
  getPartyColor,
} from "@/lib/types";

interface Props {
  region: PoliticsRegion;
  selectedYear: number;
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

export default memo(function PoliticsSidebar({
  region,
  selectedYear,
  onClose,
}: Props) {
  const [wiki, setWiki] = useState<WikiData | null | "loading" | "none">(
    "loading"
  );
  const [hoverYear, setHoverYear] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    setWiki("loading");
    fetchWiki(region, controller.signal).then((data) => {
      if (!controller.signal.aborted) setWiki(data ?? "none");
    });
    return () => controller.abort();
  }, [region.id]);

  const el = region.elections;
  const years = Object.keys(el).sort();
  const yearStr = String(selectedYear);
  const current = el[yearStr];

  // Stats
  const winner = current?.w ?? null;
  const winnerPct = current?.v?.[winner ?? ""] ?? 0;
  const electionsCount = years.length;

  // Strongest party (most wins historically)
  const winCounts: Record<string, number> = {};
  for (const y of years) {
    const w = el[y].w;
    winCounts[w] = (winCounts[w] || 0) + 1;
  }
  const strongest =
    Object.keys(winCounts).length > 0
      ? Object.entries(winCounts).sort((a, b) => b[1] - a[1])[0][0]
      : null;

  // All parties that appear across all elections for this CD
  const allParties = new Set<string>();
  for (const y of years) {
    for (const p of Object.keys(el[y].v)) {
      allParties.add(p);
    }
  }

  // Sort parties by total vote share (descending) for consistent ordering
  const sortedParties = [...allParties].sort((a, b) => {
    const totalA = years.reduce((s, y) => s + (el[y].v[a] || 0), 0);
    const totalB = years.reduce((s, y) => s + (el[y].v[b] || 0), 0);
    return totalB - totalA;
  });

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
            <div className="stat-label">Winner ({selectedYear})</div>
            <div className="stat-value">
              {winner ? (
                <span
                  className="decade-badge"
                  style={{ background: getPartyColor(winner) }}
                >
                  {PARTY_NAMES[winner] ?? winner}
                </span>
              ) : (
                "N/A"
              )}
            </div>
          </div>
          <div className="stat-card">
            <div className="stat-label">Vote Share</div>
            <div className="stat-value">
              {winner ? `${winnerPct}%` : "N/A"}
            </div>
          </div>
          <div className="stat-card">
            <div className="stat-label">Elections Covered</div>
            <div className="stat-value">{electionsCount}</div>
          </div>
          <div className="stat-card">
            <div className="stat-label">Strongest Party</div>
            <div className="stat-value">
              {strongest ? (
                <span
                  className="decade-badge"
                  style={{ background: getPartyColor(strongest) }}
                >
                  {PARTY_NAMES[strongest] ?? strongest}
                </span>
              ) : (
                "N/A"
              )}
            </div>
          </div>
        </div>

        {/* Multi-line vote share chart */}
        {years.length > 1 && (
          <div className="chart-container">
            <PartyChart
              years={years}
              elections={el}
              parties={sortedParties}
              hoverYear={hoverYear}
              onHoverYear={setHoverYear}
            />
          </div>
        )}

        {/* Hover detail */}
        {hoverYear && el[hoverYear] && (
          <div className="chart-hover-detail">
            <strong>{hoverYear}</strong>
            {sortedParties
              .filter((p) => el[hoverYear].v[p])
              .map((p) => (
                <span key={p} style={{ color: PARTY_COLORS[p] ?? "#999" }}>
                  {" "}
                  {PARTY_NAMES[p] ?? p}: {el[hoverYear].v[p]}%
                </span>
              ))}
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

/* ── Multi-line party chart (pure SVG) ─────────────────── */

function PartyChart({
  years,
  elections,
  parties,
  hoverYear,
  onHoverYear,
}: {
  years: string[];
  elections: Record<string, { w: string; v: Record<string, number> }>;
  parties: string[];
  hoverYear: string | null;
  onHoverYear: (y: string | null) => void;
}) {
  const padLeft = 30;
  const padRight = 10;
  const padTop = 10;
  const padBot = 24;
  const chartW = 320;
  const chartH = 140;
  const totalW = chartW + padLeft + padRight;
  const totalH = chartH + padTop + padBot;

  const xScale = (i: number) =>
    padLeft + (years.length > 1 ? (i / (years.length - 1)) * chartW : chartW / 2);
  const yScale = (v: number) => padTop + chartH - (v / 100) * chartH;

  // Grid lines at 25, 50, 75%
  const gridLines = [25, 50, 75];

  const onMouseMove = useCallback(
    (e: React.MouseEvent<SVGSVGElement>) => {
      const svg = e.currentTarget;
      const rect = svg.getBoundingClientRect();
      const x = ((e.clientX - rect.left) / rect.width) * totalW;
      // Find nearest year
      let nearestIdx = 0;
      let minDist = Infinity;
      years.forEach((_, i) => {
        const dist = Math.abs(xScale(i) - x);
        if (dist < minDist) {
          minDist = dist;
          nearestIdx = i;
        }
      });
      onHoverYear(years[nearestIdx]);
    },
    [years, onHoverYear, totalW]
  );

  const onMouseLeave = useCallback(() => {
    onHoverYear(null);
  }, [onHoverYear]);

  // Hover index
  const hoverIdx = hoverYear ? years.indexOf(hoverYear) : -1;

  return (
    <svg
      viewBox={`0 0 ${totalW} ${totalH}`}
      onMouseMove={onMouseMove}
      onMouseLeave={onMouseLeave}
      style={{ cursor: "crosshair" }}
    >
      {/* Y-axis grid lines */}
      {gridLines.map((v) => (
        <g key={v}>
          <line
            x1={padLeft}
            y1={yScale(v)}
            x2={padLeft + chartW}
            y2={yScale(v)}
            stroke="#e8e8e8"
            strokeWidth={0.5}
          />
          <text
            x={padLeft - 4}
            y={yScale(v) + 3}
            textAnchor="end"
            fontSize={7}
            fill="#aaa"
          >
            {v}%
          </text>
        </g>
      ))}

      {/* Baseline */}
      <line
        x1={padLeft}
        y1={yScale(0)}
        x2={padLeft + chartW}
        y2={yScale(0)}
        stroke="#ccc"
        strokeWidth={0.5}
      />

      {/* Party lines */}
      {parties.map((party) => {
        const points = years
          .map((y, i) => {
            const v = elections[y]?.v?.[party];
            return v != null ? `${xScale(i)},${yScale(v)}` : null;
          })
          .filter(Boolean);

        if (points.length < 2) return null;

        // Build segments connecting consecutive data points
        const segments: string[] = [];
        let currentSegment: string[] = [];

        years.forEach((y, i) => {
          const v = elections[y]?.v?.[party];
          if (v != null) {
            currentSegment.push(`${xScale(i)},${yScale(v)}`);
          } else {
            if (currentSegment.length >= 2) {
              segments.push(currentSegment.join(" "));
            }
            currentSegment = [];
          }
        });
        if (currentSegment.length >= 2) {
          segments.push(currentSegment.join(" "));
        }

        return segments.map((seg, si) => (
          <polyline
            key={`${party}-${si}`}
            points={seg}
            fill="none"
            stroke={PARTY_COLORS[party] ?? "#999"}
            strokeWidth={1.5}
            strokeLinejoin="round"
            strokeLinecap="round"
            opacity={0.85}
          />
        ));
      })}

      {/* Hover vertical rule */}
      {hoverIdx >= 0 && (
        <line
          x1={xScale(hoverIdx)}
          y1={padTop}
          x2={xScale(hoverIdx)}
          y2={padTop + chartH}
          stroke="#333"
          strokeWidth={0.5}
          strokeDasharray="2,2"
        />
      )}

      {/* Hover dots */}
      {hoverIdx >= 0 &&
        parties.map((party) => {
          const v = elections[years[hoverIdx]]?.v?.[party];
          if (v == null) return null;
          return (
            <circle
              key={party}
              cx={xScale(hoverIdx)}
              cy={yScale(v)}
              r={3}
              fill={PARTY_COLORS[party] ?? "#999"}
              stroke="#fff"
              strokeWidth={1}
            />
          );
        })}

      {/* X-axis decade labels */}
      {years.map((y, i) => {
        const yr = parseInt(y, 10);
        // Show label every ~20 years or first/last
        if (i > 0 && i < years.length - 1 && yr % 20 !== 0) return null;
        return (
          <text
            key={y}
            x={xScale(i)}
            y={padTop + chartH + 14}
            textAnchor="middle"
            fontSize={7}
            fill="#888"
          >
            {y}
          </text>
        );
      })}
    </svg>
  );
}

/* ── Wikipedia fetching ───────────────────────────────── */

async function fetchWiki(region: PoliticsRegion, signal?: AbortSignal): Promise<WikiData | null> {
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
