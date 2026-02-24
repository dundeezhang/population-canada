/**
 * Pre-compute SVG paths from TopoJSON at build time.
 * Outputs public/data/map.json — the client loads this directly,
 * no D3 geo or topojson needed in the browser.
 */

import { readFileSync, writeFileSync, mkdirSync } from "fs";
import * as topojson from "topojson-client";
import { geoConicConformal, geoPath } from "d3-geo";

const WIDTH = 975;
const HEIGHT = 610;

const topo = JSON.parse(readFileSync("data/canada_cd.topo.json", "utf-8"));
const objName = Object.keys(topo.objects)[0];
const obj = topo.objects[objName];

const projection = geoConicConformal()
  .rotate([96, 0])
  .center([0, 62])
  .parallels([49, 77])
  .scale(WIDTH * 0.85)
  .translate([WIDTH / 2, HEIGHT / 2]);

const pathGen = geoPath().projection(projection);

const features = topojson.feature(topo, obj);

// Pre-compute all region SVG paths + properties
const regions = features.features.map((f) => {
  const p = f.properties;
  return {
    id: p.CDUID,
    d: pathGen(f) || "",
    n: p.CDNAME,        // name
    t: p.CDTYPE,        // CD type
    pr: p.PRNAME || "", // province
    pd: p.peak_decade,  // peak decade
    pp: p.peak_pop,     // peak population
    lp: p.latest_pop,   // latest population
    pop: p.population || {},
  };
});

// Province border mesh
const provincePath =
  pathGen(
    topojson.mesh(topo, obj, (a, b) => a.properties.PRUID !== b.properties.PRUID)
  ) || "";

const output = {
  viewBox: `0 0 ${WIDTH} ${HEIGHT}`,
  w: WIDTH,
  h: HEIGHT,
  provincePath,
  regions,
};

mkdirSync("public/data", { recursive: true });
writeFileSync("public/data/map.json", JSON.stringify(output));

const sizeMB = (Buffer.byteLength(JSON.stringify(output)) / (1024 * 1024)).toFixed(1);
console.log(`Generated public/data/map.json (${sizeMB} MB, ${regions.length} regions)`);

// Show decade distribution
const dec = {};
for (const r of regions) {
  if (r.pd != null) dec[r.pd] = (dec[r.pd] || 0) + 1;
}
for (const d of Object.keys(dec).sort()) {
  console.log(`  ${d}s: ${dec[d]} CDs`);
}
