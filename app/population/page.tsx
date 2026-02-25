import type { Metadata } from "next";
import CanadaMap from "@/components/CanadaMap";

export const metadata: Metadata = {
  title: "Population — When Did Canada Peak?",
  description:
    "Interactive map showing when each Canadian census division reached its peak population",
};

export default function PopulationPage() {
  return (
    <>
      <header>
        <h1>When Did Canada Peak?</h1>
        <p className="subtitle">
          Every census division, coloured by the decade it reached its maximum
          population
        </p>
        <p className="byline">
          Data:{" "}
          <a
            href="https://www150.statcan.gc.ca/t1/tbl1/en/tv.action?pid=1710013901"
            target="_blank"
            rel="noopener noreferrer"
          >
            Statistics Canada
          </a>
          , population estimates by census division, 1986&ndash;2022
        </p>
        <p className="byline">
          By{" "}
          <a href="https://dundeezhang.com" target="_blank" rel="noopener noreferrer">
            Dundee Zhang
          </a>{" "}
          2026, inspired by{" "}
          <a href="https://audrlo.com/map" target="_blank" rel="noopener noreferrer">
            Audrey Lo
          </a>
        </p>
      </header>
      <main>
        <CanadaMap />
      </main>
    </>
  );
}
