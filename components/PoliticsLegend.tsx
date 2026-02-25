import { memo } from "react";
import { PARTY_COLORS, PARTY_NAMES, NO_DATA_COLOR } from "@/lib/types";

const MAJOR_PARTIES = ["Lib", "Con", "NDP", "BQ", "Grn", "Ref", "SC"];

interface Props {
  activeParties?: Set<string>;
}

export default memo(function PoliticsLegend({ activeParties }: Props) {
  const parties = activeParties
    ? MAJOR_PARTIES.filter((p) => activeParties.has(p))
    : MAJOR_PARTIES;

  return (
    <div className="legend">
      <h4>Winning Party</h4>
      {parties.map((key) => (
        <div key={key} className="legend-item">
          <div
            className="legend-swatch"
            style={{ background: PARTY_COLORS[key] }}
          />
          <span className="legend-label">{PARTY_NAMES[key]}</span>
        </div>
      ))}
      <div className="legend-item" style={{ marginTop: "0.25rem" }}>
        <div className="legend-swatch" style={{ background: NO_DATA_COLOR }} />
        <span className="legend-label">No data</span>
      </div>
    </div>
  );
});
