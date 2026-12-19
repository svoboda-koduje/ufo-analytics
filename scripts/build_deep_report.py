"""Sestaví souhrnná data pro Hloubkovou analýzu a badatelskou PDF zprávu.

Vstupy (vše už je v repozitáři, žádná placená API volání):
  frontend/app/source_catalog.json   – katalog spisů s českými popisy a stránkovými událostmi
  legacy/research/*.json             – stránkové rozbory a souhrny spisů (dossier)

Výstup:
  frontend/app/deep-report.json      – spočtené ukazatele, rozložení, příklady s odkazy na strany

Klasifikace je slovníková (regulární výrazy nad českými texty strojového rozboru).
Každé číslo se počítá dvakrát: kolik spisů téma zmiňuje a kolik stránkových
záznamů pozorování ho obsahuje. U každého ukazatele se ukládají doslovné
příklady s číslem strany, aby šlo každé tvrzení ověřit v Badatelně.

Spuštění:  python scripts/build_deep_report.py
"""

from __future__ import annotations

import collections
import datetime as dt
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CATALOG = ROOT / "frontend" / "app" / "source_catalog.json"
LEGACY = ROOT / "legacy"
OUT = ROOT / "frontend" / "app" / "deep-report.json"
CARDS = ROOT / "frontend" / "app" / "analysis-cards.json"

EXAMPLES = 6  # doslovných příkladů na kategorii
FLAGS = re.IGNORECASE | re.UNICODE


def rx(pattern: str) -> re.Pattern:
    return re.compile(pattern, FLAGS)


# --------------------------------------------------------------------------
# Slovníky kategorií. Pořadí určuje pořadí v grafu.
# --------------------------------------------------------------------------
SHAPES = [
    ("disk", "Disk / talíř", r"\b(disk(y|u|ů|em|ům|ov\w*)?|talíř\w*)\b"),
    ("koule", "Koule / sféra", r"\b(koul(e|i|í|ích|emi)|sfér\w*|kulov\w+ (objekt|tvar|těles)\w*)\b"),
    ("svetlo", "Světlo / světelný bod", r"\b(světeln\w+ (bod|zdroj|objekt|skvrn)\w*|světl(o|a|em|y)\b|svítící\w*|zářící\w*)"),
    ("ohniva", "Ohnivá koule / bolid", r"\b(ohniv\w+ (koul|objekt)\w*|bolid\w*|zelen\w+ ohniv\w*)"),
    ("valec", "Válec / doutník / tic-tac", r"\b(doutník\w*|válc\w*|válec|válcovit\w*|cigar\w*|tic.?tac\w*)\b"),
    ("trojuhelnik", "Trojúhelník / bumerang", r"\b(trojúhel\w*|bumerang\w*|chevron\w*)"),
    ("oval", "Ovál / elipsa / vejce", r"\b(ovál\w*|elips\w*|vejčit\w*|tvaru vejce)"),
    ("hranaty", "Hranatý / krychle", r"\b(krychl\w*|obdélník\w*|hranat\w*|čtvercov\w*)"),
]

WITNESSES = [
    ("pilot", "Pilot / posádka letadla či kosmické lodi", r"\b(pilot\w*|kopilot\w*|posádk\w*|navigátor\w*|letc\w+)\b"),
    ("vojak", "Vojenský personál", r"\b(voják\w*|vojác\w*|vojín\w*|důstojník\w*|seržant\w*|poručík\w*|plukovník\w*|desátník\w*|námořník\w*|příslušní\w+ (letectva|armády|námořnictva)|vojensk\w+ (personál|hlídk|stráž)\w*)"),
    ("atc", "Řízení letového provozu / radarový operátor", r"(řídící\w* letového provozu|řídicí\w* věž\w*|letov\w+ věž\w*|dispečer\w*|operátor\w* radaru|radarov\w+ operátor\w*)"),
    ("policie", "Policie", r"\b(polic\w+|šerif\w*|strážník\w*)"),
    ("vedec", "Vědec / astronom / meteorolog", r"\b(astronom(ové|a|em|ovi|ů|y|ka)?|vědc\w*|vědec|vědk\w*|meteorolog(ové|a|em|ovi|ů|y)?|fyzik(ové|a|em|ovi|ů|y)?|profesor\w*)\b"),
    ("civil", "Civilista", r"\b(civilist\w*|farmář\w*|obyvatel\w*|občan\w*|svědkyn\w*|hospodyn\w*|student\w*|řidič\w*|soused\w*)"),
]

SENSORS = [
    ("radar", "Radar", r"\bradar\w*"),
    ("foto", "Fotografie", r"\b(fotograf\w*|fotk\w*|snímk\w*|snímek|negativ\w*)"),
    ("film", "Film / video / kamera", r"\b(film\w*|video\w*|kamer\w*|natoč\w*)"),
    ("ir", "Infračervený senzor (IR/FLIR)", r"(infračerven\w*|\bFLIR\b|termovizn\w*|\bIR\b)"),
    ("opt", "Dalekohled / teodolit", r"\b(dalekohled\w*|teodolit\w*|triedr\w*|binokul\w*)"),
]

BEHAVIOR = [
    ("zrychleni", "Náhlé zrychlení / ostré obraty", r"(\bzrychl\w*|\bprudce (změnil|zatočil|odletěl|stoupal|vystoupal)\w*|ostr\w+ (obrat|zatáč)\w*|pravém úhlu|pravoúhl\w*|náhle (zmizel|odletěl|zrychlil|vystoupal|změnil)\w*)"),
    ("rychlost", "Vysoká rychlost", r"((obrovsk|vysok|mimořádn|neuvěřiteln|velk)\w+ rychlost\w*|nadzvukov\w*)"),
    ("vznaseni", "Vznášení / nehybnost", r"(\bvznáš\w*|\bnehybn\w*|visel\w*|stál\w* na místě|zůstal\w* na místě|bez pohybu)"),
    ("ticho", "Bez zvuku", r"(bezhlučn\w*|bez (jakéhokoli |jakéhokoliv )?zvuku|nevydával\w* (žádný )?zvuk|žádný zvuk|neslyšel\w* (žádný )?zvuk|zcela tich\w*)"),
    ("voda", "Vztah k vodní hladině", r"(pod (vodní )?hladin\w*|ponořil\w*|vynořil\w*|pod vodou|z vody|do vody|do moře|z moře)"),
    ("em", "Elektromagnetické účinky", r"(\brušení|\bvýpad\w* (proudu|elektřin|spojení|rádi)\w*|motor\w* (se )?(zastavil|vypnul|zhasl)\w*|elektromagnetick\w*|selhal\w* (rádi|přístroj|elektronik)\w*)"),
    ("formace", "Formace / více objektů", r"\b(formac\w*|seskupen\w*|ve skupině|v řadě za sebou)"),
    ("barva", "Změna barvy / pulzování", r"((měnil|změnil|měnící)\w* barv\w*|pulzoval\w*|pulzující\w*|blikal\w*|blikající\w*)"),
]

FACILITIES = [
    ("zakladna", "Vojenská / letecká základna", r"(leteck\w+ základn\w*|základn\w* (letectva|námořnictva)|\bAFB\b|Air Force Base|vojensk\w+ (letišt|základn)\w*|námořn\w+ základn\w*)"),
    ("jaderne", "Jaderné zařízení / strategické zbraně", r"((jadern|atomov)\w* (zařízen|elektrár|zbra|hlavic|test|zkouš|výbuch|základn|objekt|laboratoř|komplex|střel|raket|ponork|bomb|arzenál|výzkum)\w*|Los Alamos|Hanford|Oak Ridge|Sandia|Savannah River|Rocky Flats|Malmstrom|Minot|Minuteman|\bICBM\b|mezikontinentáln\w*)"),
    ("zkusebni", "Zkušební prostor / střelnice", r"(zkušebn\w+ (prostor|polygon|střelnic|oblast|areál)\w*|raketov\w+ střelnic\w*|polygon\w*|White Sands|Bajkonur|Kapustin|Sary|Holloman|Nellis|Oblast 51|Area 51)"),
    ("more", "Moře / námořní plavidlo", r"(letadlov\w+ lo[dď]\w*|na moři|na volném moři|torpédoborc\w*|křižník\w*|ponork\w*|námořn\w+ plavidl\w*|(válečn|obchodn|nákladn|rybářsk)\w+ lo[dď]\w*|USS )"),
]

CONCLUSION = rx(
    r"(závěr\w*|vysvětlen\w*|identifikov\w+ jako|byl\w* (označen|vyhodnocen|klasifikován|určen)\w* jako|"
    r"pravděpodobně (šlo|se jednalo|byl|byla|bylo|jde)|nejspíše|nejpravděpodobněji|vyhodnocen\w*|"
    r"klasifikov\w*|považ\w+ za|připsán\w*|přisouz\w*)"
)
EXPLANATIONS = [
    ("balon", "Balon", r"(balon\w*|balón\w*)"),
    ("letadlo", "Letadlo", r"(letadl\w*|letoun\w*|tryskov\w*|dopravn\w+ let\w*)"),
    ("astro", "Astronomický jev (meteor, hvězda, planeta)", r"(meteor\w*|bolid\w*|hvězd\w*|planet\w*|Venuš\w*|Jupiter\w*|astronomick\w*)"),
    ("satelit", "Družice / raketa / návrat do atmosféry", r"(satelit\w*|družic\w*|Starlink\w*|raketov\w+ (stup|start)\w*|návrat\w* do atmosféry)"),
    ("dron", "Dron / bezpilotní prostředek", r"(dron\w*|bezpilotn\w*|\bUAS\b)"),
    ("ptaci", "Ptáci / hmyz", r"(ptá\w*|ptác\w*|hmyz\w*)"),
    ("optika", "Optický nebo atmosférický jev", r"(odraz\w*|optick\w+ (klam|jev|efekt)\w*|zrcadlen\w*|parhel\w*|inverz\w*|refrakc\w*|halo\b)"),
    ("podvrh", "Podvrh / mystifikace", r"(podvrh\w*|padělek|padělan\w*|mystifikac\w*|hoax\w*|žert\w*)"),
    ("nedostatek", "Nedostatek údajů", r"(nedostat\w+ (údaj|informac|dat)\w*|nedostatečn\w+ (údaj|informac|dat)\w*|nelze (určit|vyhodnotit|posoudit))"),
    ("nevysvetleno", "Zůstalo nevysvětleno", r"(zůstal\w* (neidentifikov|nevysvětlen|nevyřešen|nezjištěn)\w*|nevyřešen\w*|nebylo možné (vysvětlit|identifikovat|určit)|klasifikov\w+ jako (neznám|neidentifikov)\w*)"),
]

PROGRAMS = [
    ("sign", "Projekt Sign (1948)", r"(Projekt\w* Sign|Project Sign)\b"),
    ("grudge", "Projekt Grudge (1949–1951)", r"\bGrudge\b"),
    ("bluebook", "Projekt Modrá kniha (1952–1969)", r"(Modr\w+ knih\w*|Blue Book)"),
    ("robertson", "Robertsonův panel CIA (1953)", r"(Robertson\w*|poradn\w+ panel\w*)"),
    ("condon", "Condonova studie (1966–1968)", r"\bCondon\w*"),
    ("aawsap", "AAWSAP / BAASS (2008–2012)", r"\b(AAWSAP|BAASS|DIRD)\b"),
    ("aatip", "AATIP", r"\bAATIP\b"),
    ("uaptf", "UAP Task Force (2020–2022)", r"(\bUAPTF\b|UAP Task Force|pracovní\w* skupin\w* pro UAP)"),
    ("aaro", "AARO (od 2022)", r"\bAARO\b"),
]

REGIONS = [
    ("usa", "USA (pevnina)"),
    ("blizky_vychod", "Blízký východ / CENTCOM"),
    ("evropa", "Evropa"),
    ("sssr", "SSSR a postsovětský prostor"),
    ("asie", "Asie a Tichomoří"),
    ("afrika", "Afrika"),
    ("amerika", "Latinská Amerika a Kanada"),
    ("more", "Moře a oceány"),
    ("vesmir", "Vesmír (orbita, Měsíc)"),
]

REGION_RULES = [
    ("vesmir", r"(moon|měsíc|orbit|lunar|space|mars|apollo|gemini|mercury|iss\b|skylab)"),
    ("more", r"(ocean|oceán|sea\b|moře|gulf|záliv|strait|úžina|pacific|atlantic|mediterranean|arabian|yellow sea|east china)"),
    ("blizky_vychod", r"(centcom|middle east|iraq|irák|syria|sýrie|iran|írán|emir|arábie|saudi|kuwait|kuvajt|jordan|qatar|katar|bahrain|oman|yemen|jemen|afghan|afghán|djibouti|džibut|turkmen|persian)"),
    ("sssr", r"(sssr|soviet|sovět|russia|rusk|kazach|kazakh|azerbaij|ázerbájdž|baku|ukrajin|ukrain|georgia|gruzi)"),
    ("evropa", r"(europ|evrop|german|němec|hungar|maďar|budapest|budapešť|greece|řeck|sweden|švéd|netherland|nizozem|italy|itál|britain|británi|england|angli|france|franci|spain|španěl|norw|norsk|denmark|dánsk|poland|polsk|belgi|portugal|turkey|turec|scotland|skotsk|iceland|island)"),
    ("afrika", r"(africa|afrik|zimbabw|harare|egypt|libye|libya|maroc|morocc|algeri|niger|congo|kongo|keny|ethiop|somál|somal)"),
    ("asie", r"(japan|japon|china|čín|korea|kore|india|indi|nepal|nepál|ladak|sikkim|bhutan|bhútán|tibet|vietnam|thai|philippin|filipín|indonés|australi|papua|guam|okinawa|taiwan|tchaj|pakistan|pákistán)"),
    ("amerika", r"(mexi|brazil|brazíl|peru|chile|argentin|venezuel|colomb|kolumb|cuba|kub|puerto|portoriko|panam|canada|kanad|bolivi|ecuador|ekvádor|uruguay|paraguay|caribbean|karib)"),
    ("usa", r"(united states|spojené státy|usa\b|u\.s\.|washington|virginia|maryland|nevada|las vegas|california|kalifornie|texas|new mexico|nové mexiko|utah|arizona|colorado|florida|ohio|michigan|montana|alaska|aljaška|hawaii|havaj|new york|new jersey|pennsylvania|georgia|carolina|karolín|oregon|idaho|wyoming|dakota|nebraska|kansas|oklahoma|missouri|illinois|indiana|kentucky|tennessee|alabama|mississippi|louisiana|arkansas|iowa|minnesota|wisconsin|massachusetts|connecticut|maine|vermont|rhode|delaware|western|eastern|northeastern|southwestern|southeastern|midwest|northwest|d\.c\.)"),
]

MONTHS_CS = ["leden", "únor", "březen", "duben", "květen", "červen", "červenec", "srpen", "září", "říjen", "listopad", "prosinec"]


# --------------------------------------------------------------------------
def compile_set(items):
    return [(key, label, rx(pattern)) for key, label, pattern in items]


def page_num(unit: str | None) -> int | None:
    if unit and ":" in unit:
        tail = unit.split(":", 1)[1]
        if tail.isdigit():
            return int(tail)
    return None


def parse_catalog_year(record) -> int | None:
    years = [y for y in record.get("catalog_years") or [] if isinstance(y, int)]
    return min(years) if years else None


def parse_month(date_text: str) -> tuple[int, int] | None:
    """Vrátí (rok, měsíc) z katalogového data typu 7/2/52 nebo July 1952."""
    text = (date_text or "").strip()
    m = re.match(r"^(\d{1,2})/(\d{1,2})/(\d{2,4})$", text)
    if m:
        year = int(m.group(3))
        year += 1900 if year > 30 and year < 100 else (2000 if year < 100 else 0)
        return year, int(m.group(1))
    names = ["january", "february", "march", "april", "may", "june", "july", "august",
             "september", "october", "november", "december"]
    m = re.match(r"^([A-Za-z]+),?\s+(\d{4})", text)
    if m and m.group(1).lower() in names:
        return int(m.group(2)), names.index(m.group(1).lower()) + 1
    return None


def region_of(record) -> str | None:
    hay = " ".join(
        filter(None, [record.get("incident_location"), record["translation"].get("location_cs"),
                      record["translation"].get("country_cs")])
    ).lower()
    if not hay or hay.strip() in {"n/a", "various", "různé"}:
        return None
    for key, pattern in REGION_RULES:
        if re.search(pattern, hay, FLAGS):
            return key
    return None


def short(text: str, limit: int = 420) -> str:
    text = re.sub(r"\s+", " ", text or "").strip()
    if len(text) <= limit:
        return text
    cut = text[:limit]
    stop = max(cut.rfind(". "), cut.rfind("; "))
    return (cut[: stop + 1] if stop > limit * 0.5 else cut.rsplit(" ", 1)[0] + " …").strip()


def load_dossiers(records):
    dossiers = {}
    for rec in records:
        for analysis in rec.get("analyses") or []:
            path = LEGACY / analysis["url"].lstrip("/")
            if not path.exists():
                continue
            doc = json.loads(path.read_text(encoding="utf-8"))
            dossier = doc.get("dossier") or {}
            if dossier:
                dossiers[rec["source_id"]] = dossier
    return dossiers


# --------------------------------------------------------------------------
class Classifier:
    """Počítá zmínky kategorií v událostech a zjištěních a sbírá příklady."""

    def __init__(self, items, records, dossiers, sentence_filter: re.Pattern | None = None):
        self.items = compile_set(items)
        self.records = records
        self.dossiers = dossiers
        self.sentence_filter = sentence_filter

    def _texts(self, rec):
        """(text, jednotka, datum, zdroj) pro všechny české texty spisu."""
        for ev in rec.get("events") or []:
            yield ev.get("description_cs") or "", ev.get("source_unit"), ev.get("date_iso") or ev.get("year"), "event"
        yield rec["translation"].get("description_cs") or "", None, None, "catalog"
        dossier = self.dossiers.get(rec["source_id"])
        if dossier:
            for finding in dossier.get("findings") or []:
                units = finding.get("source_units") or []
                yield finding.get("text_cs") or "", units[0] if units else None, None, "finding"

    def _segments(self, text):
        if not self.sentence_filter:
            return [text]
        return [s for s in re.split(r"(?<=[.!?;])\s+", text) if self.sentence_filter.search(s)]

    def run(self, used_docs: set[str]):
        out = []
        for key, label, pattern in self.items:
            docs, mentions, findings, candidates = set(), 0, 0, []
            for rec in self.records:
                hit_here = False
                for text, unit, date, kind in self._texts(rec):
                    segments = [s for s in self._segments(text) if pattern.search(s)]
                    if not segments:
                        continue
                    hit_here = True
                    if kind == "event":
                        mentions += 1
                    elif kind == "finding":
                        findings += 1
                    seg = segments[0] if self.sentence_filter else text
                    candidates.append((rec, unit, date, seg, kind))
                if hit_here:
                    docs.add(rec["source_id"])
            examples = pick_examples(candidates, pattern)
            for ex in examples:
                used_docs.add(ex["doc"])
            out.append({
                "key": key, "label": label, "docs": len(docs), "mentions": mentions,
                "findings": findings, "examples": examples,
            })
        return out


def pick_examples(candidates, pattern):
    """Vybere čitelné, různorodé příklady: přednost mají datované, středně dlouhé a z různých spisů."""
    def score(c):
        rec, unit, date, text, kind = c
        length = len(text)
        s = 0
        s += 3 if date else 0
        s += 2 if 80 <= length <= 380 else 0
        s += 1 if kind == "event" else 0
        s += 1 if rec["translation"].get("category") == "pozorovani" else 0
        s -= 3 if re.search(r"(nečiteln|nelze přesn|bez dostatečně čiteln|začerněn)", text, FLAGS) else 0
        return -s
    chosen, seen_docs = [], set()
    for rec, unit, date, text, kind in sorted(candidates, key=score):
        if rec["source_id"] in seen_docs:
            continue
        seen_docs.add(rec["source_id"])
        chosen.append({
            "doc": rec["source_id"],
            "page": page_num(unit),
            "date": str(date) if date else None,
            "text": short(text),
            "kind": kind,
        })
        if len(chosen) >= EXAMPLES:
            break
    return chosen


# --------------------------------------------------------------------------
def build():
    records = json.loads(CATALOG.read_text(encoding="utf-8"))
    dossiers = load_dossiers(records)
    used_docs: set[str] = set()

    by_type = collections.Counter(r["document_type"] for r in records)
    releases = sorted({r["release"] for r in records})
    pdf_pages = sum((r["analyses"][0]["units"] if r["analyses"] else 0)
                    for r in records if r["document_type"] == "PDF")
    events = [(r, e) for r in records for e in r.get("events") or []]
    dated_events = [(r, e) for r, e in events if e.get("date_iso") or e.get("year")]
    observation_docs = [r for r in records if r["translation"].get("category") == "pozorovani"
                        or r["translation"].get("date_kind") == "pozorovani"]
    findings_total = sum(len(d.get("findings") or []) for d in dossiers.values())

    # ---------------- čas
    decade_docs = collections.Counter()
    for r in records:
        y = parse_catalog_year(r)
        decade_docs[(y // 10) * 10 if y else None] += 1
    year_events = collections.Counter()
    for r, e in dated_events:
        y = e.get("year") or (e.get("date_iso") or "")[:4]
        try:
            y = int(y)
        except (TypeError, ValueError):
            continue
        if 1900 <= y <= 2030:
            year_events[y] += 1
    decade_events = collections.Counter((y // 10) * 10 for y in year_events.elements())
    year_docs = collections.Counter()
    for r in records:
        y = parse_catalog_year(r)
        if y:
            year_docs[y] += 1

    months_1952 = collections.Counter()
    docs_1952 = collections.Counter()
    for r in records:
        pm = parse_month(r.get("incident_date"))
        if pm and pm[0] == 1952:
            docs_1952[pm[1]] += 1
    for r, e in dated_events:
        di = e.get("date_iso") or ""
        if di.startswith("1952-") and len(di) >= 7:
            months_1952[int(di[5:7])] += 1

    decades = sorted(k for k in set(decade_docs) | set(decade_events) if k is not None)
    time = {
        "decades": [{"label": f"{d}–{d + 9}", "docs": decade_docs.get(d, 0), "events": decade_events.get(d, 0)} for d in decades],
        "undatedDocs": decade_docs.get(None, 0),
        "datedEvents": len(dated_events),
        "peakYearsDocs": [{"year": y, "count": c} for y, c in year_docs.most_common(8)],
        "peakYearsEvents": [{"year": y, "count": c} for y, c in year_events.most_common(8)],
        "earliestYear": min(year_docs) if year_docs else None,
        "latestYear": max(year_docs) if year_docs else None,
        "months1952": [{"label": MONTHS_CS[m - 1], "docs": docs_1952.get(m, 0), "events": months_1952.get(m, 0)} for m in range(1, 13)],
        "exactDayDocs": sum(1 for r in records if re.match(r"^\d{1,2}/\d{1,2}/\d{2,4}$", (r.get("incident_date") or "").strip())),
    }

    # ---------------- místo
    region_counts = collections.Counter()
    region_examples = collections.defaultdict(list)
    for r in records:
        reg = region_of(r)
        region_counts[reg] += 1
        if reg and len(region_examples[reg]) < 4 and r["translation"].get("category") == "pozorovani":
            region_examples[reg].append(r["source_id"])
            used_docs.add(r["source_id"])
    countries = collections.Counter(r["translation"].get("country_cs") for r in records if r["translation"].get("country_cs"))
    place_cs = {
        "atlantic ocean": "Atlantský oceán",
        "california": "Kalifornie",
        "virginia": "Virginie",
        "western united states": "Západ Spojených států",
        "las vegas, nevada": "Las Vegas, Nevada (sídlo dodavatele AAWSAP)",
    }

    def place_label(r):
        text = (r["translation"].get("location_cs") or r.get("incident_location") or "").strip()
        text = place_cs.get(text.lower(), text)
        return text[:1].upper() + text[1:]

    locations = collections.Counter(place_label(r) for r in records)
    for bad in ["", "N/A", "Neuvedeno", "neuvedeno"]:
        locations.pop(bad, None)
    place = {
        "regions": [{"key": k, "label": l, "docs": region_counts.get(k, 0), "examples": region_examples.get(k, [])} for k, l in REGIONS],
        "unlocatedDocs": region_counts.get(None, 0),
        "countries": [{"label": c, "docs": n} for c, n in countries.most_common(15)],
        "countryCount": len(countries),
        "topLocations": [{"label": c, "docs": n} for c, n in locations.most_common(15)],
    }

    # ---------------- tematické klasifikace
    topics = {
        "shapes": Classifier(SHAPES, records, dossiers).run(used_docs),
        "witnesses": Classifier(WITNESSES, records, dossiers).run(used_docs),
        "sensors": Classifier(SENSORS, records, dossiers).run(used_docs),
        "behavior": Classifier(BEHAVIOR, records, dossiers).run(used_docs),
        "facilities": Classifier(FACILITIES, records, dossiers).run(used_docs),
        "explanations": Classifier(EXPLANATIONS, records, dossiers, CONCLUSION).run(used_docs),
        "programs": Classifier(PROGRAMS, records, dossiers).run(used_docs),
    }

    # ---------------- více zdrojů k jedné události
    clusters = collections.defaultdict(set)
    for r in records:
        loc = (r.get("incident_location") or "").strip().lower()
        date = (r.get("incident_date") or "").strip()
        if r["translation"].get("category") in ("administrativa", "vyzkum") or "DIRD" in r["source_id"]:
            continue
        if re.match(r"^\d{1,2}/\d{1,2}/\d{2,4}$", date) and loc and loc not in {"n/a", "various"}:
            clusters[(date, loc)].add(r["source_id"])
    multi = sorted((v for v in clusters.values() if len(v) > 1), key=len, reverse=True)
    size_hist = collections.Counter(min(len(v), 3) for v in clusters.values())
    by_id = {r["source_id"]: r for r in records}
    cluster_list = []
    for ids in multi[:12]:
        first = by_id[sorted(ids)[0]]
        types = collections.Counter(by_id[i]["document_type"] for i in ids)
        cluster_list.append({
            "date": first["incident_date"],
            "place": first["translation"].get("location_cs") or first["incident_location"],
            "docs": sorted(ids),
            "types": dict(types),
        })
        used_docs.update(ids)
    related_groups = sum(1 for r in records if r.get("related_ids"))
    duplicates = {
        "exactEvents": len(clusters),
        "multiSource": len(multi),
        "singleSource": size_hist.get(1, 0),
        "histogram": [
            {"label": "1 spis", "v": size_hist.get(1, 0)},
            {"label": "2 spisy", "v": size_hist.get(2, 0)},
            {"label": "3 a více spisů", "v": size_hist.get(3, 0)},
        ],
        "clusters": cluster_list,
        "docsWithRelated": related_groups,
    }

    # ---------------- várky
    release_rows = []
    for rel in releases:
        items = [r for r in records if r["release"] == rel]
        types = collections.Counter(r["document_type"] for r in items)
        years = [parse_catalog_year(r) for r in items if parse_catalog_year(r)]
        agencies = collections.Counter(r["agency"] for r in items)
        places = collections.Counter((r["translation"].get("location_cs") or r["incident_location"] or "").strip() for r in items)
        for bad in ["", "N/A"]:
            places.pop(bad, None)
        release_rows.append({
            "release": rel,
            "date": items[0]["release_date"],
            "count": len(items),
            "types": dict(types),
            "years": [min(years), max(years)] if years else None,
            "agencies": [a for a, _ in agencies.most_common(3)],
            "places": [p for p, _ in places.most_common(5)],
            "pages": sum((r["analyses"][0]["units"] if r["analyses"] else 0) for r in items if r["document_type"] == "PDF"),
            "highlights": [r["source_id"] for r in sorted(items, key=lambda r: -len(r.get("events") or []))[:4]],
        })
        used_docs.update(release_rows[-1]["highlights"])

    agencies = collections.Counter(r["agency"] for r in records)

    totals = {
        "records": len(records),
        "releases": len(releases),
        "latestRelease": releases[-1],
        "agencies": len(agencies),
        "media": dict(by_type),
        "pdfPages": pdf_pages,
        "analyzedDocs": len(dossiers),
        "findings": findings_total,
        "events": len(events),
        "datedEvents": len(dated_events),
        "observationDocs": len(observation_docs),
        "machineUnreviewed": sum(1 for r in records if r.get("translation_status") == "machine_unreviewed"),
    }

    categories = collections.Counter(r["translation"].get("category") or "nezařazeno" for r in records)

    # Citace v textu kapitol: [[KÓD]] nebo [[KÓD#strana]], kód je začátek source_id.
    cite = {}
    cards_text = CARDS.read_text(encoding="utf-8")
    refs = set(re.findall(r"\[\[([^\]#]+)(?:#\d+)?\]\]", cards_text))
    refs |= set(re.findall(r'"ref":\s*"([^"#]+)', cards_text))
    for ref in sorted(refs):
        hits = [sid for sid in by_id if sid == ref or sid.startswith(ref + "-") or sid.startswith(ref + "_")]
        if len(hits) != 1:
            raise SystemExit(f"Citace [[{ref}]] v analysis-cards.json neodpovídá právě jednomu spisu: {hits[:3]}")
        cite[ref] = hits[0]
        used_docs.add(hits[0])

    docs = {}
    for sid in sorted(used_docs):
        r = by_id.get(sid)
        if not r:
            continue
        docs[sid] = {
            "code": r["asset_file_name"].split(",")[0].strip(),
            "title": r["translation"].get("title_cs") or r.get("row_title") or r["asset_file_name"],
            "analyzed": bool(r["analyses"]),
            "czech": r.get("translation_status") != "pending",
            "type": r["document_type"],
            "agency": r["agency"],
            "release": r["release"],
            "date": r["incident_date"] if r["incident_date"] not in ("", "N/A") else None,
            "place": r["translation"].get("location_cs") or (r["incident_location"] if r["incident_location"] not in ("", "N/A") else None),
            "url": r["source_url"],
            "pages": r["analyses"][0]["units"] if r["analyses"] else 0,
        }

    # ---------------- ploché ukazatele pro text kapitol ({klíč} v analysis-cards.json)
    facts: dict[str, int | str | None] = {}
    for key, value in totals.items():
        if isinstance(value, dict):
            for sub, n in value.items():
                facts[f"totals.{key}.{sub}"] = n
        else:
            facts[f"totals.{key}"] = value
    facts["totals.translatedRecords"] = sum(1 for r in records if r["translation"].get("description_cs"))
    facts["totals.untranslatedRecords"] = len(records) - facts["totals.translatedRecords"]
    for group, items in topics.items():
        for item in items:
            for field in ("docs", "mentions", "findings"):
                facts[f"{group}.{item['key']}.{field}"] = item[field]
    month_docs = {m: docs_1952.get(m, 0) for m in range(1, 13)}
    facts.update({
        "time.undatedDocs": time["undatedDocs"],
        "time.datedEvents": time["datedEvents"],
        "time.earliestYear": time["earliestYear"],
        "time.latestYear": time["latestYear"],
        "time.exactDayDocs": time["exactDayDocs"],
        "time.peakDocYear": time["peakYearsDocs"][0]["year"] if time["peakYearsDocs"] else None,
        "time.peakDocYearCount": time["peakYearsDocs"][0]["count"] if time["peakYearsDocs"] else None,
        "time.peakEventYear": time["peakYearsEvents"][0]["year"] if time["peakYearsEvents"] else None,
        "time.peakEventYearCount": time["peakYearsEvents"][0]["count"] if time["peakYearsEvents"] else None,
        "time.year1952docs": year_docs.get(1952, 0),
        "time.jul1952docs": month_docs[7],
        "time.aug1952docs": month_docs[8],
        "time.summer1952docs": sum(month_docs[m] for m in (6, 7, 8, 9)),
        "time.since2020docs": sum(c for y, c in year_docs.items() if y >= 2020),
        "time.before1970docs": sum(c for y, c in year_docs.items() if y < 1970),
        "time.events1947_48": year_events.get(1947, 0) + year_events.get(1948, 0),
    })
    for d in decades:
        facts[f"time.decade{d}.docs"] = decade_docs.get(d, 0)
        facts[f"time.decade{d}.events"] = decade_events.get(d, 0)
    for reg in place["regions"]:
        facts[f"place.{reg['key']}"] = reg["docs"]
    facts["place.unlocatedDocs"] = place["unlocatedDocs"]
    facts["place.locatedDocs"] = len(records) - place["unlocatedDocs"]
    facts["place.countryCount"] = place["countryCount"]
    facts["place.outsideUsaDocs"] = sum(r["docs"] for r in place["regions"] if r["key"] != "usa")
    videos = [r for r in records if r["document_type"] == "VID"]
    facts["video.total"] = len(videos)
    facts["video.infrared"] = sum(1 for r in videos if re.search(r"infrared|electro-optical", r["description_en"], FLAGS))
    facts["video.aaro"] = sum(1 for r in videos if "AARO" in r["description_en"])
    facts["video.unresolved"] = sum(1 for r in videos if "Unresolved" in r["source_id"])
    facts["video.spherical"] = sum(1 for r in videos if "pheric" in r["source_id"])
    facts["video.centcom"] = sum(1 for r in videos if re.search(r"CENTCOM|Middle East|Arabian|Persian|Iraq|Syria|Iran", r["incident_location"] + r["source_id"], FLAGS))
    for key in ("exactEvents", "multiSource", "singleSource", "docsWithRelated"):
        facts[f"dup.{key}"] = duplicates[key]
    facts["dup.largestCluster"] = max((len(c["docs"]) for c in cluster_list), default=0)
    for row in release_rows:
        facts[f"release.{row['release']}.count"] = row["count"]
        facts[f"release.{row['release']}.date"] = row["date"]
    latest = release_rows[-1]
    facts["release.latest.count"] = latest["count"]
    facts["release.latest.date"] = latest["date"]
    facts["release.latest.release"] = latest["release"]
    facts["release.first.count"] = release_rows[0]["count"]
    for agency, n in agencies.items():
        facts["agency." + re.sub(r"[^a-z]+", "_", agency.lower()).strip("_")] = n
    for key, n in categories.items():
        facts[f"category.{key}"] = n
    # spisy se zmínkou o jakémkoli vysvětlení / programu
    for group in ("explanations", "programs", "behavior", "facilities", "sensors"):
        compiled = compile_set(dict(EXPLANATIONS=EXPLANATIONS, PROGRAMS=PROGRAMS, BEHAVIOR=BEHAVIOR,
                                    FACILITIES=FACILITIES, SENSORS=SENSORS)[group.upper()])
        hit = 0
        for rec in records:
            texts = [ev.get("description_cs") or "" for ev in rec.get("events") or []]
            texts.append(rec["translation"].get("description_cs") or "")
            dossier = dossiers.get(rec["source_id"]) or {}
            texts += [f.get("text_cs") or "" for f in dossier.get("findings") or []]
            if group == "explanations":
                texts = [s for t in texts for s in re.split(r"(?<=[.!?;])\s+", t) if CONCLUSION.search(s)]
            if any(p.search(t) for _, _, p in compiled for t in texts):
                hit += 1
        facts[f"{group}.anyDocs"] = hit

    return {
        "generated": dt.date.today().isoformat(),
        "facts": facts,
        "method": "slovníková klasifikace českých stránkových rozborů a souhrnů spisů; každý údaj má doslovný příklad s číslem strany",
        "totals": totals,
        "agencies": [{"label": a, "docs": n} for a, n in agencies.most_common()],
        "categories": [{"key": k, "docs": n} for k, n in categories.most_common()],
        "time": time,
        "place": place,
        "topics": topics,
        "duplicates": duplicates,
        "releases": release_rows,
        "docs": docs,
        "cite": cite,
    }


def main():
    data = build()
    OUT.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    t = data["totals"]
    print(f"{OUT.relative_to(ROOT)}: {OUT.stat().st_size / 1024:.0f} kB, "
          f"{t['records']} spisů, {t['analyzedDocs']} rozborů, {t['events']} záznamů, {len(data['docs'])} citovaných spisů")
    return 0


if __name__ == "__main__":
    sys.exit(main())
