import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Politics — Canada by the Numbers",
  description:
    "Interactive map of Canadian political data by census division",
};

export default function PoliticsPage() {
  return (
    <>
      <header>
        <h1>Canadian Politics</h1>
        <p className="subtitle">
          Political landscape across Canadian census divisions
        </p>
      </header>
      <main>
        <div className="placeholder">
          <p>Coming soon</p>
        </div>
      </main>
    </>
  );
}
