import type { StyleSpecification } from "maplibre-gl";

export async function loadMap() {
  const lib = await import("maplibre-gl");
  lib.setWorkerUrl(new URL("/maplibre-worker.js", window.location.origin).href);
  return lib;
}
export function darkStyle(_previous: unknown, style: StyleSpecification) {
  for (const layer of style.layers) {
    if (layer.type === "background")
      layer.paint = { ...layer.paint, "background-color": "#425874" };
    if (layer.type === "fill") {
      const fill =
        layer.id === "water"
          ? "#081a30"
          : /glacier|ice_shelf/.test(layer.id)
            ? "#647e97"
            : /wood|park/.test(layer.id)
              ? "#285450"
              : "#354961";
      layer.paint = { ...layer.paint, "fill-color": fill };
    }
    if (layer.type === "line" && layer.id.startsWith("boundary"))
      layer.paint = {
        ...layer.paint,
        "line-color": layer.id.includes("country") ? "#96b6d2" : "#6889a8",
        "line-opacity": 0.92,
      };
    if (layer.type === "symbol" && layer.layout?.["text-field"])
      layer.paint = {
        ...layer.paint,
        "text-color": "#edf6ff",
        "text-halo-color": "#102238",
        "text-halo-width": 1.5,
      };
  }
  return style;
}
