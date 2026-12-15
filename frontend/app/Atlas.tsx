import { loadMap, darkStyle } from "./mapStyle";
import React, { useEffect, useRef, useState } from "react";
import { countryCentres } from "./geo";
import { palette, kinds } from "./data";
import {
  BarChart,
  Bar,
  Brush,
  ResponsiveContainer,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";
export default function Atlas({
  list,
  view,
  s,
  set,
  theme,
  open,
  en,
  counts = [],
}: any) {
  const ref = useRef<HTMLDivElement>(null),
    [country, C] = useState(""),
    [err, E] = useState(false);
  const points = list.filter((r) => countryCentres[r.country]);
  useEffect(() => {
    if (view !== "map") return;
    let m,
      ok = true;
    E(false);
    loadMap()
      .then(({ Map, NavigationControl }) => {
        if (!ok) return;
        m = new Map({
          container: ref.current,
          style:
            "https://tiles.openfreemap.org/styles/" +
            (theme === "dark" ? "dark" : "positron"),
          transformStyle: theme === "dark" ? darkStyle : undefined,
          center: [-25, 30],
          zoom: 1,
          renderWorldCopies: false,
        });
        m.addControl(new NavigationControl());
        m.on("error", () => {
          if (ok && !m.isStyleLoaded()) E(true);
        });
        m.once("idle", () => {
          if (ok) E(false);
        });
        m.on("load", () => {
          m.addSource("cases", {
            type: "geojson",
            cluster: true,
            clusterMaxZoom: 6,
            data: {
              type: "FeatureCollection",
              features: points.map((r) => ({
                type: "Feature",
                properties: {
                  country: r.country,
                  color: palette[Object.keys(kinds).indexOf(r.kind)],
                },
                geometry: {
                  type: "Point",
                  coordinates: [...countryCentres[r.country]].reverse(),
                },
              })),
            },
          });
          m.addLayer({
            id: "dots",
            type: "circle",
            source: "cases",
            paint: {
              "circle-radius": ["case", ["has", "point_count"], 19, 9],
              "circle-color": ["coalesce", ["get", "color"], "#56B4E9"],
              "circle-stroke-width": 2,
              "circle-stroke-color": "#112036",
            },
          });
          m.addLayer({
            id: "counts",
            type: "symbol",
            source: "cases",
            filter: ["has", "point_count"],
            layout: {
              "text-field": ["get", "point_count_abbreviated"],
              "text-font": ["Noto Sans Regular"],
              "text-allow-overlap": true,
              "text-size": 13,
            },
          });
          const canvas = m.getCanvas();
          const resetCursor = () => canvas.style.removeProperty("cursor");
          m.on("mousemove", "dots", () => {
            if (!m.isMoving()) canvas.style.cursor = "default";
          });
          m.on("mouseleave", "dots", resetCursor);
          m.on("movestart", resetCursor);
          m.on("click", "dots", async (e) => {
            const f = e.features[0];
            if (f.properties.cluster) {
              const z = await m
                .getSource("cases")
                .getClusterExpansionZoom(f.properties.cluster_id);
              m.easeTo({ center: f.geometry.coordinates, zoom: z });
            } else C(f.properties.country);
          });
        });
      })
      .catch(() => E(true));
    return () => {
      ok = false;
      m?.remove();
    };
  }, [view, theme, JSON.stringify(list.map((r) => r.i))]);
  if (view === "map")
    return (
      <>
        <p>
          Orientační středy zemí · {points.length} z {list.length} spisů.
          Vyberte zemi pro seznam spisů.
        </p>
        <select value={country} onChange={(e) => C(e.target.value)}>
          <option value="">Země</option>
          {Array.from(new Set<string>(points.map((r) => r.country)))
            .sort()
            .map((c) => (
              <option key={c}>{c}</option>
            ))}
        </select>
        {err ? "Mapa není dostupná" : null}
        <div ref={ref} style={{ height: country ? "36vh" : "60vh" }} />
        {points
          .filter((r) => r.country === country)
          .map((y) => (
            <button className="item" key={y.id} onClick={() => open(y)}>
              {y.title}
            </button>
          ))}
      </>
    );
  function chart(k, i) {
    const totals = {};
    if (counts.length && ["agency", "kind", "type"].includes(k)) {
      for (const c of counts) {
        const label =
          k === "agency"
            ? c.agency
            : k === "kind"
              ? kinds[c.category]
              : c.medium;
        totals[label] = (totals[label] || 0) + Number(c.total);
      }
    } else
      for (const y of list) {
        const vals =
          k === "rok" || k === "dekáda"
            ? [
                ...new Set(
                  y.years.map((a) =>
                    k === "rok" ? a : Math.floor(a / 10) * 10,
                  ),
                ),
              ]
            : [kinds[y[k]] || y[k]];
        for (const v of vals) totals[String(v)] = (totals[String(v)] || 0) + 1;
      }
    const data = Object.entries(totals).map(([name, value]) => ({
      name,
      value,
    }));
    return (
      <article key={k}>
        <h3>{["Dekády", "Agentury", "Média", "Povaha", "Rok"][i]}</h3>
        <ResponsiveContainer width="100%" height={240}>
          <BarChart data={data}>
            <CartesianGrid stroke="#414141" vertical={false} />
            <XAxis dataKey="name" fontSize={11} stroke="currentColor" />
            <YAxis width={36} stroke="currentColor" />
            <Tooltip
              contentStyle={{ background: "#1e293b", color: "#f1f5f9" }}
            />
            <Bar
              dataKey="value"
              name="Spisy"
              fill={palette[i]}
              fillOpacity={0.89}
            />
            {k === "rok" && data.length > 1 && (
              <Brush
                dataKey="name"
                onDragEnd={(b) =>
                  set({
                    start: data[b.startIndex].name,
                    end: data[b.endIndex].name,
                  })
                }
              />
            )}
          </BarChart>
        </ResponsiveContainer>
      </article>
    );
  }
  if (view === "timeline")
    return (
      <>
        <div className="row">
          <button onClick={() => set({ dateKind: "pozorovani" })}>
            Pozorování
          </button>
          <button onClick={() => set({ dateKind: "dokument" })}>
            Dokument
          </button>
          {[-1, 1].map((n) => (
            <button
              key={n}
              onClick={() =>
                set({
                  start: +(s.start || 1950) + n,
                  end: +(s.end || 1959) + n,
                })
              }
            >
              {n < 0 ? "←" : "→"}
            </button>
          ))}
        </div>
        {chart("rok", 4)}
        <div className="row">
          {Array.from(
            new Set<number>(
              list.flatMap((x) => x.years.map((y) => Math.floor(y / 10) * 10)),
            ),
          )
            .sort()
            .map((y) => (
              <button key={y} onClick={() => set({ start: y, end: y + 9 })}>
                {y}–{y + 9}
              </button>
            ))}
        </div>
        {list
          .slice()
          .sort((a, b) => a.years[0] - b.years[0])
          .map((y) => (
            <button key={y.id} className="item" onClick={() => open(y)}>
              {y.date} · {en ? y.en : y.title}
            </button>
          ))}
      </>
    );
  return (
    <>
      <h2>
        {list.length} spisů · {new Set(list.map((x) => x.release)).size} várek ·{" "}
        {list.reduce((a, x) => a + (x.type === "PDF" ? x.count : 0), 0)} stran
        PDF
      </h2>
      {list.some((x) => x.status) ? (
        ["Resolved", "Unresolved", "Neuvedeno"].map((t) => (
          <span key={t}>
            {t} · {list.filter((x) => (x.status || "Neuvedeno") === t).length}
          </span>
        ))
      ) : (
        <p>
          {en
            ? "Official case classifications are not available in this export."
            : "V tomto exportu chybí ověřený stav vyřešení případů AARO."}
        </p>
      )}
      <div className="parallel">
        {["dekáda", "agency", "type", "kind"].map(chart)}
      </div>
    </>
  );
}
