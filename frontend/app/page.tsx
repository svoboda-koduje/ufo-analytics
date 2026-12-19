"use client";
import React, { useEffect, useState, useRef } from "react";
import { base, key, read, fold, kinds, types } from "./data";
import { Parallel, Photo } from "./Parallel";
import Guide, { Cover } from "./Guide";
import Reader from "./Reader";
import DeepAnalysis from "./DeepAnalysis";
import SiteFooter from "./SiteFooter";
import dynamic from "next/dynamic";
const Locator = dynamic(() => import("./Locator"), { ssr: false });
const Atlas = dynamic(() => import("./Atlas"), { ssr: false });
import { Drawer } from "vaul";
const modes = { split: "Badatelna", grid: "Mřížka", table: "Tabulka" },
  views = { map: "Mapa světa", timeline: "Časová osa", stats: "Statistiky", deep: "Hloubková analýza" };
const topics = [
  "Přímá pozorování",
  "Videa a snímky",
  "Modrá kniha",
  "AAWSAP / DIRD",
  "Mimo USA",
  "Závěry AARO",
  "Nejnovější várka",
];
const initial = () => Object.fromEntries(new URLSearchParams(location.search));
const usNames = new Set(["usa", "spojene staty", "spojene staty americke"]);
const uniq = (d, k) =>
  Array.from(new Set<string>(d.map((r) => r[k]).filter(Boolean))).sort();
const copy = (t) =>
  navigator.clipboard
    .writeText(t)
    .then(() => alert("Zkopírováno"))
    .catch(() => prompt("Kopírovat", t));
function Detail({ x, s, set, rows, open, back, en }: any) {
  const [r, L] = useState<any>(),
    [lock, toggle] = useState(true);
  useEffect(() => {
    read("d" + x.i)
      .then((v) => L(v.source_id === x.id ? v : false))
      .catch(() => L(false));
  }, [x.i]);
  if (r === false) return <button onClick={back}>Chyba načtení · Zpět</button>;
  if (!r) return <div className="skeleton" />;
  const a = r.analyses[s.asset || 0],
    cs = r.translation.description_cs,
    eng = r.description_en;
  const awaitingTranslation = r.translation_status === "pending";
  return (
    <>
      <div className="row">
        <button onClick={back}>
          ← Zpět {s.from === "grid" ? "do mřížky" : ""}
        </button>
        <code>
          R{x.release} · {x.code}
        </code>
        <button onClick={() => set({ agency: x.agency })}>{x.agency}</button>
      </div>
      <h2>{en ? x.en : x.title}</h2>
      <div className="row wrap">
        <a className="primary" target="_blank" href={r.source_url}>
          war.gov ↗
        </a>
        {(r.download_url || r.video_page_url) && (
          <a target="_blank" href={r.download_url || r.video_page_url}>
            Originál ↗
          </a>
        )}
        {x.wayback_url && <a href={x.wayback_url}>Archiv ↗</a>}
        <button onClick={() => copy(location.href)}>
          {en ? "Share link" : "Sdílet odkaz"}
        </button>
      </div>
      <div className="row tabs">
        {[
          en ? "Overview" : "Přehled a metadata",
          (en ? "Analysis (" : "Rozbor (") + (a?.units || 0) + ")",
          "Paralelní EN / CZ",
        ].map((l, i) => {
          const t = ["overview", "analysis", "parallel"][i];
          return (
            <button
              key={t}
              aria-pressed={(s.tab || "overview") === t}
              onClick={() => set({ tab: t })}
            >
              {l}
            </button>
          );
        })}
      </div>
      {s.tab === "analysis" ? (
        <>
          {r.analyses.length > 1 &&
            r.analyses.map((v, i) => (
              <button key={i} onClick={() => set({ asset: i, page: 1 })}>
                Soubor {i + 1}
              </button>
            ))}
          {x.type === "VID" && (
            <p>
              AI hodnotí pouze vybrané snímky. Pohyb a zvuk nejsou pokryty v
              plném rozsahu.
            </p>
          )}
          {a?.dossier?.overview_cs && (
            <details>
              <summary>{en ? "Document summary (Czech)" : "Český souhrn dokumentu"}</summary>
              <p>{en ? "Machine-generated, not expert reviewed." : "Strojový výstup bez odborné revize."}</p>
              <p>{a.dossier.overview_cs}</p>
              {a.dossier.context_cs && <p>{a.dossier.context_cs}</p>}
              {a.dossier.findings?.length > 0 && (
                <ul>
                  {a.dossier.findings.map((finding, i) => (
                    <li key={i}>
                      {finding.text_cs}{" "}
                      {finding.source_units.map((unit) => {
                        const page = Number(unit.split(":")[1]);
                        return Number.isInteger(page) && page >= 1 && page <= a.units
                          ? <button key={unit} onClick={() => set({ page })}>{en ? "Page" : "Strana"} {page}</button>
                          : null;
                      })}
                    </li>
                  ))}
                </ul>
              )}
              {a.dossier.limitations_cs?.map((text, i) => <p key={i}>{text}</p>)}
            </details>
          )}
          {a ? (
            <Reader key={a.sha256} {...{ a, r, s, set }} />
          ) : (
            "Rozbor není dostupný."
          )}
        </>
      ) : s.tab === "parallel" ? (
        <>
          <button onClick={() => toggle(!lock)}>
            {lock ? "Odemknout" : "Synchronizovat"}
          </button>
          <button onClick={() => copy(x.code + " · " + r.source_url)}>
            Kopírovat citaci
          </button>
          {awaitingTranslation ? (
            <p>{en ? "Czech translation pending." : "Český překlad se připravuje."}</p>
          ) : (
            <Parallel {...{ eng, cs, lock }} />
          )}
        </>
      ) : (
        <>
          <p>
            {x.dateKind === "pozorovani"
              ? "Pozorování"
              : x.dateKind === "dokument"
                ? "Dokument"
                : "Katalog"}{" "}
            · {x.date}　/　{x.place}　/　{x.type}　/　AARO ·{" "}
            {x.status || "neuvedeno"}
          </p>
          <Locator country={x.country} en={en} />
          {x.thumbnail_url && <Photo x={x} />}
          <h3>
            {en ? "Publisher description" : awaitingTranslation
              ? "Popis vydavatele · anglický originál"
              : "Popis vydavatele · český překlad"}
          </h3>
          {!en && awaitingTranslation && <p>Český překlad se připravuje.</p>}
          {(en || awaitingTranslation ? eng : cs)
            .split(/(?:AARO Comment|Komentář AARO):/i)
            .map((text, i) => (
              <p key={i} className={i ? "official" : ""}>
                {i > 0 && (
                  <b>
                    Komentář AARO
                    <br />
                  </b>
                )}
                {text}
              </p>
            ))}
          {r.related_ids.length > 0 && <h3>Související materiály</h3>}
          {r.related_ids.map((id) => {
            const y = rows.find(
              (z) => z.code === id || z.id.startsWith(id + "-"),
            );
            return y ? (
              <button className="item" key={id} onClick={() => open(y)}>
                {y.type} · {y.title}
              </button>
            ) : (
              <code key={id}> {id} </code>
            );
          })}
        </>
      )}
    </>
  );
}
export default function App() {
  const [s, S] = useState<any>({}),
    [rows, R] = useState<any[]>([]),
    [fail, F] = useState(false),
    [first, B] = useState(false),
    [theme, T] = useState("dark"),
    [filters, D] = useState(false),
    [limit, N] = useState(60);
  const help = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const sync = () => S({
      view: location.pathname.startsWith("/hloubkova-analyza") ? "deep" : localStorage.view || "split",
      ...initial(),
    });
    sync();
    B(!localStorage.seen);
    T(
      localStorage.theme ||
        (matchMedia("(prefers-color-scheme:light)").matches ? "light" : "dark"),
    );
    read("index")
      .then(R)
      .catch(() => F(true));
    addEventListener("popstate", sync);
    return () => removeEventListener("popstate", sync);
  }, []);
  function set(p, reset = false) {
    const next = { ...(reset ? { view: s.view, lang: s.lang } : s), ...p };
    if (
      Object.keys(p).some((k) =>
        [
          "q",
          "type",
          "kind",
          "start",
          "end",
          "country",
          "agency",
          "analysis",
          "dateKind",
          "release",
          "fromTime",
          "toTime",
          "status",
        ].includes(k),
      )
    ) {
      for (const k of ["doc", "from", "asset", "find", "hit", "tab", "page"])
        delete next[k];
    }
    Object.keys(next).forEach((k) => {
      if (next[k] == null || next[k] === "") delete next[k];
    });
    const path = next.view === "deep" && location.pathname.startsWith("/hloubkova-analyza") ? "/hloubkova-analyza" : "/";
    if (path !== "/") delete next.view;
    const query = new URLSearchParams(next).toString();
    history[p.q != null || p.find != null ? "replaceState" : "pushState"](
      {},
      "",
      path + (query ? "?" + query : ""),
    );
    S(path === "/" ? next : { ...next, view: "deep" });
    if (!("doc" in p || "tab" in p || "page" in p || "find" in p)) N(60);
  }
  const [matches, M] = useState<string[]>([]),
    [counts, K] = useState<any[]>([]);
  const search = fold(s.q).trim();
  const exactCodeMatches = search
    ? rows.filter((row) => fold(row.code).trim() === search || fold(row.id) === search)
    : [];
  const hasExactCode = exactCodeMatches.length > 0;
  const exactIds = new Set(exactCodeMatches.map((row) => row.id));
  useEffect(() => {
    if (base)
      fetch(base + "/rest/v1/rpc/archive_counts", {
        method: "POST",
        headers: { apikey: key! },
      })
        .then((r) => r.json())
        .then((v) => Array.isArray(v) && K(v))
        .catch(() => K([]));
  }, []);
  useEffect(() => {
    M([]);
    if (!search || hasExactCode) return;
    let ok = true;
    const id = setTimeout(async () => {
      try {
        const ids = base
          ? await fetch(base + "/rest/v1/rpc/archive_search", {
              method: "POST",
              headers: { apikey: key!, "Content-Type": "application/json" },
              body: JSON.stringify({ term: s.q.trim() }),
            }).then((r) => r.json())
          : await read("search").then((d) =>
              rows
                .filter((r) => fold(d[r.i]).includes(search))
                .map((r) => r.id),
            );
        if (ok && Array.isArray(ids)) M(ids);
      } catch {
        if (ok) M([]);
      }
    }, 320);
    return () => {
      ok = false;
      clearTimeout(id);
    };
  }, [s.q, search, hasExactCode, rows]);
  const view = s.view || "split",
    en = s.lang === "en",
    latest = uniq(rows, "release").at(-1),
    local = !!modes[view];
  const presets = [
    { kind: "pozorovani", analysis: "ano" },
    { type: "VID,IMG" },
    { start: 1946, end: 1969, view: "timeline" },
    { kind: "vyzkum", q: "AAWSAP" },
    { country: "!USA", view: "map" },
    { status: "komentář" },
    { release: latest },
  ];
  const lang = (cz, english) => (en ? english : cz);
  const topicNames = en
    ? [
        "Direct reports",
        "Videos and images",
        "Blue Book",
        "AAWSAP / DIRD",
        "Outside the US",
        "AARO comments",
        "Latest release",
      ]
    : topics;
  const modeNames = en
    ? { split: "Reader", grid: "Grid", table: "Table" }
    : modes;
  const apply = (i) =>
    set({ view: local ? view : "split", ...presets[i], topic: i + 1 }, true);
  const labels = en
    ? {
        kind: "Category",
        type: "Media",
        start: "From",
        end: "To",
        country: "Country",
        release: "Release",
        agency: "Agency",
        analysis: "Analysis",
        dateKind: "Date meaning",
        fromTime: "Time from",
        toTime: "Time to",
        status: "AARO",
        q: "Search",
      }
    : {
        kind: "Povaha",
        type: "Médium",
        start: "Od",
        end: "Do",
        country: "Země",
        release: "Várka",
        agency: "Agentura",
        analysis: "Rozbor",
        dateKind: "Význam data",
        fromTime: "Čas od",
        toTime: "Čas do",
        status: "AARO",
        q: "Hledání",
      };
  const active = Object.keys(labels).filter((k) => s[k]);
  const select = (k, options) => (
    <select
      aria-label={labels[k]}
      value={s[k] || ""}
      onChange={(e) => set({ [k]: e.target.value, topic: null })}
    >
      <option value="">{labels[k]}</option>
      {options.map((o) => (
        <option key={o} value={o}>
          {kinds[o] || o}
        </option>
      ))}
    </select>
  );
  const input = (k, t) => (
    <input
      type={t}
      aria-label={labels[k]}
      placeholder={labels[k]}
      value={s[k] || ""}
      onChange={(e) => set({ [k]: e.target.value, topic: null })}
    />
  );
  const primary = (
    <>
      {select("kind", Object.keys(kinds))}
      {select("type", [...types, "VID,IMG"])}
      {input("start", "number")}–{input("end", "number")}
      {select("country", ["!USA", ...uniq(rows, "country")])}
    </>
  );
  const advanced = (
    <>
      {select("release", uniq(rows, "release"))}
      {select("agency", uniq(rows, "agency"))}
      {select("analysis", ["ano", "ne"])}
      {select("dateKind", uniq(rows, "dateKind"))}
      {input("fromTime", "time")}
      {input("toTime", "time")}
      {select("status", ["komentář", ...uniq(rows, "status")])}
    </>
  );
  const pool = rows.filter(
    (x) =>
      ["kind", "release", "agency", "dateKind"].every(
        (k) => !s[k] || x[k] === s[k],
      ) &&
      (!search ||
        (hasExactCode
          ? exactIds.has(x.id)
          : matches.includes(x.id) ||
            fold([x.title, x.en, x.id, x.place, x.country]).includes(search))) &&
      (!s.country ||
        (s.country === "!USA"
          ? x.country && !usNames.has(fold(x.country).trim())
          : x.country === s.country)) &&
      (!s.analysis || !!x.analysis === (s.analysis === "ano")) &&
      (!s.status ||
        (s.status === "komentář" ? x.aaro : s.status === x.status)) &&
      ((!s.start && !s.end) ||
        [...x.years, ...x.eventYears].some(
          (y) => y >= Number(s.start || 0) && y <= Number(s.end || 9999),
        )) &&
      ((!s.fromTime && !s.toTime) ||
        x.times.some((t) =>
          s.fromTime > s.toTime && s.toTime
            ? t >= s.fromTime || t <= s.toTime
            : t >= (s.fromTime || "") && t <= (s.toTime || "99"),
        )),
  );
  const list = pool.filter(
    (x) => !s.type || s.type.split(",").includes(x.type),
  );
  if (s.sort)
    list.sort(
      (a, b) =>
        String(
          s.sort === "date" ? (a.years[0] ?? 9999) : a[s.sort],
        ).localeCompare(
          String(s.sort === "date" ? (b.years[0] ?? 9999) : b[s.sort]),
          "cs",
          {
            numeric: true,
          },
        ) * (s.desc ? -1 : 1),
    );
  const x = s.doc
    ? rows.find((r) => r.id === s.doc || r.code === s.doc)
    : list[0];
  const open = (y) =>
    set({
      doc:
        rows.filter((z) => z.code === y.code).length === 1 &&
        /^[A-Z0-9-]+$/.test(y.code)
          ? y.code
          : y.id,
      view: view === "map" ? view : "split",
      from: view === "split" ? s.from : view,
      tab: null,
      page: null,
      find: null,
      asset: null,
      hit: null,
    });
  const back = () =>
    set({
      view: s.from || view,
      doc: null,
      from: null,
      tab: null,
      page: null,
      asset: null,
      find: null,
    });
  const switchTo = (v) => {
    if (modes[v]) localStorage.view = v;
    set({ view: v, doc: null, from: null, asset: null, find: null, hit: null, tab: null, page: null, question: null, zprava: null });
  };
  const detail = !x ? (
    <button onClick={back}>Spis se nepodařilo najít · Zpět</button>
  ) : (
    <section key={x.id} className="detail">
      <Detail {...{ x, s, set, rows, open, back, en }} />
    </section>
  );
  useEffect(() => {
    document.documentElement.lang = en ? "en" : "cs";
  }, [en]);
  const cards = list.slice(0, limit).map((y) => (
    <button
      key={y.id}
      className="item"
      aria-pressed={view === "split" && x === y}
      onClick={() => open(y)}
    >
      <Preview y={y} />
      <span>
        <small>
          R{y.release} · {y.type} · {y.date}
        </small>
        <strong>{en ? y.en : y.title}</strong>
        <small>
          {y.place || "—"} · {y.agency}{" "}
          {y.file_size_bytes
            ? (y.file_size_bytes / 1048576).toFixed(1) + " MB"
            : ""}{" "}
          {y.analysis ? " · CZ ✓" : ""}
        </small>
      </span>
    </button>
  ));
  const cols = {
    code: "ID",
    title: "Název",
    release: "Várka",
    date: "Datum",
    place: "Lokace",
    kind: "Povaha",
    type: "Médium",
    status: "AARO",
    analysis: "Rozbor",
  };
  return (
    <div className={theme + " archive-shell" + (view === "deep" ? " archive-deep" : "")}>
      <header className="archive-header">
        <a className="archive-brand" href="/">
          <img src="/logo.svg" alt="" width={49} height={49} />
          <span><strong>UAP</strong> <span className="archive-brand-sub">- {lang("analýza dat zveřejněných z vládního webu USA war.gov/UFO", "analysis of data published by the U.S. government at war.gov/UFO")}</span></span>
        </a>
        <nav aria-label={lang("Hlavní navigace", "Main navigation")}>
          {Object.entries(
            en
              ? {
                  split: "Archive",
                  map: "World map",
                  timeline: "Timeline",
                  stats: "Statistics",
                  deep: "In-depth analysis",
                }
              : { split: "Badatelna", ...views },
          ).map(([v, l]) => v === "deep" ? (
            <a key={v} href={"/hloubkova-analyza" + (en ? "?lang=en" : "")} aria-current={view === v ? "page" : undefined}>{l}</a>
          ) : (
            <button
              key={v}
              aria-pressed={v === "split" ? local : view === v}
              onClick={() => switchTo(v)}
            >
              {l}
            </button>
          ))}
        </nav>
        {view === "deep" && <a className="external-uap-map" href="https://svoboda-koduje.github.io/UAP_map/" target="_blank" rel="noopener noreferrer">{lang("Interaktivní mapa UAP", "Interactive UAP map")} ↗</a>}
        <button className="release" onClick={() => apply(6)}>
          Release {latest} →
        </button>
        <small className="live">
          {base ? "Supabase" : "Archiv"} ·{" "}
          {counts.length
            ? counts.reduce((n, c) => n + c.total, 0)
            : rows.length}{" "}
          spisů · {uniq(rows, "release").length} várek
        </small>
        <button onClick={() => set({ lang: en ? "" : "en" })}>
          {en ? "CZ" : "EN"}
        </button>
        <button
          aria-label="Motiv"
          onClick={() =>
            T((localStorage.theme = theme === "dark" ? "light" : "dark"))
          }
        >
          ◐
        </button>
        <button onClick={() => help.current.showModal()}>
          ? {lang("Jak bádat", "Research guide")}
        </button>
      </header>
      {view === "deep" ? (
        <main className="deep-main">
          <DeepAnalysis rows={rows} question={s.question} select={(question) => set({ question })} guide={() => help.current?.showModal()} />
        </main>
      ) : <>
      <div className="row pills">
        {first && (
          <>
            <button onClick={() => help.current.showModal()}>
              {lang(
                "Poprvé v archivu? 1min průvodce",
                "New here? One-minute guide",
              )}
            </button>
            <button
              onClick={() => {
                localStorage.seen = 1;
                B(false);
              }}
            >
              ×
            </button>
          </>
        )}
        {topicNames.map((l, i) => (
          <button
            key={i}
            aria-pressed={+s.topic === i + 1}
            onClick={() => apply(i)}
          >
            {l}
          </button>
        ))}
        <button onClick={() => set({}, true)}>
          {lang("Vyčistit téma", "Clear topic")}
        </button>
      </div>
      <div className="row bar">
        <input
          type="search"
          aria-label={lang("Hledat", "Search")}
          placeholder={lang(
            "Hledat název, popis, kód nebo místo…",
            "Search title, description, ID or place…",
          )}
          value={s.q || ""}
          onChange={(e) => set({ q: e.target.value })}
        />
        <div className="desktop">{primary}</div>
        <button onClick={() => D(true)}>
          + {lang("Filtry", "Filters")} ({active.length || 6})
        </button>
        {Object.entries(modeNames).map(([v, l]) => (
          <button
            className="desktop"
            key={v}
            aria-pressed={view === v}
            onClick={() => switchTo(v)}
          >
            {l}
          </button>
        ))}
      </div>
      <div className="row facets">
        {["", ...types].map((t) => (
          <button
            key={t}
            aria-pressed={(s.type || "") === t}
            onClick={() => set({ type: t })}
          >
            {t || lang("Vše", "All")} (
            {t ? pool.filter((y) => y.type === t).length : pool.length})
          </button>
        ))}
        {active.map((k) => (
          <button key={k} onClick={() => set({ [k]: null, topic: null })}>
            {labels[k]} · {s[k]} ×
          </button>
        ))}
        <button onClick={() => set({}, true)}>
          {lang("Zrušit filtry", "Reset")}
        </button>
        <b>{list.length} spisů</b>
      </div>
      <main className="work">
        {s.topic && (
          <button onClick={() => set({ topic: null })}>
            {topicNames[s.topic - 1]} ·{" "}
            {
              [
                "Zkuste zúžit zemi",
                "Vyberte VID nebo IMG",
                "Vyberte dekádu",
                "Porovnejte agentury",
                "Vyberte stát",
                "Ověřte stanovisko v originálu",
                "Vyberte médium",
              ][s.topic - 1]
            }{" "}
            ×
          </button>
        )}
        {fail ? (
          <button onClick={() => location.reload()}>
            Načtení selhalo · Zkusit znovu
          </button>
        ) : !rows.length ? (
          <div className="skeleton" />
        ) : !local ? (
          <>
            <Atlas
              {...{
                view,
                list,
                s,
                set,
                theme,
                open,
                en,
                counts: active.length ? [] : counts,
              }}
            />
            {view === "map" && s.doc && (
              <MapDetail back={back}>{detail}</MapDetail>
            )}
          </>
        ) : !list.length ? (
          <p>Žádné výsledky. Upravte filtry.</p>
        ) : view === "table" ? (
          <table>
            <thead>
              <tr>
                {Object.entries(cols).map(([k, l]) => (
                  <th key={k}>
                    <button
                      onClick={() =>
                        set({
                          sort: k,
                          desc: s.sort === k && !s.desc ? 1 : null,
                        })
                      }
                    >
                      {l} ↕
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {list.map((y) => (
                <tr
                  key={y.id}
                  tabIndex={0}
                  onKeyDown={(e) => e.key === "Enter" && open(y)}
                  onClick={() => open(y)}
                >
                  {Object.keys(cols).map((k) => (
                    <td key={k}>{y[k] ?? "—"}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <div className={view + (s.doc ? " opened" : "")}>
            <div className="cards">
              {cards}
              {limit < list.length && (
                <button onClick={() => N(limit + 60)}>Další spisy</button>
              )}
            </div>
            {view === "split" && detail}
          </div>
        )}
      </main>
      <Drawer.Root open={filters} onOpenChange={D}>
        <Drawer.Portal>
          <Drawer.Overlay className="veil" />
          <Drawer.Content className={"sheet " + theme}>
            <Drawer.Title>Filtry</Drawer.Title>
            {Object.entries(modeNames).map(([v, l]) => (
              <button
                key={v}
                onClick={() => {
                  switchTo(v);
                  D(false);
                }}
              >
                {l}
              </button>
            ))}
            {primary}
            {advanced}
            <button className="primary" onClick={() => D(false)}>
              Zobrazit {list.length} spisů
            </button>
          </Drawer.Content>
        </Drawer.Portal>
      </Drawer.Root>
      </>}
      <dialog ref={help}>
        <button onClick={() => help.current.close()}>Zavřít ×</button>
        <Guide en={en} />
      </dialog>
      <SiteFooter en={en} expanded={view === "deep"} />
    </div>
  );
}
function Preview({ y }: any) {
  const [hover, H] = useState(false),
    timer = useRef<any>(null);
  return (
    <div
      className={"preview " + y.type}
      onMouseEnter={() => (timer.current = setTimeout(() => H(true), 420))}
      onMouseLeave={() => {
        clearTimeout(timer.current);
        H(false);
      }}
    >
      {y.thumbnail_url ? (
        <img
          loading="lazy"
          src={(hover && y.hover_preview_url) || y.thumbnail_url}
          alt=""
        />
      ) : (
        <Cover y={y} />
      )}
      <small>
        {["◎", "◇", "▤", "◷", "○"][Object.keys(kinds).indexOf(y.kind)]}{" "}
        {kinds[y.kind]}
      </small>
      <b>R{y.release}</b>
      {y.thumbnail_url && y.type === "VID" && <i>▶</i>}
      <em>
        {y.type === "PDF"
          ? y.count + " s."
          : y.duration_seconds
            ? new Date(y.duration_seconds * 1000).toISOString().slice(14, 19)
            : ""}
      </em>
    </div>
  );
}
function MapDetail({ back, children }: any) {
  const [mobile, M] = useState(false),
    [snap, P] = useState<number | string | null>(0.5);
  useEffect(() => {
    const q = matchMedia("(max-width:767px)"),
      sync = () => M(q.matches);
    sync();
    q.addEventListener("change", sync);
    return () => q.removeEventListener("change", sync);
  }, []);
  if (!mobile) return <aside>{children}</aside>;
  return (
    <Drawer.Root
      open
      modal={false}
      snapPoints={[0.2, 0.5, 1]}
      activeSnapPoint={snap}
      setActiveSnapPoint={P}
      onOpenChange={(v) => !v && back()}
    >
      <Drawer.Portal>
        <Drawer.Content className="mapdrawer">
          <Drawer.Title>Detail spisu</Drawer.Title>
          <div className="row">
            {["Náhled", "Polovina", "Celý spis"].map((l, i) => (
              <button key={i} onClick={() => P([0.2, 0.5, 1][i])}>
                {l}
              </button>
            ))}
            <button onClick={back}>Zavřít</button>
          </div>
          <div
            style={{
              height: "calc(" + Number(snap) * 100 + "dvh - 110px)",
              overflow: "auto",
            }}
          >
            {children}
          </div>
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
}
