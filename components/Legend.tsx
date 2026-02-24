import { memo } from "react";
import { DECADE_COLORS, NO_DATA_COLOR } from "@/lib/types";

interface Props {
  decades: number[];
}

export default memo(function Legend({ decades }: Props) {
  return (
    <div className="legend">
      <h4>Peak Decade</h4>
      {decades.map((d) => (
        <div key={d} className="legend-item">
          <div
            className="legend-swatch"
            style={{ background: DECADE_COLORS[d] ?? NO_DATA_COLOR }}
          />
          <span className="legend-label">{d}s</span>
        </div>
      ))}
      <div className="legend-item" style={{ marginTop: "0.25rem" }}>
        <div className="legend-swatch" style={{ background: NO_DATA_COLOR }} />
        <span className="legend-label">No data</span>
      </div>
    </div>
  );
});
