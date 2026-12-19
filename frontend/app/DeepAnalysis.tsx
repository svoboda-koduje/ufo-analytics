"use client";

import {
  Fragment,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import cardsJson from "./analysis-cards.json";
import reportJson from "./deep-report.json";

/* ------------------------------------------------------------------ typy */

type Chart = { title: string; source: string; series?: string[] };
type Case = { ref: string; title: string; text: string };
type Card = {
  id: string;
  ok: string;
  q: string;
  teaser: string;
  lead: string;
  body: string[];
  kpis: [string, string][];
  charts?: Chart[];
  cases?: Case[];
  examples?: string;
  clusters?: boolean;
  limits: string;
  filter?: string;
  rel: string[];
};
type Example = {
  doc: string;
  page: number | null;
  date: string | null;
  text: string;
  kind: string;
};
type TopicItem = {
  key: string;
  label: string;
  docs: number;
  mentions: number;
  findings: number;
  examples: Example[];
};
type Doc = {
  code: string;
  title: string;
  analyzed: boolean;
  czech: boolean;
  type: string;
  agency: string;
  release: string;
  date: string | null;
  place: string | null;
  url: string;
  pages: number;
};
type Row = { label: string; [series: string]: string | number };
type Report = {
  generated: string;
  facts: Record<string, number | string | null>;
  totals: Record<string, number | string> & { media: Record<string, number> };
  agencies: { label: string; docs: number }[];
  categories: { key: string; docs: number }[];
  time: { decades: Row[]; months1952: Row[] };
  place: { regions: Row[]; topLocations: Row[] };
  topics: Record<string, TopicItem[]>;
  duplicates: {
    histogram: { label: string; v: number }[];
    clusters: { date: string; place: string; docs: string[] }[];
  };
  releases: { release: string; date: string; count: number }[];
  docs: Record<string, Doc>;
  cite: Record<string, string>;
};
type ArchiveRow = {
  id: string;
  type: string;
  title: string;
  release: string;
  agency: string;
  count: number;
};

const cards = cardsJson as unknown as Card[];
const data = reportJson as unknown as Report;

/* ------------------------------------------------------------ číselníky */

const topics: Record<string, string> = {
  vse: "Všechny otázky",
  rozsah: "Rozsah",
  cas: "Čas",
  misto: "Místo",
  jevy: "Fenomény",
  svedci: "Svědci a důkazy",
  vysv: "Vysvětlení",
  inst: "Instituce",
  nov: "Novinky",
};
const media: Record<string, string> = {
  PDF: "PDF dokumenty",
  VID: "Videozáznamy",
  IMG: "Snímky",
  AUD: "Zvukové záznamy",
};
const mediaOne: Record<string, string> = {
  PDF: "dokument PDF",
  VID: "videozáznam",
  IMG: "snímek",
  AUD: "zvukový záznam",
};
const categoryLabels: Record<string, string> = {
  pozorovani: "Pozorování",
  administrativa: "Administrativa",
  vyzkum: "Výzkum",
  historie: "Historie",
  jine: "Jiné",
  "nezařazeno": "Bez rozboru (várky 08–09)",
};
const seriesLabels: Record<string, string> = {
  docs: "spisy",
  mentions: "stránkové záznamy",
  events: "datované záznamy",
  findings: "zjištění v souhrnech",
  v: "události",
};
const fmt = new Intl.NumberFormat("cs");

/* -------------------------------------------------------- pomocné funkce */

/** Datum z katalogu (m/d/yy nebo m/d/yyyy) do českého zápisu. */
function czDate(value?: string | null) {
  if (!value) return "";
  const m = value.trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/);
  if (!m) return value;
  let year = Number(m[3]);
  if (m[3].length === 2) year += year > 30 ? 1900 : 2000;
  return `${Number(m[2])}. ${Number(m[1])}. ${year}`;
}
function isoDate(value?: string | null) {
  if (!value) return "";
  const m = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? `${Number(m[3])}. ${Number(m[2])}. ${m[1]}` : value;
}

/** Nahradí {klíč} hodnotou ze souhrnných ukazatelů. */
function fill(text: string) {
  return text.replace(/\{([^{}\s]+)\}/g, (all, key: string) => {
    const value = data.facts[key];
    if (value == null) return "—";
    if (key.endsWith(".date")) return czDate(String(value));
    if (typeof value === "number" && !/Year$/.test(key)) return fmt.format(value);
    return String(value);
  });
}

function docOf(ref: string) {
  const id = ref.split("#")[0];
  return data.cite[id] || (data.docs[id] ? id : "");
}
function archiveLink(sid: string, page?: number | null) {
  const doc = data.docs[sid];
  const params: Record<string, string> = {
    view: "split",
    doc: sid,
    tab: doc?.analyzed ? "analysis" : "overview",
  };
  if (page && doc?.analyzed) params.page = String(page);
  return "/?" + new URLSearchParams(params);
}
function cleanTitle(doc: Doc) {
  if (!doc.title.startsWith(doc.code)) return doc.title;
  return doc.title.slice(doc.code.length).replace(/^[,\s_]+/, "");
}
function docLabel(doc: Doc) {
  const title = cleanTitle(doc);
  return title ? `${doc.code} · ${title}` : doc.code;
}

/** Vrátí řádky grafu podle zdroje uvedeného v kartě. */
function chartRows(source: string): Row[] {
  if (source === "media")
    return Object.keys(media).map((key) => ({
      label: media[key],
      docs: data.totals.media[key] || 0,
    }));
  if (source === "categories")
    return data.categories.map((c) => ({
      label: categoryLabels[c.key] || c.key,
      docs: c.docs,
    }));
  if (source === "agencies")
    return data.agencies.map((a) => ({ label: a.label, docs: a.docs }));
  if (source === "releases")
    return data.releases.map((r) => ({
      label: `Várka ${r.release} · ${czDate(r.date)}`,
      docs: r.count,
    }));
  if (source === "dup.histogram")
    return data.duplicates.histogram.map((h) => ({ label: h.label, v: h.v }));
  if (source === "time.decades") return data.time.decades;
  if (source === "time.months1952") return data.time.months1952;
  if (source === "place.regions") return data.place.regions;
  if (source === "place.top") return data.place.topLocations;
  if (source.startsWith("topics."))
    return (data.topics[source.slice(7)] || []).map((item) => ({
      label: item.label,
      docs: item.docs,
      mentions: item.mentions,
      findings: item.findings,
    }));
  return [];
}

/** Doslovné doklady ke kapitole: nejvýše `per` na kategorii. */
function examplesOf(card: Card, per: number) {
  if (!card.examples) return [];
  const items = data.topics[card.examples.replace("topics.", "")] || [];
  // Tentýž úryvek může spadat do více kategorií; ukážeme ho jen jednou.
  const shown = new Set<string>();
  return items
    .map((item) => {
      const examples = item.examples
        .filter((ex) => !shown.has(ex.text))
        .slice(0, per);
      examples.forEach((ex) => shown.add(ex.text));
      return { item, examples };
    })
    .filter(({ item, examples }) => item.docs > 0 && examples.length);
}

/** Všechny odkazy kapitoly v pořadí, v jakém se vykreslí (pro číslování). */
function refsOf(card: Card, per: number): [string, number | null][] {
  const out: [string, number | null][] = [];
  const scan = (text: string) => {
    for (const m of text.matchAll(/\[\[([^\]#]+)(?:#(\d+))?\]\]/g)) {
      const sid = docOf(m[1]);
      if (sid) out.push([sid, m[2] ? Number(m[2]) : null]);
    }
  };
  scan(card.lead);
  card.body.forEach(scan);
  for (const c of card.cases || []) {
    const [id, page] = c.ref.split("#");
    const sid = docOf(id);
    if (sid) out.push([sid, page ? Number(page) : null]);
  }
  for (const { examples } of examplesOf(card, per))
    for (const ex of examples) out.push([ex.doc, ex.page]);
  if (card.clusters)
    for (const cl of data.duplicates.clusters)
      for (const d of cl.docs) out.push([d, null]);
  return out;
}

type Cite = (sid: string, page?: number | null) => ReactNode;

/** Text s citacemi [[KÓD#strana]] převedený na prvky. */
function Rich({ text, cite }: { text: string; cite: Cite }) {
  const parts = fill(text).split(/(\[\[[^\]]+\]\])/g);
  return (
    <>
      {parts.map((part, i) => {
        const m = part.match(/^\[\[([^\]#]+)(?:#(\d+))?\]\]$/);
        if (!m) return <Fragment key={i}>{part}</Fragment>;
        const sid = docOf(m[1]);
        return sid ? (
          <Fragment key={i}>{cite(sid, m[2] ? Number(m[2]) : null)}</Fragment>
        ) : null;
      })}
    </>
  );
}

/* --------------------------------------------------------------- grafy */

function Bars({ chart }: { chart: Chart }) {
  const rows = chartRows(chart.source);
  const series =
    chart.series || (rows.some((r) => "v" in r) ? ["v"] : ["docs"]);
  const max = series.map((s) =>
    Math.max(1, ...rows.map((r) => Number(r[s]) || 0)),
  );
  if (!rows.length) return null;
  return (
    <figure className="deep-chart">
      <figcaption>
        <strong>{chart.title}</strong>
        {series.length > 1 && (
          <span className="deep-legend">
            {series.map((s, i) => (
              <span key={s} className={"s" + i}>
                {seriesLabels[s] || s}
              </span>
            ))}
          </span>
        )}
      </figcaption>
      <div
        className="deep-bars"
        style={{ "--cols": series.length } as CSSProperties}
      >
        {rows.map((row) => (
          <div className="deep-bar" key={row.label}>
            <span>{row.label}</span>
            {series.map((s, i) => {
              const value = Number(row[s]) || 0;
              return (
                <span className={"deep-track s" + i} key={s}>
                  <i style={{ width: (value / max[i]) * 100 + "%" }} />
                  <b>{fmt.format(value)}</b>
                </span>
              );
            })}
          </div>
        ))}
      </div>
      {series.length > 1 && (
        <small>Každá řada má vlastní měřítko; čísla udávají skutečné počty.</small>
      )}
    </figure>
  );
}

/* ---------------------------------------------------------- komponenta */

export default function DeepAnalysis({
  rows,
  question,
  select,
  guide,
}: {
  rows: ArchiveRow[];
  question?: string;
  select: (id: string) => void;
  guide: () => void;
}) {
  const [topic, setTopic] = useState("vse");
  const [saved, setSaved] = useState<string[]>([]);
  const [report, setReport] = useState<"closed" | "preparing" | "ready">(
    "closed",
  );
  const reportDialog = useRef<HTMLDialogElement>(null);
  const [copied, setCopied] = useState("");

  useEffect(() => {
    // ?zprava=vse připraví celou zprávu rovnou k tisku (odkaz ke sdílení).
    if (new URLSearchParams(location.search).get("zprava") === "vse") {
      setSaved(cards.map((card) => card.id));
      reportDialog.current?.showModal();
      setReport("preparing");
    }
  }, []);

  useEffect(() => {
    if (report !== "preparing") return;
    // Let the browser paint the dialog before rendering all selected answers.
    let readyFrame = 0;
    const openingFrame = requestAnimationFrame(() => {
      readyFrame = requestAnimationFrame(() => setReport("ready"));
    });
    return () => {
      cancelAnimationFrame(openingFrame);
      cancelAnimationFrame(readyFrame);
    };
  }, [report]);

  const active = cards.find((card) => card.id === question) || cards[0];
  const list = cards.filter((card) => topic === "vse" || card.ok === topic);
  const chosen = cards.filter((card) => saved.includes(card.id));
  const t = data.totals;

  const open = (id: string) => {
    const card = cards.find((item) => item.id === id);
    if (topic !== "vse" && card?.ok !== topic) setTopic("vse");
    setCopied("");
    select(id);
  };
  const toggleSave = (id: string) =>
    setSaved((all) =>
      all.includes(id) ? all.filter((x) => x !== id) : [...all, id],
    );

  /* Citace na obrazovce: krátký kód s odkazem do Badatelny. */
  const screenCite: Cite = (sid, page) => {
    const doc = data.docs[sid];
    return (
      <a
        className="deep-cite"
        href={archiveLink(sid, page)}
        title={doc ? docLabel(doc) : sid}
      >
        [{doc?.code || sid}
        {page ? `, s. ${page}` : ""}]
      </a>
    );
  };

  /* Číslování pramenů pro tiskovou zprávu. */
  const sources = new Map<string, { n: number; pages: Set<number> }>();
  if (report === "ready")
    for (const card of chosen)
      for (const [sid, page] of refsOf(card, 1)) {
        if (!data.docs[sid]) continue;
        if (!sources.has(sid))
          sources.set(sid, { n: sources.size + 1, pages: new Set() });
        if (page) sources.get(sid)!.pages.add(page);
      }
  const printCite: Cite = (sid, page) => {
    const n = sources.get(sid)?.n;
    return n ? (
      <span className="deep-ref">
        [{n}
        {page ? `, s. ${page}` : ""}]
      </span>
    ) : null;
  };

  function Example({ ex, cite }: { ex: Example; cite: Cite }) {
    return (
      <blockquote>
        „{ex.text}“{" "}
        <cite>
          {ex.date ? isoDate(ex.date) + " · " : ""}
          {cite(ex.doc, ex.page)}
        </cite>
      </blockquote>
    );
  }

  function answer(card: Card, mode: "screen" | "print", number?: number) {
    const print = mode === "print";
    const cite = print ? printCite : screenCite;
    const groups = examplesOf(card, print ? 1 : 2);
    const cited = print
      ? []
      : Array.from(new Set(refsOf(card, 2).map(([sid]) => sid))).filter(
          (sid) => data.docs[sid],
        );
    return (
      <article className="deep-answer" key={card.id} id={"kap-" + card.id}>
        <div className="deep-answer-head">
          <div>
            <small>{topics[card.ok]}</small>
            <h2>
              {number ? number + ". " : ""}
              {card.q}
            </h2>
          </div>
          {!print && (
            <div className="deep-actions">
              {card.filter && (
                <a href={"/" + card.filter}>Otevřít v Badatelně →</a>
              )}
              <button
                onClick={async () => {
                  const url = new URL(location.href);
                  url.searchParams.set("question", card.id);
                  try {
                    await navigator.clipboard.writeText(url.href);
                    setCopied("Odkaz zkopírován");
                  } catch {
                    setCopied("Odkaz najdete v adresním řádku.");
                  }
                }}
              >
                Sdílet otázku
              </button>
              <button
                aria-pressed={saved.includes(card.id)}
                onClick={() => toggleSave(card.id)}
              >
                {saved.includes(card.id)
                  ? "Odebrat ze zprávy"
                  : "Přidat do zprávy"}
              </button>
            </div>
          )}
        </div>
        {!print && copied && <p role="status">{copied}</p>}
        <p className="deep-lead">
          <Rich text={card.lead} cite={cite} />
        </p>
        <div className="deep-metrics">
          {card.kpis.map(([value, name]) => (
            <div key={name}>
              <b>{fill(value)}</b>
              <span>{name}</span>
            </div>
          ))}
        </div>
        <div className="deep-body">
          {card.body.map((text, i) => (
            <p key={i}>
              <Rich text={text} cite={cite} />
            </p>
          ))}
        </div>
        {(card.charts || []).map((chart) => (
          <Bars chart={chart} key={chart.title} />
        ))}
        {card.cases && card.cases.length > 0 && (
          <section className="deep-cases">
            <h3>Klíčové případy</h3>
            <ul>
              {card.cases.map((c) => {
                const [id, page] = c.ref.split("#");
                const sid = docOf(id);
                return (
                  <li key={c.ref}>
                    <strong>{c.title}</strong>
                    <span>
                      {c.text} {sid && cite(sid, page ? Number(page) : null)}
                    </span>
                  </li>
                );
              })}
            </ul>
          </section>
        )}
        {groups.length > 0 && (
          <section className="deep-examples">
            <h3>Doslovné doklady z pramenů</h3>
            <p className="deep-note">
              Ukázky z českého strojového rozboru stránek. U každé kategorie je
              uveden počet spisů a stránkových záznamů, v nichž se vyskytuje.
            </p>
            {groups.map(({ item, examples }) => (
              <div className="deep-example-group" key={item.key}>
                <h4>
                  {item.label}{" "}
                  <small>
                    {fmt.format(item.docs)} spisů · {fmt.format(item.mentions)}{" "}
                    záznamů
                  </small>
                </h4>
                {examples.map((ex, i) => (
                  <Example ex={ex} cite={cite} key={i} />
                ))}
              </div>
            ))}
          </section>
        )}
        {card.clusters && (
          <section className="deep-clusters">
            <h3>Události doložené více spisy</h3>
            <table>
              <thead>
                <tr>
                  <th>Datum</th>
                  <th>Místo</th>
                  <th>Spisy</th>
                </tr>
              </thead>
              <tbody>
                {data.duplicates.clusters.map((cl) => (
                  <tr key={cl.date + cl.place}>
                    <td>{czDate(cl.date)}</td>
                    <td>{cl.place}</td>
                    <td>
                      {cl.docs.map((d) => (
                        <Fragment key={d}>
                          {print && data.docs[d] ? data.docs[d].code + " " : ""}
                          {cite(d)}{" "}
                        </Fragment>
                      ))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}
        <aside className="deep-limits">
          <strong>Limity a nejistoty</strong>
          <p>{fill(card.limits)}</p>
        </aside>
        {cited.length > 0 && (
          <details className="deep-sources">
            <summary>Prameny této kapitoly ({cited.length})</summary>
            <ul className="deep-references">
              {cited.map((sid) => {
                const doc = data.docs[sid];
                return (
                  <li key={sid}>
                    <a href={archiveLink(sid)}>{docLabel(doc)} →</a>
                    <span>
                      {[doc.agency, czDate(doc.date), doc.place]
                        .filter(Boolean)
                        .join(" · ")}
                      {!doc.czech && " · zatím bez českého překladu"}
                    </span>
                  </li>
                );
              })}
            </ul>
          </details>
        )}
        {!print && (
          <div className="deep-related">
            <strong>Navazující otázky</strong>
            {card.rel.map((id) => (
              <button key={id} onClick={() => open(id)}>
                {cards.find((item) => item.id === id)?.q}
              </button>
            ))}
          </div>
        )}
      </article>
    );
  }

  /* --------------------------------------------------- tisková zpráva */

  function printReport() {
    const today = new Date().toLocaleDateString("cs");
    const origin =
      typeof location === "undefined" ? "" : location.origin;
    return (
      <div className="deep-report">
        <section className="deep-cover">
          <p className="deep-kicker">UAP Český archiv pramenů · Hloubková analýza</p>
          <h1>Neidentifikované anomální jevy ve vládních pramenech USA</h1>
          <p className="deep-subtitle">
            Badatelská zpráva z {fmt.format(Number(t.records))} zveřejněných
            spisů, {fmt.format(Number(t.pdfPages))} přeložených stran a{" "}
            {fmt.format(Number(t.events))} stránkových záznamů o pozorováních
          </p>
          <dl>
            <div>
              <dt>Stav dat</dt>
              <dd>
                várka {fill("{release.latest.release}")} ze dne{" "}
                {fill("{release.latest.date}")} · souhrn ze dne{" "}
                {isoDate(data.generated)}
              </dd>
            </div>
            <div>
              <dt>Sestaveno</dt>
              <dd>{today}</dd>
            </div>
            <div>
              <dt>Kapitoly</dt>
              <dd>{chosen.length}</dd>
            </div>
          </dl>
          <h2>Obsah</h2>
          <ol className="deep-toc">
            <li>Úvod a metodika</li>
            <li>Přehled hlavních ukazatelů</li>
            {chosen.map((card) => (
              <li key={card.id}>{card.q}</li>
            ))}
            <li>Závěr</li>
            <li>Citované prameny</li>
          </ol>
        </section>

        <section className="deep-chapter">
          <h2>1. Úvod a metodika</h2>
          <p>
            Zpráva shrnuje oficiálně zveřejněné materiály vládních institucí
            USA o neidentifikovaných anomálních jevech (UAP), které vláda od
            května 2026 uvolňuje po várkách na portálu war.gov/UFO. Český
            archiv pramenů k nim připojuje překlad a strojový rozbor. Do
            souhrnu vstupuje {fmt.format(Number(t.records))} spisů z{" "}
            {fmt.format(Number(t.releases))} várek od{" "}
            {fmt.format(Number(t.agencies))} institucí:{" "}
            {fill("{totals.media.PDF}")} dokumentů PDF,{" "}
            {fill("{totals.media.VID}")} videozáznamů,{" "}
            {fill("{totals.media.IMG}")} snímků a {fill("{totals.media.AUD}")}{" "}
            zvukových záznamů.
          </p>
          <p>
            Podkladem jsou tři vrstvy dat. Katalog uvádí u každého spisu
            instituci, várku, datum a místo události. Stránkové rozbory u{" "}
            {fmt.format(Number(t.analyzedDocs))} spisů ({fill("{totals.pdfPages}")}{" "}
            stran PDF) zachycují {fmt.format(Number(t.events))} záznamů o
            pozorovaných jevech, z toho {fmt.format(Number(t.datedEvents))}{" "}
            s datem. Souhrny spisů obsahují {fmt.format(Number(t.findings))}{" "}
            zjištění s odkazy na konkrétní strany.
          </p>
          <p>
            Tematické ukazatele (tvary, svědci, přístroje, chování, blízké
            objekty, vysvětlení) vznikly slovníkovou klasifikací českých
            rozborů. Uvádíme vždy dva údaje: <b>počet spisů</b>, v nichž se jev
            vyskytuje, a <b>počet stránkových záznamů</b>, který ukazuje, jak
            často se v textech opakuje. U vysvětlení se počítají jen věty se
            závěrem či hodnocením. Ke každé kategorii jsou připojeny doslovné
            doklady s číslem strany.
          </p>
          <p>
            Odkazy v hranatých závorkách [číslo, s. strana] vedou na seznam
            citovaných pramenů na konci zprávy. U každého pramene je uvedena
            adresa originálu na vládním portálu a adresa českého rozboru v
            archivu, takže lze každé tvrzení ověřit.
          </p>
          <aside className="deep-limits">
            <strong>Omezení</strong>
            <p>
              Překlady i rozbory jsou strojové a {fill("{totals.machineUnreviewed}")}{" "}
              záznamů zatím neprošlo lidskou kontrolou. Várky 08 a 09 (
              {fill("{totals.untranslatedRecords}")} spisů) zatím nemají český
              rozbor. Do časových, místních a mediálních přehledů vstupují z
              katalogu, do tematických počtů ne; jejich obsah popisujeme podle
              oficiálních anglických anotací. Stránkový záznam není unikátní
              incident: tentýž případ se může opakovat v několika spisech.
              Údaje převzaté z literatury mimo archiv jsou v textu výslovně
              označeny.
            </p>
          </aside>
        </section>

        <section className="deep-chapter">
          <h2>2. Přehled hlavních ukazatelů</h2>
          <table className="deep-table">
            <thead>
              <tr>
                <th>Kapitola</th>
                <th>Ukazatel</th>
                <th>Hodnota</th>
              </tr>
            </thead>
            <tbody>
              {chosen.flatMap((card, ci) =>
                card.kpis.map(([value, name], i) => (
                  <tr key={card.id + i}>
                    {i === 0 && (
                      <td rowSpan={card.kpis.length}>
                        {ci + 3}. {card.q}
                      </td>
                    )}
                    <td>{name}</td>
                    <td>{fill(value)}</td>
                  </tr>
                )),
              )}
            </tbody>
          </table>
        </section>

        {chosen.map((card, i) => (
          <section className="deep-chapter" key={card.id}>
            {answer(card, "print", i + 3)}
          </section>
        ))}

        <section className="deep-chapter">
          <h2>{chosen.length + 3}. Závěr</h2>
          <p>
            Zveřejněné prameny nedávají jednotnou odpověď na povahu
            pozorovaných jevů, umožňují však sledovat, jak je vládní instituce
            sedm desetiletí zaznamenávaly, třídily a vysvětlovaly. Hlavní
            zjištění jednotlivých kapitol:
          </p>
          <ol className="deep-findings">
            {chosen.map((card, i) => (
              <li key={card.id} value={i + 3}>
                <strong>{card.q}</strong>{" "}
                <Rich text={card.lead} cite={printCite} />
              </li>
            ))}
          </ol>
          <p>
            Pro další výzkum je nejdůležitější propojit hlášení téže události
            napříč spisy, doplnit český rozbor várek 08 a 09 a lidsky ověřit
            strojové překlady u klíčových případů. Všechny uvedené počty se
            přepočítávají s každou novou várkou.
          </p>
        </section>

        <section className="deep-chapter deep-bibliography">
          <h2>{chosen.length + 4}. Citované prameny</h2>
          <ol>
            {Array.from(sources.entries()).map(([sid, { n, pages }]) => {
              const doc = data.docs[sid];
              const pageList = Array.from(pages).sort((a, b) => a - b);
              return (
                <li key={sid} value={n}>
                  <strong>{doc.code}</strong>
                  {cleanTitle(doc) ? ", " + cleanTitle(doc) : ""}.{" "}
                  {[
                    doc.agency,
                    doc.date ? czDate(doc.date) : "",
                    mediaOne[doc.type] || doc.type,
                    "várka " + doc.release,
                  ]
                    .filter(Boolean)
                    .join(", ")}
                  {pageList.length ? `; citované strany ${pageList.join(", ")}` : ""}
                  .
                  <br />
                  Originál: <span className="deep-url">{doc.url}</span>
                  <br />
                  Český archiv:{" "}
                  <span className="deep-url">{origin + archiveLink(sid)}</span>
                  {!doc.czech && " (zatím bez českého překladu a rozboru)"}
                </li>
              );
            })}
          </ol>
        </section>
      </div>
    );
  }

  /* --------------------------------------------------------- obrazovka */

  return (
    <div className="deep-analysis">
      <details className="deep-intro" open>
        <summary>Co je tento archiv a co v něm najdete</summary>
        <p>
          Český archiv vládních dokumentů, fotografií, videí a zvukových záznamů
          o neidentifikovaných jevech. U každého spisu najdete odkaz na
          originál.
        </p>
        <div className="deep-intro-grid">
          <section>
            <h3>Co tu najdete</h3>
            <dl>
              {Object.keys(media).map((key) => (
                <div key={key}>
                  <dt>{media[key]}</dt>
                  <dd>{fmt.format(t.media[key] || 0)}</dd>
                </div>
              ))}
            </dl>
            <p>
              {fmt.format(rows.length || Number(t.records))} spisů v{" "}
              {fmt.format(Number(t.releases))} várkách. Rozebráno{" "}
              {fmt.format(Number(t.pdfPages))} stran PDF a{" "}
              {fmt.format(Number(t.events))} záznamů o pozorováních.
            </p>
          </section>
          <section>
            <h3>Odkud data pocházejí</h3>
            <p>
              Oficiální materiály zveřejňuje vláda USA v programu PURSUE. V
              archivu můžete porovnat originál s českým překladem a strojovým
              rozborem.
            </p>
            <a href="https://www.war.gov/UFO/">Otevřít vládní portál ↗</a>
          </section>
          <section>
            <h3>Co znamená UFO a UAP</h3>
            <p>
              <b>UFO</b> je neidentifikovaný létající objekt. <b>UAP</b>{" "}
              označuje neidentifikované anomální jevy, včetně jevů mimo vzdušný
              prostor.
            </p>
            <p>
              Označení „neidentifikovaný“ vyjadřuje, že původ jevu z dostupných
              údajů nebyl určen.
            </p>
          </section>
        </div>
        <button onClick={guide}>Průvodce archivem a slovníček</button>
      </details>
      <div className="deep-title">
        <div>
          <h1>Hloubková analýza</h1>
          <p>
            Badatelské otázky s výkladem, počty, klíčovými případy a doslovnými
            doklady s odkazem na stranu pramene.
          </p>
        </div>
        <div className="deep-actions">
          <button
            onClick={() =>
              setSaved(
                saved.length === cards.length ? [] : cards.map((c) => c.id),
              )
            }
          >
            {saved.length === cards.length
              ? "Zrušit výběr"
              : "Vybrat všechny otázky"}
          </button>
          <button
            className="primary"
            disabled={!saved.length}
            aria-haspopup="dialog"
            onClick={() => {
              reportDialog.current?.showModal();
              setReport("preparing");
            }}
          >
            Sestavit zprávu (PDF) · {saved.length}
          </button>
        </div>
      </div>
      <div className="deep-topics" role="group" aria-label="Okruhy otázek">
        {Object.entries(topics).map(([id, label]) => (
          <button
            key={id}
            aria-pressed={topic === id}
            onClick={() => {
              setTopic(id);
              if (id !== "vse" && active.ok !== id) {
                setCopied("");
                select(cards.find((card) => card.ok === id)!.id);
              }
            }}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="deep-layout">
        <aside aria-label="Badatelské otázky" className="deep-questions">
          {(list.some((card) => card.id === active.id) ? list : cards).map(
            (card) => (
              <button
                key={card.id}
                aria-pressed={card.id === active.id}
                onClick={() => open(card.id)}
              >
                <small>
                  {topics[card.ok]}
                  {saved.includes(card.id) ? " · ve zprávě" : ""}
                </small>
                <strong>{card.q}</strong>
                <span>{fill(card.teaser)}</span>
              </button>
            ),
          )}
        </aside>
        {answer(active, "screen")}
      </div>
      <dialog
        ref={reportDialog}
        className="deep-report-dialog"
        aria-labelledby="deep-report-title"
        aria-describedby="deep-report-status"
        onClose={() => setReport("closed")}
      >
        <h2 id="deep-report-title">Badatelská zpráva</h2>
        <p id="deep-report-status" role="status">
          {report === "ready"
            ? `Zpráva je připravená: ${chosen.length} kapitol a ${sources.size} citovaných pramenů. V dialogu tisku zvolte „Uložit jako PDF“.`
            : "Připravuji zprávu z vybraných otázek…"}
        </p>
        <div className="deep-actions">
          <button onClick={() => reportDialog.current?.close()}>Zavřít</button>
          <button
            className="primary"
            disabled={report !== "ready"}
            onClick={() => window.print()}
          >
            Tisk / uložit jako PDF
          </button>
        </div>
      </dialog>
      {report === "ready" && printReport()}
    </div>
  );
}
