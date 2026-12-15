import React from "react";
export default function Guide({ en }: any) {
  const tr = (a, b) => (en ? b : a);
  const flow = [
    "war.gov/UFO",
    tr("Překlad katalogu", "Translation"),
    tr("Rozbor AI", "AI analysis"),
    tr("Vaše ověření", "Verify source"),
  ];
  const tips = [
    [
      tr("Rok 2008", "Year 2008"),
      tr(
        "Studie může popisovat pozorování z roku 1952. Změňte význam data.",
        "A 2008 study may describe a 1952 observation. Change the date filter.",
      ),
    ],
    [
      "14:00",
      tr(
        "Čas ve zdroji zůstává v původním pásmu. Filtr přes půlnoc může začínat ve 22:00 a končit ve 2:00.",
        "Times retain their source timezone. Use 22:00 to 02:00 for an overnight interval.",
      ),
    ],
    [
      tr("Jeden spis", "One file"),
      tr(
        "Může zahrnovat více pozorování. Ověřte rok i místo v rozboru jednotlivých stran.",
        "A file can contain multiple events. Verify dates and locations on individual pages.",
      ),
    ],
  ];
  return (
    <div className="guide">
      <h2>{tr("Jak bádat", "Research guide")}</h2>
      <h3>
        01 · {tr("Od originálu k ověření", "From source to verification")}
      </h3>
      <svg viewBox="0 0 532 74" role="img" aria-label={flow.join(" → ")}>
        {flow.map((v, i) => (
          <g key={v} transform={"translate(" + i * 136 + " 10)"}>
            <rect
              width="119"
              height="48"
              rx="8"
              fill="var(--raised)"
              stroke="var(--accent)"
            />
            <text
              x="60"
              y="29"
              textAnchor="middle"
              fill="currentColor"
              fontSize="12"
            >
              {v}
            </text>
            {i < 3 && (
              <path
                d="M120 24h13l-6-5m6 5-6 5"
                stroke="currentColor"
                fill="none"
              />
            )}
          </g>
        ))}
      </svg>
      {tr(
        "Archiv hostuje překlady a strojové rozbory. Originální média zůstávají u vydavatele.",
        "The archive hosts translations and AI readings. Original media remain with the publisher.",
      )}
      <h3>02 · {tr("Jak číst kartu", "Reading the card")}</h3>
      <article>
        <code>① R06 · PDF　　② war.gov ↗</code>
        <h3>DOW-UAP-D102 · Tremonton, Utah</h3>
        <p className="official">
          ③{" "}
          {tr(
            "Komentář AARO je stanovisko vydavatele. V záložce Rozbor najdete samostatné strojové čtení.",
            "AARO comments represent the publisher. See Analysis for separate AI readings.",
          )}
        </p>
        <code>④ {tr("Související spis", "Related file")} → DOW-UAP-PR159</code>
      </article>
      <ol>
        {[
          tr("Várka a formát", "Release and format"),
          tr("Přímý odkaz na originál", "Original record"),
          tr("Původ tvrzení", "Attribution"),
          tr("Propojené materiály", "Related material"),
        ].map((t) => (
          <li key={t}>{t}</li>
        ))}
      </ol>
      <h3>03 · {tr("Jak zpřesnit výběr", "Refine results")}</h3>
      {tips.map(([a, b]) => (
        <p key={a}>
          <b>{a} → </b>
          {b}
        </p>
      ))}
      <h3>04 · {tr("Slovníček", "Glossary")}</h3>
      <dl>
        {Object.entries({
          UAP: tr(
            "Neidentifikované anomální jevy",
            "Unidentified anomalous phenomena",
          ),
          AARO: "All-domain Anomaly Resolution Office",
          AAWSAP: "Advanced Aerospace Weapon System Applications Program",
          DIRD: "Defense Intelligence Reference Document",
          PURSUE: tr("Program zveřejňování spisů", "Records release program"),
          "DoW / DoD": tr(
            "Ministerstvo války / obrany USA",
            "Department of War / Defense",
          ),
          "Blue Book": tr(
            "Projekt Modrá kniha, vyšetřování USAF",
            "USAF investigation project",
          ),
          Release: tr("Várka zveřejněných spisů", "Batch of published records"),
        }).map(([k, v]) => (
          <React.Fragment key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </React.Fragment>
        ))}
      </dl>
    </div>
  );
}
export function Cover({ y }: any) {
  return (
    <div className="cover">
      <svg
        width="66"
        height="66"
        viewBox="0 0 64 64"
        aria-hidden="true"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinejoin="round"
      >
        {y.type === "PDF" ? (
          <path d="M14 5h24l12 12v42H14zM38 5v13h12M21 27h22M21 34h22M21 41h15M21 50h10" />
        ) : y.type === "IMG" ? (
          <>
            <rect x="5" y="10" width="54" height="44" rx="4" />
            <circle cx="21" cy="24" r="5" />
            <path d="M5 47l16-12 9 6 13-16 16 22" />
          </>
        ) : y.type === "VID" ? (
          <path d="M4 12h56v40H4zM4 20h56M4 44h56M13 12v8m10-8v8m10-8v8m10-8v8m10-8v8M13 44v8m10-8v8m10-8v8m10-8v8m10-8v8" />
        ) : (
          <path d="M13 25v14h10l13 11V14L23 25zM43 23q9 9 0 18M49 15q18 17 0 34" />
        )}
      </svg>
      <code>{y.code.slice(0, 30)}</code>
    </div>
  );
}
