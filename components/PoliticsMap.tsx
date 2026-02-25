"use client";

import {
  useState,
  useRef,
  useCallback,
  useEffect,
  useMemo,
  type MouseEvent,
} from "react";
import { select } from "d3-selection";
import { zoom as d3zoom, type D3ZoomEvent } from "d3-zoom";
import {
  type PoliticsRegion,
  type ElectionResult,
  getPartyColor,
  PARTY_NAMES,
  NO_DATA_COLOR,
} from "@/lib/types";
import PoliticsSidebar from "./PoliticsSidebar";
import PoliticsLegend from "./PoliticsLegend";
import Timeline from "./Timeline";

interface MapData {
  viewBox: string;
  w: number;
  h: number;
  provincePath: string;
  elections: number[];
  parties: Record<string, string>;
  partyNames: Record<string, string>;
  regions: RawPoliticsRegion[];
}

interface RawPoliticsRegion {
  id: string;
  d: string;
  n: string;
  t: string;
  pr: string;
  el: Record<string, ElectionResult>;
}

function toPoliticsRegion(r: RawPoliticsRegion): PoliticsRegion {
  return {
    id: r.id,
    d: r.d,
    name: r.n,
    type: r.t,
    province: r.pr,
    elections: r.el,
  };
}

export default function PoliticsMap() {
  const svgRef = useRef<SVGSVGElement>(null);
  const gRef = useRef<SVGGElement>(null);
  const isZooming = useRef(false);

  const [mapData, setMapData] = useState<MapData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<PoliticsRegion | null>(null);
  const [selectedYear, setSelectedYear] = useState<number>(2021);
  const [showZoomHint, setShowZoomHint] = useState(true);
  const [tooltip, setTooltip] = useState<{
    x: number;
    y: number;
    region: PoliticsRegion;
  } | null>(null);

  // Load pre-computed politics map data
  useEffect(() => {
    fetch("/data/politics_map.json")
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then((data: MapData) => {
        setMapData(data);
        setError(null);
        // Default to latest election
        if (data.elections.length > 0) {
          setSelectedYear(data.elections[data.elections.length - 1]);
        }
      })
      .catch((err) => {
        setError(err.message || "Failed to load map data");
      });
  }, []);

  // D3 zoom
  useEffect(() => {
    if (!svgRef.current || !gRef.current || !mapData) return;
    const svg = select(svgRef.current);
    const g = select(gRef.current);

    const zoomBehavior = d3zoom<SVGSVGElement, unknown>()
      .scaleExtent([1, 14])
      .on("start", () => {
        isZooming.current = true;
        setShowZoomHint(false);
      })
      .on("zoom", (event: D3ZoomEvent<SVGSVGElement, unknown>) => {
        g.attr("transform", event.transform.toString());
      })
      .on("end", () => {
        isZooming.current = false;
      });

    svg.call(zoomBehavior);
    return () => {
      svg.on(".zoom", null);
    };
  }, [mapData]);

  // Region lookup map
  const regionMap = useMemo(() => {
    if (!mapData) return new Map<string, PoliticsRegion>();
    const m = new Map<string, PoliticsRegion>();
    for (const r of mapData.regions) {
      m.set(r.id, toPoliticsRegion(r));
    }
    return m;
  }, [mapData]);

  // Memoize 293 region <path> elements — colored by winning party for selected year
  const regionPaths = useMemo(() => {
    if (!mapData) return null;
    const yearStr = String(selectedYear);
    return mapData.regions.map((r) => {
      const result = r.el[yearStr];
      const fill = result ? getPartyColor(result.w) : NO_DATA_COLOR;
      return (
        <path key={r.id} data-id={r.id} d={r.d} fill={fill} className="cd-region" />
      );
    });
  }, [mapData, selectedYear]);

  // Active parties for the selected year (for legend)
  const activeParties = useMemo(() => {
    if (!mapData) return new Set<string>();
    const yearStr = String(selectedYear);
    const parties = new Set<string>();
    for (const r of mapData.regions) {
      const result = r.el[yearStr];
      if (result) {
        parties.add(result.w);
      }
    }
    return parties;
  }, [mapData, selectedYear]);

  // Event delegation handlers
  const onGMouseOver = useCallback(
    (e: MouseEvent<SVGGElement>) => {
      if (isZooming.current) return;
      const id = (e.target as SVGElement).getAttribute("data-id");
      if (!id) return;
      const region = regionMap.get(id);
      if (region) setTooltip({ x: e.clientX, y: e.clientY, region });
    },
    [regionMap]
  );

  const onGMouseMove = useCallback((e: MouseEvent<SVGGElement>) => {
    if (isZooming.current) return;
    setTooltip((prev) =>
      prev ? { ...prev, x: e.clientX, y: e.clientY } : null
    );
  }, []);

  const onGMouseOut = useCallback((e: MouseEvent<SVGGElement>) => {
    if (isZooming.current) return;
    const related = e.relatedTarget as SVGElement | null;
    if (related?.getAttribute?.("data-id")) return;
    setTooltip(null);
  }, []);

  const onGClick = useCallback(
    (e: MouseEvent<SVGGElement>) => {
      const id = (e.target as SVGElement).getAttribute("data-id");
      if (!id) return;
      e.stopPropagation();
      const region = regionMap.get(id);
      if (region) setSelected(region);
    },
    [regionMap]
  );

  const closeSidebar = useCallback(() => setSelected(null), []);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSelected(null);
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);

  const onYearChange = useCallback((year: number) => {
    setSelectedYear(year);
  }, []);

  if (error) {
    return (
      <div
        className="map-container"
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: "1rem",
        }}
      >
        <p style={{ color: "#c00" }}>Failed to load map data: {error}</p>
        <button
          onClick={() => {
            setError(null);
            fetch("/data/politics_map.json")
              .then((r) => {
                if (!r.ok) throw new Error(`HTTP ${r.status}`);
                return r.json();
              })
              .then((data: MapData) => {
                setMapData(data);
                if (data.elections.length > 0) {
                  setSelectedYear(data.elections[data.elections.length - 1]);
                }
              })
              .catch((err) => setError(err.message || "Failed to load map data"));
          }}
          style={{ padding: "0.5rem 1rem", cursor: "pointer" }}
        >
          Retry
        </button>
      </div>
    );
  }

  if (!mapData) {
    return (
      <div
        className="map-container"
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <p style={{ color: "#888", fontStyle: "italic" }}>
          Loading map&hellip;
        </p>
      </div>
    );
  }

  // Tooltip data for selected year
  const tooltipResult = tooltip
    ? tooltip.region.elections[String(selectedYear)]
    : null;

  return (
    <>
      <div className="map-container" onClick={closeSidebar}>
        <svg
          ref={svgRef}
          viewBox={mapData.viewBox}
          preserveAspectRatio="xMidYMid meet"
        >
          <rect width={mapData.w} height={mapData.h} fill="#fff" />
          <g
            ref={gRef}
            onMouseOver={onGMouseOver}
            onMouseMove={onGMouseMove}
            onMouseOut={onGMouseOut}
            onClick={onGClick}
          >
            {regionPaths}
            {selected && (
              <path
                d={selected.d}
                fill="none"
                className="cd-region selected"
                style={{ pointerEvents: "none" }}
              />
            )}
          </g>
        </svg>

        {tooltip && (
          <div
            className="tooltip"
            style={{ left: tooltip.x + 14, top: tooltip.y - 8 }}
          >
            <div className="tt-name">{tooltip.region.name}</div>
            <div className="tt-sub">{tooltip.region.province}</div>
            {tooltipResult && (
              <div className="tt-detail">
                Winner:{" "}
                <strong style={{ color: getPartyColor(tooltipResult.w) }}>
                  {PARTY_NAMES[tooltipResult.w] ?? tooltipResult.w}
                </strong>
                {" "}({tooltipResult.v[tooltipResult.w]}%)
              </div>
            )}
            {!tooltipResult && (
              <div className="tt-detail" style={{ color: "#aaa" }}>
                No data for {selectedYear}
              </div>
            )}
          </div>
        )}

        <Timeline
          elections={mapData.elections}
          selectedYear={selectedYear}
          onYearChange={onYearChange}
        />

        <PoliticsLegend activeParties={activeParties} />
        {showZoomHint && (
          <div className="zoom-hint">Scroll to zoom &middot; Drag to pan</div>
        )}
      </div>

      {selected && (
        <PoliticsSidebar
          region={selected}
          selectedYear={selectedYear}
          onClose={closeSidebar}
        />
      )}
    </>
  );
}
