"""Run after migration.sql and npm test. Only uploads the prepared public snapshot."""
import json, os, pathlib, sys
root=pathlib.Path(__file__).resolve().parents[1]/'frontend/public/archive'
load=lambda key:json.loads((root/(key+'.json')).read_text(encoding='utf8'))
index=load('index')
chunks={'index':index}
pages={}
catalog=[]
for x in index:
    d=load('d'+str(x['i']))
    assert d['source_id']==x['id']
    chunks['d'+str(x['i'])]=d
    catalog.append((x['id'],json.dumps(x),' '.join([x['title'],x['en'],d['description_en'],d['translation']['description_cs'],x['id'],x.get('place') or ''])))
    for a in d['analyses']:
        for j in range((a['units']+9)//10):
            key=a['sha256']+'-'+str(j)
            chunks[key]=load(key)
            for u in chunks[key]:
                pages[a['sha256'],u['unit_key']]=json.dumps(u)
print(len(index),'records',len(pages),'units',len(chunks),'chunks')
if '--publish' in sys.argv:
    import psycopg
    with psycopg.connect(os.environ['DATABASE_URL']) as conn, conn.cursor() as c:
        c.execute('select source_id from private.documents_catalog')
        if set(r[0] for r in c)-set(x['id'] for x in index):
            raise ValueError('Snapshot missing previous records')
        c.executemany('insert into private.documents_catalog(source_id,meta,search_text) values(%s,%s,lower(unaccent(%s))) on conflict(source_id) do update set meta=excluded.meta,search_text=excluded.search_text',catalog)
        c.executemany('insert into private.document_pages values(%s,%s,%s) on conflict(sha,unit_key) do update set body=excluded.body',[(a,b,v) for (a,b),v in pages.items()])
        c.execute('update public.archive_chunks set published=false')
        c.executemany('insert into public.archive_chunks values(%s,%s,true) on conflict(name) do update set payload=excluded.payload,published=true',[(k,json.dumps(v)) for k,v in chunks.items()])
        c.execute('refresh materialized view private.archive_stats')
