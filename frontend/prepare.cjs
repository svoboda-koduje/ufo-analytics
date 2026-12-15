// MapLibre's module worker must be served as JavaScript even on static hosts.
const files = require("node:fs");
files.mkdirSync("public", {recursive:true});
files.copyFileSync("node_modules/maplibre-gl/dist/maplibre-gl-worker.mjs","public/maplibre-worker.js");
if (
  process.env.NEXT_PUBLIC_SUPABASE_URL &&
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY &&
  process.env.npm_lifecycle_event === "prebuild"
) {
  console.log("Using public Supabase archive");
  process.exit(0);
}
const fs = require("fs"),
  assert = require("assert"),
  data = require("./app/source_catalog.json");
const out = "public/archive/";
fs.mkdirSync(out, { recursive: true });
const put = (key, x) =>
  fs.writeFileSync(out + key + ".json", JSON.stringify(x));
let pages = 0,
  seen = new Set();
const rows = data.map((r, i) => {
  const t = r.translation,
    id = r.source_id;
  assert(!seen.has(id));
  seen.add(id);
  put("d" + i, r);
  for (const a of r.analyses || []) {
    const doc = JSON.parse(fs.readFileSync("../legacy" + a.url));
    assert(doc.sha256 === a.sha256 && doc.units.length === a.units);
    if (r.document_type === "PDF") pages += a.units;
    for (let j = 0; j < a.units; j += 10)
      put(a.sha256 + "-" + j / 10, doc.units.slice(j, j + 10));
  }
  const media = JSON.parse(
    fs.existsSync("media/" + i + ".json")
      ? fs.readFileSync("media/" + i + ".json")
      : "{}",
  );
  return {
    i,
    id,
    code: r.asset_file_name.split(",")[0],
    title: t.title_cs,
    en: r.asset_file_name,
    agency: r.agency,
    release: r.release,
    type: r.document_type,
    place: t.location_cs,
    country: t.country_cs,
    kind: t.category,
    date: r.incident_date,
    years: r.catalog_years,
    dateKind: t.date_kind,
    analysis: r.analyses?.length || 0,
    count: r.analyses?.[0]?.units || 0,
    aaro: /AARO Comment/i.test(r.description_en),
    times: [...new Set(r.events.map((e) => e.time_local).filter(Boolean))],
    eventYears: [
      ...new Set(
        r.events
          .map((e) => e.year || Number(e.date_iso?.slice(0, 4)))
          .filter(Boolean),
      ),
    ],
    ...(media.source_id === id ? media : {}),
  };
});
put(
  "search",
  data.map((r) => [r.description_en, r.translation.description_cs].join(" ")),
);
put("index", rows);
console.log(rows.length, pages);
assert(rows.length >= 475 && pages >= 12403);
