begin;
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
create extension if not exists pg_trgm with schema extensions;
create extension if not exists unaccent with schema extensions;
create table if not exists public.archive_chunks (
 name text primary key, payload jsonb not null, published boolean not null default false
);
alter table public.archive_chunks enable row level security;
revoke all on public.archive_chunks from public, anon, authenticated;
grant select on public.archive_chunks to anon,authenticated;
drop policy if exists archive_read on public.archive_chunks;
create policy archive_read on public.archive_chunks for select to anon,authenticated using(published);
create table if not exists private.documents_catalog (
 source_id text primary key, meta jsonb not null, search_text text not null,
 thumbnail_url text, hover_preview_url text, file_size_bytes bigint, page_count integer,
 duration_seconds real, has_embedded_images boolean, wayback_url text
);
create index if not exists archive_trgm on private.documents_catalog using gin(search_text extensions.gin_trgm_ops);
create table if not exists private.document_pages(sha text, unit_key text, body jsonb not null, primary key(sha,unit_key));
create materialized view if not exists private.archive_stats as
 select meta->>'release' as batch,meta->>'type' as medium,meta->>'agency' as agency, meta->>'kind' as category,count(*) as total
 from private.documents_catalog group by 1,2,3,4;
create or replace function public.archive_counts() returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(to_jsonb(s)),'[]') from private.archive_stats s
 where exists(select from public.archive_chunks where name='index' and published)
$$;
revoke all on function public.archive_counts() from public;
grant execute on function public.archive_counts() to anon,authenticated;
create or replace function public.archive_search(term text) returns jsonb language sql stable security definer set search_path=pg_catalog,extensions as $$
 select coalesce(jsonb_agg(source_id),'[]') from private.documents_catalog
 where exists(select from public.archive_chunks where name='index' and published)
 and (search_text like '%'||lower(unaccent(term))||'%' or lower(unaccent(term)) <% search_text)
$$;
revoke all on function public.archive_search(text) from public;
grant execute on function public.archive_search(text) to anon,authenticated;
commit;
