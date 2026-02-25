import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Canada by the Numbers",
  description:
    "Interactive maps exploring Canadian census data across population, politics, and income",
};

const sections = [
  {
    href: "/population",
    title: "Population",
    desc: "When did each census division reach its peak? Explore four decades of demographic shifts across 293 regions.",
    accent: "#08519c",
    status: "",
  },
  {
    href: "/politics",
    title: "Politics",
    desc: "How has the political landscape shifted? Voting patterns and representation mapped by census division.",
    accent: "#a50f15",
    status: "Coming soon",
  },
  {
    href: "/income",
    title: "Income",
    desc: "Where is wealth concentrated — and where is it declining? Median household income mapped across 293 regions.",
    accent: "#e6550d",
    status: "",
  },
];

export default function LandingPage() {
  return (
    <div className="landing">
      <div className="landing-content">
        <header className="landing-header">
          <p className="landing-kicker">Data&thinsp;/&thinsp;Maps&thinsp;/&thinsp;Canada</p>
          <h1 className="landing-title">Canada by the Numbers</h1>
          <div className="landing-rule" />
          <p className="landing-subtitle">
            Interactive maps exploring Canadian census data
          </p>
        </header>

        <nav className="landing-nav">
          {sections.map((s) => (
            <Link
              key={s.href}
              href={s.href}
              className="nav-card"
              style={{ "--accent": s.accent } as React.CSSProperties}
            >
              <div className="nav-card-inner">
                <h2 className="nav-card-title">{s.title}</h2>
                <p className="nav-card-desc">{s.desc}</p>
                {s.status ? (
                  <span className="nav-card-status">{s.status}</span>
                ) : (
                  <span className="nav-card-arrow">&rarr;</span>
                )}
              </div>
            </Link>
          ))}
        </nav>

        <footer className="landing-footer">
          <p>
            By{" "}
            <a href="https://dundeezhang.com" target="_blank" rel="noopener noreferrer">
              Dundee Zhang
            </a>
            {" "}&middot; 2026
          </p>
          <p>
            Data from{" "}
            <a
              href="https://www150.statcan.gc.ca/t1/tbl1/en/tv.action?pid=1710013901"
              target="_blank"
              rel="noopener noreferrer"
            >
              Statistics Canada
            </a>
          </p>
        </footer>
      </div>
    </div>
  );
}
