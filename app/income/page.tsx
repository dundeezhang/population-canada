import type { Metadata } from "next";
import IncomeMap from "@/components/IncomeMap";

export const metadata: Metadata = {
  title: "Income — Canada by the Numbers",
  description:
    "Interactive map showing median household income by Canadian census division",
};

export default function IncomePage() {
  return (
    <>
      <header>
        <h1>Canadian Household Income</h1>
        <p className="subtitle">
          Median total household income by census division, 2020 constant
          dollars
        </p>
        <p className="byline">
          Data:{" "}
          <a
            href="https://www150.statcan.gc.ca/t1/tbl1/en/tv.action?pid=9810005701"
            target="_blank"
            rel="noopener"
          >
            Statistics Canada
          </a>
          , Table 98-10-0057-01 (2021 Census)
        </p>
        <p className="byline">
          By{" "}
          <a href="https://dundeezhang.com" target="_blank" rel="noopener">
            Dundee Zhang
          </a>{" "}
          2026
        </p>
      </header>
      <main>
        <IncomeMap />
      </main>
    </>
  );
}
