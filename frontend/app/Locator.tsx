import { loadMap, darkStyle } from "./mapStyle";
import React, { useEffect, useRef, useState } from "react";
import { countryCentres } from "./geo";
export default function Locator({ country, en }: any) {
  const box = useRef<HTMLDivElement>(null),
    [show, S] = useState(false),
    [error, E] = useState(false);
  const center = countryCentres[country];
  useEffect(() => {
    if (!show || !center) return;
    let alive = true,
      map;
    E(false);
    loadMap()
      .then(({ Map, Marker, NavigationControl }) => {
        if (!alive) return;
        const pos: [number, number] = [center[1], center[0]];
        map = new Map({
          container: box.current,
          transformStyle: darkStyle,
          center: pos,
          style: "https://tiles.openfreemap.org/styles/dark",
          zoom: 2,
          scrollZoom: false,
        });
        new Marker({ color: "#38bdf8" }).setLngLat(pos).addTo(map);
        map.addControl(new NavigationControl());
        map.on("error", () => {
          if (alive && !map.isStyleLoaded()) E(true);
        });
        map.once("idle", () => {
          if (alive) E(false);
        });
      })
      .catch(() => E(true));
    return () => {
      alive = false;
      map?.remove();
    };
  }, [show, country]);
  if (!center) return null;
  return (
    <div>
      <button onClick={() => S(!show)} aria-expanded={show}>
        {en ? "Country overview" : "Orientační mapa země"} · {country}{" "}
        {show ? "−" : "+"}
      </button>
      {show && (
        <>
          <small>
            {" "}
            {en
              ? "Country centre only"
              : "Pouze střed země, přesná poloha není ověřená."}
          </small>
          <div style={{ height: 210 }} ref={box} />
          {error && "Mapa není dostupná"}
        </>
      )}
    </div>
  );
}
