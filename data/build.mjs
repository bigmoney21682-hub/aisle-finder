/*
 * Merges the raw chain dumps into the compact bundle that gets inlined into
 * app/index.html, then rewrites the STORE_DB block in place.
 *
 * Row format is positional to keep the payload small:
 *   [chain, storeKey, name, city, zip, lat, lon]   chain: 0 = Publix, 1 = Home Depot
 *
 * Regenerating the raw dumps requires a browser — see data/README.md.
 *   node data/build.mjs
 */
import { readFileSync, writeFileSync } from "node:fs";

const root = new URL("..", import.meta.url).pathname;

const publix = JSON.parse(readFileSync(root + "data/publix-fl.json", "utf8"));
const hd = JSON.parse(readFileSync(root + "data/homedepot-fl.json", "utf8"));

const zip5 = (z) => String(z || "").slice(0, 5);   // Publix returns ZIP+4

const rows = [];
for (const s of publix) {
  if (!s || !s.lat || !s.lon) continue;
  rows.push([0, s.k, s.n, s.c, zip5(s.z), s.lat, s.lon]);
}
for (const s of hd) {
  if (!s || !s.lat || !s.lon) continue;
  rows.push([1, s.k, s.n, s.c, zip5(s.z), s.lat, s.lon]);
}

rows.sort((a, b) => a[0] - b[0] || (a[2] < b[2] ? -1 : 1));

// ZIP centroids back the "type a ZIP" fallback for when geolocation is blocked
const zips = JSON.parse(readFileSync(root + "data/fl-zips.json", "utf8"));

const payload =
  "var STORE_DB = " + JSON.stringify(rows) + ";\n" +
  "var ZIP_DB = " + JSON.stringify(zips) + ";";

const appPath = root + "app/index.html";
let html = readFileSync(appPath, "utf8");

const start = "/* STORE_DB:start */";
const end = "/* STORE_DB:end */";
const i = html.indexOf(start);
const j = html.indexOf(end);
if (i === -1 || j === -1) {
  console.error("Could not find the STORE_DB markers in app/index.html.");
  process.exit(1);
}

html = html.slice(0, i + start.length) + "\n" + payload + "\n  " + html.slice(j);
writeFileSync(appPath, html);

const pub = rows.filter((r) => r[0] === 0).length;
console.log(
  `Inlined ${rows.length} stores (${pub} Publix, ${rows.length - pub} Home Depot) ` +
  `and ${zips.length} ZIP centroids, ${(payload.length / 1024).toFixed(1)} KB.`
);
