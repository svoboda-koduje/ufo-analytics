create or replace function public.archive_hits(asset text, term text) returns jsonb language sql stable security invoker set search_path=pg_catalog,extensions as $$
with pages as (
 select split_part(c.name,'-',2)::int*10+u.ord as page,u.body
 from public.archive_chunks c cross join lateral jsonb_array_elements(case when jsonb_typeof(c.payload)='array' then c.payload else '[]'::jsonb end) with ordinality u(body,ord)
 where c.published and asset ~ '^[0-9a-f]{64}$' and left(c.name,65)=asset||'-' and length(term) between 1 and 250
), texts as (
 select page, lower(unaccent(string_agg(v#>>'{}',E'\n\n' order by part.no,f.pos,z.n))) as txt
 from pages cross join lateral jsonb_array_elements(body->'parts') with ordinality part(p,no)
 cross join lateral unnest(array['summary_cs','translation_cs','context_cs','observations_cs','limitations_cs']) with ordinality f(k,pos)
 cross join lateral jsonb_array_elements(case when jsonb_typeof(p->k)='array' then p->k else jsonb_build_array(p->k) end) with ordinality z(v,n)
 where jsonb_typeof(v)='string' and v#>>'{}'<>'' group by page
), matches as (
 select page,cardinality(string_to_array(txt,lower(unaccent(term))))-1 as hits from texts
)
select coalesce(jsonb_agg(jsonb_build_array(page,hits) order by page) filter(where hits>0),'[]'::jsonb) from matches
$$;
revoke all on function public.archive_hits(text,text) from public;
grant execute on function public.archive_hits(text,text) to anon,authenticated;
