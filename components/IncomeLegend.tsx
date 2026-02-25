import { memo } from "react";
import { INCOME_BRACKETS, NO_DATA_COLOR } from "@/lib/types";

export default memo(function IncomeLegend() {
  return (
    <div className="legend">
      <h4>Median Household Income</h4>
      {INCOME_BRACKETS.map((b) => (
        <div key={b.label} className="legend-item">
          <div className="legend-swatch" style={{ background: b.color }} />
          <span className="legend-label">{b.label}</span>
        </div>
      ))}
      <div className="legend-item" style={{ marginTop: "0.25rem" }}>
        <div className="legend-swatch" style={{ background: NO_DATA_COLOR }} />
        <span className="legend-label">No data</span>
      </div>
    </div>
  );
});
