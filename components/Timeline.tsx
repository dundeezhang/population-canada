"use client";

import { useCallback, useRef, memo } from "react";

interface Props {
  elections: number[];
  selectedYear: number;
  onYearChange: (year: number) => void;
}

export default memo(function Timeline({
  elections,
  selectedYear,
  onYearChange,
}: Props) {
  const trackRef = useRef<HTMLDivElement>(null);

  const snapToNearest = useCallback(
    (clientX: number) => {
      const track = trackRef.current;
      if (!track || elections.length === 0) return;
      const rect = track.getBoundingClientRect();
      const pct = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
      const idx = Math.round(pct * (elections.length - 1));
      onYearChange(elections[idx]);
    },
    [elections, onYearChange]
  );

  const onPointerDown = useCallback(
    (e: React.PointerEvent) => {
      e.stopPropagation();
      e.preventDefault();
      (e.target as HTMLElement).setPointerCapture(e.pointerId);
      snapToNearest(e.clientX);
    },
    [snapToNearest]
  );

  const onPointerMove = useCallback(
    (e: React.PointerEvent) => {
      e.stopPropagation();
      if (e.buttons === 0) return;
      snapToNearest(e.clientX);
    },
    [snapToNearest]
  );

  const onPointerUp = useCallback((e: React.PointerEvent) => {
    e.stopPropagation();
  }, []);

  const onKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      const idx = elections.indexOf(selectedYear);
      if (idx < 0) return;
      if (e.key === "ArrowLeft" || e.key === "ArrowDown") {
        e.preventDefault();
        e.stopPropagation();
        if (idx > 0) onYearChange(elections[idx - 1]);
      } else if (e.key === "ArrowRight" || e.key === "ArrowUp") {
        e.preventDefault();
        e.stopPropagation();
        if (idx < elections.length - 1) onYearChange(elections[idx + 1]);
      }
    },
    [elections, selectedYear, onYearChange]
  );

  if (elections.length === 0) return null;

  const rawIdx = elections.indexOf(selectedYear);
  const currentIdx = rawIdx >= 0 ? rawIdx : 0;
  const pct =
    elections.length > 1
      ? (currentIdx / (elections.length - 1)) * 100
      : 50;

  // Decade labels
  const decades: number[] = [];
  for (let d = Math.ceil(elections[0] / 10) * 10; d <= elections[elections.length - 1]; d += 10) {
    decades.push(d);
  }

  return (
    <div
      className="timeline"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onKeyDown={onKeyDown}
      tabIndex={0}
      role="slider"
      aria-label="Election year"
      aria-valuemin={elections[0]}
      aria-valuemax={elections[elections.length - 1]}
      aria-valuenow={selectedYear}
    >
      <div className="timeline-track" ref={trackRef}>
        {/* Tick marks for each election */}
        {elections.map((y) => {
          const pos =
            elections.length > 1
              ? (elections.indexOf(y) / (elections.length - 1)) * 100
              : 50;
          return (
            <div
              key={y}
              className="timeline-tick"
              style={{ left: `${pos}%` }}
            />
          );
        })}

        {/* Handle */}
        <div className="timeline-handle" style={{ left: `${pct}%` }}>
          {selectedYear}
        </div>
      </div>

      {/* Decade labels */}
      <div className="timeline-labels">
        {decades.map((d) => {
          // Find nearest election to this decade
          let nearestIdx = 0;
          let minDist = Infinity;
          elections.forEach((y, i) => {
            const dist = Math.abs(y - d);
            if (dist < minDist) {
              minDist = dist;
              nearestIdx = i;
            }
          });
          const pos =
            elections.length > 1
              ? (nearestIdx / (elections.length - 1)) * 100
              : 50;
          return (
            <span
              key={d}
              className="timeline-label"
              style={{ left: `${pos}%` }}
            >
              {d}
            </span>
          );
        })}
      </div>
    </div>
  );
});
