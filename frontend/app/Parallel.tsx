import React, { useEffect, useRef, useState } from "react";
export function Parallel({ eng, cs, lock }: any) {
  const panes = useRef<Array<HTMLDivElement | null>>([]),
    sync = useRef<number | null>(null);
  const [narrow, set] = useState(false);
  useEffect(() => {
    const q = matchMedia("(max-width:899px)"),
      update = () => set(q.matches);
    update();
    q.addEventListener("change", update);
    return () => q.removeEventListener("change", update);
  }, []);
  const texts = [eng, cs].map((t) => t.split(/\n\s*\n/));
  const para = (i, j) => (
    <p key={i + "-" + j} data-anchor={i} lang={j ? "cs" : "en"}>
      <b>
        {j ? "CZ · Překlad" : "EN · Original"}　§ {i + 1}
      </b>
      <br />
      {texts[j][i] || "—"}
    </p>
  );
  if (narrow)
    return (
      <>
        {Array.from(
          { length: Math.max(...texts.map((t) => t.length)) },
          (_, i) => (
            <article key={i}>
              {para(i, 0)}
              {para(i, 1)}
            </article>
          ),
        )}
      </>
    );
  function follow(j: number) {
    const src = panes.current[j],
      dest = panes.current[1 - j];
    if (!lock || !src || !dest || sync.current === j) return;
    const y = src.scrollTop;
    const a =
      Array.from(src.querySelectorAll("p"))
        .reverse()
        .find((p) => p.offsetTop <= y + 2) || src.querySelector("p");
    if (!a) return;
    const target = dest.querySelector<HTMLElement>(
      '[data-anchor="' + a.dataset.anchor + '"]',
    );
    if (!target) return;
    sync.current = 1 - j;
    dest.scrollTop =
      target.offsetTop +
      (Math.max(0, y - a.offsetTop) / a.offsetHeight) * target.offsetHeight;
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        sync.current = null;
      }),
    );
  }
  return (
    <div className="parallel">
      {texts.map((t, j) => (
        <div
          key={j}
          tabIndex={0}
          style={{ height: "52dvh", overflow: "auto", position: "relative" }}
          ref={(e) => {
            panes.current[j] = e;
          }}
          onScroll={() => follow(j)}
        >
          {t.map((_, i) => para(i, j))}
        </div>
      ))}
    </div>
  );
}
export function Photo({ x }: any) {
  const ref = useRef<HTMLDialogElement>(null),
    [zoom, Z] = useState(1);
  return (
    <>
      <button onClick={() => ref.current.showModal()}>
        <img width="220" src={x.thumbnail_url} alt={x.title} />
      </button>
      <dialog ref={ref} style={{ maxWidth: "95vw" }}>
        <div className="row">
          <button onClick={() => ref.current.close()}>Zavřít</button>
          <button onClick={() => Z(Math.max(1, zoom - 1))}>−</button>
          {zoom}×<button onClick={() => Z(Math.min(5, zoom + 1))}>+</button>
        </div>
        <div style={{ overflow: "auto", width: "80vw", height: "70vh" }}>
          <img
            style={{ width: zoom * 100 + "%" }}
            src={x.thumbnail_url}
            alt={x.title}
          />
        </div>
      </dialog>
    </>
  );
}
