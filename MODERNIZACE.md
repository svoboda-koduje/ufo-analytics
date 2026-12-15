# UAP · pracovní verze

Prohlídka na Windows s Pythonem 3 se spouští souborem Náhled.cmd. Při prvním načtení případně obnovte okno. Server ukončíte Ctrl+C. Katalog a rozbory fungují lokálně. Mapové dlaždice a odkazy na originály vyžadují internet.

## Sestavení

Ve složce frontend spusťte npm ci --legacy-peer-deps, npm test, npm run lint a npm run build. Lint zde spouští typovou kontrolu TypeScript. Statický výstup je ve frontend/out. Lokální vývoj používá npm run dev. Základem je commit e523cf7. Zdrojový katalog zůstává ve frontend/app/source_catalog.json, původní rozbory se v této kopii přesunuly do legacy/research. Exportér backend/export_source_catalog.py zapisuje přímo do legacy/research. Staré stránky a původní konfigurace Render jsou v legacy pro porovnání.

## Supabase a Render

Nejprve použijte oddělený testovací projekt. Zkontrolujte schémata rozšíření pg_trgm a unaccent a oprávnění původních tabulek včetně ufo_cases. SQL v supabase/migration.sql upravuje pouze novou vrstvu. Staré tabulky záměrně nemění. Zpřístupňuje po publikaci kompletní veřejný katalog, překlady i rozbory. Neimportujte neveřejný obsah. Soukromá schémata nezpřístupňujte Data API.

Po npm test spusťte z kořene python scripts/publish.py pro kontrolu dat. Instalaci závislostí popisuje scripts/requirements.txt. Po migraci publikujte příkazem python scripts/publish.py --publish s DATABASE_URL nastavenou jen v prostředí importu. Publikace atomicky nahradí veřejnou sadu bloků. Ověřte počty, anonymní čtení publikovaných bloků a zákaz zápisu. Při změně pořadí katalogu obnovte otevřené relace. Identifikátor detailu v URL je stabilní, čísla datových souborů závisejí na pořadí.

Produkční služba ufo-analytics-frontend sestavuje Dockerfile s kořenem frontend na větvi main a servíruje statický export přes nginx. Nginx přesměruje /badatelna stavem 308 a zachová parametry. Použití služby Web Service zachovává původní adresu, na free tarifu může služba usnout. render.yaml popisuje alternativní nasazení na samostatný Static Site. Pro přenos na nový projekt po migration.sql aplikujte také reader.sql. Před buildem nastavte NEXT_PUBLIC_SUPABASE_URL a NEXT_PUBLIC_SUPABASE_ANON_KEY, nikdy administrátorský klíč. Lokální npm run build bez proměnných používá soubory v legacy/research. Produkční Docker vyžaduje obě proměnné a veřejná data načítá z API. Před přepnutím domény prověřte přesměrování /badatelna včetně parametrů a otestujte výpadek API. Původní služby ponechte do ověření.

## Náhledy

Python 3.11+, FFmpeg a ffprobe v PATH. Po instalaci balíčků z scripts/requirements.txt použijte python scripts/generate_thumbnails.py "adresář originálů" --hover a znovu sestavte frontend. Volba --r2 používá standardní přihlašování boto3 a proměnné R2_ENDPOINT, R2_BUCKET a R2_PUBLIC. Pro veřejný přístup musí být připravená adresa objektů. Skript kontroluje lokální názvy a dostupné SHA-256. Originální média nejsou součástí tohoto balíčku.

## Meze této verze

Základní katalog, detail a stránkové dávky fungují ze statického exportu. Supabase používá veřejné JSON bloky a soukromé indexy. Události a vazby zůstávají v detailu JSON. Nejnovější várka je 07. Stav AARO chybí, kde není samostatně doložen. Hodnocení čitelnosti je odvozeno od stavu překladu. Mapa seskupuje země bez přesné geolokace. Souhrnné grafy načítají agregace RPC. Filtrované výběry se dopočítávají v klientovi. Synchronní paralelní zobrazení používá pořadová čísla odstavců. U překladů s rozdílným členěním lze synchronizaci vypnout. Obsah přepíná CZ/EN, ovládání zůstává české. Některé prvky mobilního zobrazení, nápovědy, čtečky a médií jsou zjednodušené. Úplná přístupnost, síťové integrace a provozní zatížení nebyly certifikovány.
