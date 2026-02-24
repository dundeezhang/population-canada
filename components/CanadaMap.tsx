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
import { type Region, getColor, fmtNum } from "@/lib/types";
import Sidebar from "./Sidebar";
import Legend from "./Legend";

interface MapData {
  viewBox: string;
  w: number;
  h: number;
  provincePath: string;
  regions: RawRegion[];
}

interface RawRegion {
  id: string;
  d: string;
  n: string;
  t: string;
  pr: string;
  pd: number | null;
  pp: number | null;
  lp: number | null;
  pop: Record<string, number>;
}

function toRegion(r: RawRegion): Region {
  return {
    id: r.id,
    d: r.d,
    name: r.n,
    type: r.t,
    province: r.pr,
    peakDecade: r.pd,
    peakPop: r.pp,
    latestPop: r.lp,
    population: r.pop,
  };
}

export default function CanadaMap() {
  const svgRef = useRef<SVGSVGElement>(null);
  const gRef = useRef<SVGGElement>(null);
  const isZooming = useRef(false);

  const [mapData, setMapData] = useState<MapData | null>(null);
  const [selected, setSelected] = useState<Region | null>(null);
  const [showZoomHint, setShowZoomHint] = useState(true);
  const [tooltip, setTooltip] = useState<{
    x: number;
    y: number;
    region: Region;
  } | null>(null);

  // Load pre-computed map data
  useEffect(() => {
    fetch("/data/map.json")
      .then((r) => r.json())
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
      .on("start", () => { isZooming.current = true; setShowZoomHint(false); })
      .on("zoom", (event: D3ZoomEvent<SVGSVGElement, unknown>) => {
        g.attr("transform", event.transform.toString());
      })
      .on("end", () => { isZooming.current = false; });

    svg.call(zoomBehavior);
    return () => {
      svg.on(".zoom", null);
    };
  }, [mapData]);

  // Pre-compute region lookup map: id -> Region
  const regionMap = useMemo(() => {
    if (!mapData) return new Map<string, Region>();
    const m = new Map<string, Region>();
    for (const r of mapData.regions) {
      m.set(r.id, toRegion(r));
    }
    return m;
  }, [mapData]);

  // Memoize decades for Legend (referentially stable)
  const decades = useMemo(() => {
    if (!mapData) return [];
    return [
      ...new Set(
        mapData.regions.map((r) => r.pd).filter((d): d is number => d != null)
      ),
    ].sort((a, b) => b - a);
  }, [mapData]);

  // Memoize the 293 region <path> elements (no event handlers or dynamic className)
  const regionPaths = useMemo(() => {
    if (!mapData) return null;
    return mapData.regions.map((r) => (
      <path
        key={r.id}
        data-id={r.id}
        d={r.d}
        fill={getColor(r.pd)}
        className="cd-region"
      />
    ));
  }, [mapData]);

  // Event delegation handlers on parent <g>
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
    // Only clear tooltip when leaving all region paths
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
      <div className="map-container" style={{ display: "flex", alignItems: "center", justifyContent: "center" }}>
        <p style={{ color: "#888", fontStyle: "italic" }}>Loading map&hellip;</p>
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
            {tooltip.region.peakDecade != null && (
              <div className="tt-detail">
                Peak decade: <strong>{tooltip.region.peakDecade}s</strong>
              </div>
            )}
            {tooltip.region.peakPop != null && (
              <div className="tt-sub">
                Peak pop: {fmtNum(tooltip.region.peakPop)}
              </div>
            )}
          </div>
        )}

        <Legend decades={decades} />
        {showZoomHint && (
          <div className="zoom-hint">Scroll to zoom &middot; Drag to pan</div>
        )}
      </div>

      {selected && <Sidebar region={selected} onClose={closeSidebar} />}
    </>
  );
}
