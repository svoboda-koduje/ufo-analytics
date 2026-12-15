export const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
export const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
export const fold = (v: any) =>
  String(v ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
export async function read(k: string) {
  const r = await fetch(
    base
      ? base +
          "/rest/v1/archive_chunks?select=payload&name=eq." +
          encodeURIComponent(k)
      : "/archive/" + k + ".json",
    base ? { headers: { apikey: key! } } : {},
  );
  if (!r.ok) throw Error("HTTP " + r.status);
  const j = await r.json();
  return base ? j[0].payload : j;
}
export const kinds = {
  pozorovani: "Pozorování",
  vyzkum: "Výzkum",
  administrativa: "Administrativa",
  historie: "Historie",
  jine: "Jiné",
};
export const types = ["PDF", "VID", "IMG", "AUD"];
export const palette = ["#56B4E9", "#E69F00", "#2DD4BF", "#CC79A7", "#D55E00"];
