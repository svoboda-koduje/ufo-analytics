import React, { useEffect, useRef, useState } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import { base, key, fold, read } from "./data";
export const prose = (u: any) =>
  u.parts
    .map((p) =>
      [
        p.summary_cs,
        p.translation_cs,
        p.context_cs,
        p.observations_cs,
        p.limitations_cs,
      ]
        .flat()
        .filter((x) => typeof x === "string")
        .join("\n\n"),
    )
    .join("\n");
function highlight(t: string, q: string) {
  if (!q) return t;
  const a = fold(t),
    b = fold(q);
  if (!b) return t;
  let pos = 0,
    idx;
  const many = [];
  while ((idx = a.indexOf(b, pos)) !== -1) {
    many.push(
      t.slice(pos, idx),
      <mark key={idx}>{t.slice(idx, idx + b.length)}</mark>,
    );
    pos = idx + b.length;
  }
  return [...many, t.slice(pos)];
}
export default function Reader({ a, s, set, r }: any) {
  const n = a.units,
    page = Math.min(n, Math.max(1, Math.trunc(Number(s.page)) || 1)),
    block = Math.floor((page - 1) / 10);
  const [data, load] = useState<any[]>([]),
    [hits, found] = useState<number[]>([]),
    [hide, toggle] = useState(false),
    [busy, wait] = useState(false),
    [err, error] = useState(false);
  const parent = useRef<HTMLDivElement>(null);
  const get = (i) => read(a.sha256 + "-" + i);
  const visible = data
    .map((u, i) => ({ u, i }))
    .filter(
      ({ u }) =>
        !hide ||
        u.parts.some(
          (p) =>
            p.translation_cs?.trim() && p.translation_status === "translated",
        ),
    );
  const v = useVirtualizer({
    count: visible.length,
    getScrollElement: () => parent.current,
    estimateSize: () => 460,
    overscan: 2,
  });
  useEffect(() => {
    let ok = true;
    load([]);
    error(false);
    get(block)
      .then((d) => ok && load(d))
      .catch(() => ok && error(true));
    return () => {
      ok = false;
    };
  }, [block]);
  useEffect(() => {
    const i = visible.findIndex((x) => x.i === page - 1 - block * 10);
    if (i >= 0) v.scrollToIndex(i, { align: "start" });
  }, [page, data, hide]);
  const blocks = Array.from({ length: Math.ceil(n / 10) }, (_, i) => i);
  useEffect(() => {
    let ok = true;
    found([]);
    wait(!!s.find);
    const timer = setTimeout(async () => {
      if (!s.find) return;
      try {
        const result = [];
        if (base) {
          const response = await fetch(base + "/rest/v1/rpc/archive_hits", {
            method: "POST",
            headers: { apikey: key!, "Content-Type": "application/json" },
            body: JSON.stringify({ asset: a.sha256, term: s.find }),
          });
          if (!response.ok) throw Error();
          for (const [p, n] of await response.json()) {
            for (let j = 0; j < n; j++) result.push(p);
          }
        } else
          for (const b of blocks) {
            if (!ok) return;
            const d = await get(b);
            d.forEach((u, i) => {
              for (
                let j = 1;
                j < fold(prose(u)).split(fold(s.find)).length;
                j++
              )
                result.push(b * 10 + i + 1);
            });
          }
        if (ok) {
          found(result);
          if (result.length && !s.hit && !result.includes(page))
            set({ page: result[0], hit: 0 });
        }
      } catch {
        if (ok) error(true);
      } finally {
        if (ok) wait(false);
      }
    }, 450);
    return () => {
      ok = false;
      clearTimeout(timer);
    };
  }, [s.find]);
  const go = (p) => set({ page: Math.max(1, Math.min(n, p)) }),
    hit = Number(s.hit) || 0;
  const step = (i) => {
    const h = (hit + i + hits.length) % hits.length;
    set({ hit: h, page: hits[h] });
  };
  useEffect(() => {
    if (!hits.length || hits[hit] !== page || !data.length) return;
    const t = setTimeout(() => {
      const el = parent.current?.querySelector(
        '[data-index="' +
          visible.findIndex((x) => x.i === page - 1 - block * 10) +
          '"]',
      );
      el?.querySelectorAll("mark")[
        hits.slice(0, hit).filter((p) => p === page).length
      ]?.scrollIntoView({ block: "center" });
    }, 200);
    return () => clearTimeout(t);
  }, [hit, data, hits, page]);
  return (
    <>
      <div className="reader-tools">
        <div className="row wrap">
          <input
            maxLength={250}
            placeholder="Hledat v rozboru"
            value={s.find || ""}
            onChange={(e) => set({ find: e.target.value, hit: 0 })}
          />
          {busy ? (
            "…"
          ) : hits.length ? (
            <>
              <button onClick={() => step(-1)}>↑</button>
              {hit + 1}/{hits.length}
              <button onClick={() => step(1)}>↓</button>
            </>
          ) : (
            "0"
          )}
          <button onClick={() => go(page - 1)}>←</button>
          <input
            aria-label="Strana"
            type="number"
            value={page}
            onChange={(e) => go(+e.target.value)}
          />{" "}
          / {n}
          <button onClick={() => go(page + 1)}>→</button>
          <label>
            <input
              type="checkbox"
              checked={hide}
              onChange={() => toggle(!hide)}
            />{" "}
            Jen čitelné
          </label>
        </div>
        <div className="row">
          {blocks.map((b) => (
            <button
              key={b}
              aria-pressed={block === b}
              onClick={() => go(b * 10 + 1)}
            >
              {hits.some((h) => Math.floor((h - 1) / 10) === b) && "● "}
              {b * 10 + 1}–{Math.min(n, b * 10 + 10)}
            </button>
          ))}
        </div>
      </div>
      {err ? (
        "Chyba načtení rozboru"
      ) : !data.length ? (
        <div className="skeleton" />
      ) : !visible.length ? (
        "Žádná čitelná strana v bloku"
      ) : null}
      <div ref={parent} style={{ height: "52dvh", overflow: "auto" }}>
        <div style={{ height: v.getTotalSize(), position: "relative" }}>
          {v.getVirtualItems().map((x) => {
            const { u, i } = visible[x.index],
              p = block * 10 + i + 1;
            return (
              <article
                ref={v.measureElement}
                data-index={x.index}
                key={u.unit_key}
                style={{
                  position: "absolute",
                  top: 0,
                  width: "100%",
                  transform: "translateY(" + x.start + "px)",
                }}
              >
                <b>
                  {u.unit_key} ·{" "}
                  {u.parts.every((t) => t.translation_status === "translated")
                    ? "Přeloženo"
                    : "Omezená čitelnost"}
                </b>{" "}
                {r.download_url && r.document_type === "PDF" && (
                  <a href={r.download_url + "#page=" + p} target="_blank">
                    Originál ↗
                  </a>
                )}
                <p>{highlight(prose(u), s.find)}</p>
              </article>
            );
          })}
        </div>
      </div>
    </>
  );
}
