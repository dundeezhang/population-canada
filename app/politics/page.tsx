import type { Metadata } from "next";
import PoliticsMap from "@/components/PoliticsMap";

export const metadata: Metadata = {
  title: "Politics — Canada by the Numbers",
  description:
    "Interactive map of Canadian federal election results by census division, 1867–2021",
};

export default function PoliticsPage() {
  return (
    <>
      <header>
        <h1>Canadian Federal Elections</h1>
        <p className="subtitle">
          Winning party by census division, 1867&ndash;2021
        </p>
        <p className="byline">
          Data:{" "}
          <a
            href="https://github.com/Lucas-Czarnecki/Canadian-Federal-Elections"
            target="_blank"
            rel="noopener"
          >
            Lucas Czarnecki
          </a>
          , cleaned federal election results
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
        <PoliticsMap />
      </main>
    </>
  );
}
