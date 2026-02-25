/**
 * Merge income data with pre-computed SVG paths from the population map.
 * Reads public/data/map.json (for SVG paths) and data/income_data.json,
 * then outputs public/data/income_map.json.
 */

import { readFileSync, writeFileSync, mkdirSync } from "fs";

const mapData = JSON.parse(readFileSync("public/data/map.json", "utf-8"));
const incomeData = JSON.parse(readFileSync("data/income_data.json", "utf-8"));

const regions = mapData.regions.map((r) => {
  const inc = incomeData[r.id] || {};
  return {
    id: r.id,
    d: r.d,          // SVG path (same geometry)
    n: r.n,           // name
    t: r.t,           // CD type
    pr: r.pr,         // province
    mi: inc.latest ?? null,       // median income (latest)
    hi: inc.highest ?? null,      // highest income across years
    hy: inc.highestYear ?? null,  // year of highest income
    inc: inc.byYear ?? {},        // income by year
    aft: inc.afterTax ?? {},      // after-tax income by year
  };
});

const output = {
  viewBox: mapData.viewBox,
  w: mapData.w,
  h: mapData.h,
  provincePath: mapData.provincePath,
  regions,
};

mkdirSync("public/data", { recursive: true });
const serialized = JSON.stringify(output);
writeFileSync("public/data/income_map.json", serialized);

const sizeMB = (Buffer.byteLength(serialized) / (1024 * 1024)).toFixed(1);
console.log(`Generated public/data/income_map.json (${sizeMB} MB, ${regions.length} regions)`);

// Income bracket distribution
const brackets = [
  [0, 60000, "< $60K"],
  [60000, 72000, "$60K-$72K"],
  [72000, 84000, "$72K-$84K"],
  [84000, 100000, "$84K-$100K"],
  [100000, 132000, "$100K-$132K"],
  [132000, Infinity, "> $132K"],
];
const noData = regions.filter((r) => r.mi == null).length;

for (const [lo, hi, label] of brackets) {
  const count = regions.filter((r) => r.mi != null && r.mi >= lo && r.mi < hi).length;
  console.log(`  ${label}: ${count} CDs`);
}
if (noData > 0) console.log(`  No data: ${noData} CDs`);
