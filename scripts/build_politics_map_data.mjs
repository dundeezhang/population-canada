/**
 * Merge politics election data with pre-computed SVG paths from the population map.
 * Reads public/data/map.json (for SVG paths) and data/politics_data.json,
 * then outputs public/data/politics_map.json.
 */

import { readFileSync, writeFileSync, mkdirSync, existsSync } from "fs";

if (!existsSync("public/data/map.json")) {
  console.error("ERROR: public/data/map.json not found. Run build_map_data.mjs first.");
  process.exit(1);
}
if (!existsSync("data/politics_data.json")) {
  console.error("ERROR: data/politics_data.json not found. Run prepare_politics_data.py first.");
  process.exit(1);
}

const mapData = JSON.parse(readFileSync("public/data/map.json", "utf-8"));
const politicsData = JSON.parse(readFileSync("data/politics_data.json", "utf-8"));

// Collect all election years across all CDs
const allYears = new Set();
for (const el of Object.values(politicsData)) {
  for (const y of Object.keys(el)) {
    allYears.add(parseInt(y, 10));
  }
}
const elections = [...allYears].sort((a, b) => a - b);

const parties = {
  Lib: "#d71920",
  Con: "#1a4782",
  NDP: "#f58220",
  BQ: "#33b2cc",
  Grn: "#3d9b35",
  Ref: "#00529f",
  SC: "#90bb57",
  Oth: "#999999",
};

const partyNames = {
  Lib: "Liberal",
  Con: "Conservative",
  NDP: "NDP",
  BQ: "Bloc Québécois",
  Grn: "Green",
  Ref: "Reform/Alliance",
  SC: "Social Credit",
  Oth: "Other",
};

const regions = mapData.regions.map((r) => {
  const el = politicsData[r.id] || {};
  return {
    id: r.id,
    d: r.d,          // SVG path (same geometry)
    n: r.n,           // name
    t: r.t,           // CD type
    pr: r.pr,         // province
    el,               // election data: { "1867": { "w": "Con", "v": { "Lib": 42, "Con": 58 } }, ... }
  };
});

const output = {
  viewBox: mapData.viewBox,
  w: mapData.w,
  h: mapData.h,
  provincePath: mapData.provincePath,
  elections,
  parties,
  partyNames,
  regions,
};

mkdirSync("public/data", { recursive: true });
const serialized = JSON.stringify(output);
writeFileSync("public/data/politics_map.json", serialized);

const sizeMB = (Buffer.byteLength(serialized) / (1024 * 1024)).toFixed(1);
console.log(`Generated public/data/politics_map.json (${sizeMB} MB, ${regions.length} regions)`);
console.log(`  ${elections.length} elections: ${elections[0]}–${elections[elections.length - 1]}`);

// Coverage stats
const withData = regions.filter((r) => Object.keys(r.el).length > 0).length;
const noData = regions.length - withData;
console.log(`  ${withData} CDs with election data, ${noData} without`);

// Winner distribution for latest election
const latest = String(elections[elections.length - 1]);
const winners = {};
for (const r of regions) {
  if (r.el[latest]) {
    const w = r.el[latest].w;
    winners[w] = (winners[w] || 0) + 1;
  }
}
console.log(`\n  ${latest} winners by CD:`);
for (const [party, count] of Object.entries(winners).sort((a, b) => b[1] - a[1])) {
  console.log(`    ${party}: ${count} CDs`);
}
