"use client";

import { useEffect, useRef, useState } from "react";
import questions from "./analysis-cards.json";

const topics = {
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
const labels = {
  gov: "Vládní pramen / katalog",
  ctx: "Kontext mimo archiv",
  future: "Otevřená otázka",
};
const media = {
  PDF: "PDF dokumenty",
  VID: "Videozáznamy",
  IMG: "Snímky",
  AUD: "Zvukové záznamy",
};
const fmt = new Intl.NumberFormat("cs");
type ArchiveRow = {
  id: string;
  type: string;
  title: string;
  release: string;
  agency: string;
  count: number;
};
type Question = (typeof questions)[number];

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
  const active = questions.find((card) => card.id === question) || questions[0];
  const releases = Array.from(new Set(rows.map((row) => row.release))).sort();
  const latest = releases.at(-1);
  const counts = Object.keys(media).map((type) => ({
    label: media[type],
    value: rows.filter((row) => row.type === type).length,
  }));
  const indexedPages = rows
    .filter((row) => row.type === "PDF")
    .reduce((n, row) => n + (row.count || 0), 0);
  const list = questions.filter((card) => topic === "vse" || card.ok === topic);
  const catalog = new Map(rows.map((row) => [row.id, row]));
  const open = (id: string) => {
    const card = questions.find((item) => item.id === id);
    if (topic !== "vse" && card?.ok !== topic) setTopic("vse");
    setCopied("");
    select(id);
  };
  const toggleSave = (id: string) =>
    setSaved((all) =>
      all.includes(id) ? all.filter((x) => x !== id) : [...all, id],
    );

  function answer(card: Question, actions: boolean) {
    const newest = card.id === "novinky";
    const overview = card.id === "pocet";
    const values = overview
      ? counts
      : newest
        ? releases.map((release) => ({
            label: "Release " + release,
            value: rows.filter((row) => row.release === release).length,
          }))
        : card.rows.map((row) => ({
            label: row.label,
            value: "v" in row ? row.v : null,
          }));
    const max = Math.max(1, ...values.map((row) => row.value || 0));
    const metrics = card.kpis.map(([value, name], i) => {
      if (overview && i === 0)
        value = rows.length ? fmt.format(rows.length) : null;
      if (card.id === "svedci" && i < 2)
        value = rows.length ? fmt.format(counts[i + 1].value) : null;
      if (newest && i < 2) {
        value = rows.length
          ? fmt.format(
              i === 0
                ? rows.filter((row) => row.release === latest).length
                : releases.length,
            )
          : null;
        if (i === 0) name = "spisů v nejnovější várce";
      }
      if (card.id === "inst" && i < 2 && rows.length)
        value = fmt.format(
          i === 0
            ? new Set(rows.map((row) => row.agency).filter(Boolean)).size
            : releases.length,
        );
      return { value, name };
    });
    const filter = newest ? (latest ? "?release=" + latest : "") : card.filter;
    return (
      <article className="deep-answer" key={card.id}>
        <div className="deep-answer-head">
          <div>
            <small>{topics[card.ok]}</small>
            <h2>{card.q}</h2>
          </div>
          {actions && (
            <div className="deep-actions">
              {filter && <a href={"/" + filter}>Otevřít v Badatelně →</a>}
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
        {actions && copied && <p role="status">{copied}</p>}
        <div className="deep-statements">
          {card.stmts.map(([kind, text]) => (
            <div key={text}>
              <strong className={"deep-source " + kind}>{labels[kind]}</strong>
              <p>{text}</p>
            </div>
          ))}
        </div>
        <div className="deep-metrics">
          {metrics.map(({ value, name }) => (
            <div key={name}>
              <b>{value ?? "—"}</b>
              <span>
                {name}
                {value == null ? " · nezjištěno" : ""}
              </span>
            </div>
          ))}
        </div>
        {values.length > 0 && (
          <section className="deep-chart">
            <h3>{card.chart}</h3>
            {values.some((row) => row.value != null) ? (
              values.map(({ label, value }) => (
                <div className="deep-bar" key={label}>
                  <span>{label}</span>
                  <progress max={max} value={value ?? 0} aria-label={label} />
                  <b>{value == null ? "—" : fmt.format(value)}</b>
                </div>
              ))
            ) : (
              <p>Pro tento graf zatím chybí vyhodnocené údaje.</p>
            )}
          </section>
        )}
        <aside className="deep-limits">
          <strong>Limity a nejistoty</strong>
          <p>{card.limits}</p>
        </aside>
        {card.src.length > 0 && (
          <section>
            <h3>Podklady v archivu</h3>
            <ul className="deep-references">
              {card.src.map(([id, title, evidence]) => {
                const row = catalog.get(id);
                const link =
                  "/?" +
                  new URLSearchParams({
                    view: "split",
                    doc: id,
                    tab: row?.count ? "analysis" : "overview",
                  });
                return (
                  <li key={id}>
                    <a href={link}>{row?.title || title} →</a>
                    <span>{evidence}</span>
                  </li>
                );
              })}
            </ul>
          </section>
        )}
        {actions && (
          <div className="deep-related">
            <strong>Navazující otázky</strong>
            {card.rel.map((id) => (
              <button key={id} onClick={() => open(id)}>
                {questions.find((item) => item.id === id)?.q}
              </button>
            ))}
          </div>
        )}
      </article>
    );
  }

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
              {counts.map(({ label, value }) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{rows.length ? fmt.format(value) : "—"}</dd>
                </div>
              ))}
            </dl>
            <p>
              {rows.length ? (
                <>
                  {fmt.format(rows.length)} spisů v {releases.length} várkách.
                  Zpracováno {fmt.format(indexedPages)} stran PDF.
                </>
              ) : (
                "Načítám rozsah katalogu…"
              )}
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
            Badatelské otázky, ověřitelné podklady a otevřené body pro další
            výzkum.
          </p>
        </div>
        <button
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
      <div className="deep-topics" role="group" aria-label="Okruhy otázek">
        {Object.entries(topics).map(([id, label]) => (
          <button
            key={id}
            aria-pressed={topic === id}
            onClick={() => {
              setTopic(id);
              if (id !== "vse" && active.ok !== id) {
                setCopied("");
                select(questions.find((card) => card.ok === id)!.id);
              }
            }}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="deep-layout">
        <aside aria-label="Badatelské otázky" className="deep-questions">
          {(list.some((card) => card.id === active.id) ? list : questions).map(
            (card) => (
              <button
                key={card.id}
                aria-pressed={card.id === active.id}
                onClick={() => open(card.id)}
              >
                <small>{topics[card.ok]}</small>
                <strong>{card.q}</strong>
                <span>
                  {card.id === "novinky" && latest
                    ? "Release " + latest
                    : card.teaser}
                </span>
              </button>
            ),
          )}
        </aside>
        {answer(active, true)}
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
            ? `Zpráva je připravená. Počet zahrnutých otázek: ${saved.length}. V dialogu tisku zvolte „Uložit jako PDF“.`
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
      {report === "ready" && (
        <div className="deep-report">
          <h2>Badatelská zpráva · UAP</h2>
          {saved.map((id) =>
            answer(
              questions.find((card) => card.id === id)!,
              false,
            ),
          )}
        </div>
      )}
    </div>
  );
}
