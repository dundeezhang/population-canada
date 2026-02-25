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
import { type IncomeRegion, getIncomeColor, fmtIncome } from "@/lib/types";
import IncomeSidebar from "./IncomeSidebar";
import IncomeLegend from "./IncomeLegend";

interface MapData {
  viewBox: string;
  w: number;
  h: number;
  provincePath: string;
  regions: RawIncomeRegion[];
}

interface RawIncomeRegion {
  id: string;
  d: string;
  n: string;
  t: string;
  pr: string;
  mi: number | null;
  hi: number | null;
  hy: string | null;
  inc: Record<string, number>;
  aft: Record<string, number>;
}

function toIncomeRegion(r: RawIncomeRegion): IncomeRegion {
  return {
    id: r.id,
    d: r.d,
    name: r.n,
    type: r.t,
    province: r.pr,
    medianIncome: r.mi,
    highestIncome: r.hi,
    highestYear: r.hy,
    income: r.inc,
    afterTax: r.aft,
  };
}

export default function IncomeMap() {
  const svgRef = useRef<SVGSVGElement>(null);
  const gRef = useRef<SVGGElement>(null);
  const isZooming = useRef(false);

  const [mapData, setMapData] = useState<MapData | null>(null);
  const [selected, setSelected] = useState<IncomeRegion | null>(null);
  const [showZoomHint, setShowZoomHint] = useState(true);
  const [tooltip, setTooltip] = useState<{
    x: number;
    y: number;
    region: IncomeRegion;
  } | null>(null);

  // Load pre-computed income map data
  useEffect(() => {
    fetch("/data/income_map.json")
      .then((r) => {
        if (!r.ok) throw new Error(`Failed to load map data: ${r.status} ${r.statusText}`);
        return r.json();
      })
      .then(setMapData)
      .catch(console.error);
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
    if (!mapData) return new Map<string, IncomeRegion>();
    const m = new Map<string, IncomeRegion>();
    for (const r of mapData.regions) {
      m.set(r.id, toIncomeRegion(r));
    }
    return m;
  }, [mapData]);

  // Memoize 293 region <path> elements — colored by income bracket
  const regionPaths = useMemo(() => {
    if (!mapData) return null;
    return mapData.regions.map((r) => (
      <path
        key={r.id}
        data-id={r.id}
        d={r.d}
        fill={getIncomeColor(r.mi)}
        className="cd-region"
      />
    ));
  }, [mapData]);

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
            {tooltip.region.medianIncome != null && (
              <div className="tt-detail">
                Median income:{" "}
                <strong>{fmtIncome(tooltip.region.medianIncome)}</strong>
              </div>
            )}
          </div>
        )}

        <IncomeLegend />
        {showZoomHint && (
          <div className="zoom-hint">Scroll to zoom &middot; Drag to pan</div>
        )}
      </div>

      {selected && (
        <IncomeSidebar region={selected} onClose={closeSidebar} />
      )}
    </>
  );
}
