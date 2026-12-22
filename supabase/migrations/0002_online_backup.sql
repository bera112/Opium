-- Online backup without accounts: a closet is stored under a random 100-bit code that only its owner has.
-- Only a hash of the code is stored. Tables are closed; the functions below are the only way in.
create table if not exists public.backups (
  code_hash text primary key,
  state jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.backup_photos (
  code_hash text not null references public.backups (code_hash) on delete cascade,
  id text not null,
  data text not null,
  primary key (code_hash, id)
);
create index if not exists backups_created_idx on public.backups (created_at);
alter table public.backups enable row level security;
alter table public.backup_photos enable row level security;
revoke all on public.backups, public.backup_photos from anon, authenticated;

create or replace function public.backup_save(code text, new_state jsonb, photo_ids text[])
returns void language plpgsql security definer set search_path = '' as $$
declare h text := encode(sha256(convert_to(code, 'utf8')), 'hex');
begin
  if code is null or code !~ '^[0-9A-HJKMNP-TV-Z]{20}$' then raise exception 'bad code'; end if;
  if octet_length(new_state::text) > 2000000 then raise exception 'too large'; end if;
  if not exists (select 1 from public.backups b where b.code_hash = h)
     and (select count(*) from public.backups b where b.created_at > now() - interval '1 hour') >= 300 then
    raise exception 'busy, try later';
  end if;
  insert into public.backups (code_hash, state) values (h, new_state)
    on conflict (code_hash) do update set state = excluded.state, updated_at = now();
  delete from public.backup_photos p where p.code_hash = h and not (p.id = any (coalesce(photo_ids, '{}')));
end $$;

create or replace function public.backup_photo(code text, photo_id text, photo text)
returns void language plpgsql security definer set search_path = '' as $$
declare h text := encode(sha256(convert_to(code, 'utf8')), 'hex');
begin
  if not exists (select 1 from public.backups b where b.code_hash = h) then raise exception 'no backup'; end if;
  if photo is null or photo not like 'data:image/%' or octet_length(photo) > 260000 or length(photo_id) > 200 then raise exception 'bad photo'; end if;
  if (select count(*) from public.backup_photos p where p.code_hash = h and p.id <> photo_id) >= 400 then raise exception 'too many photos'; end if;
  insert into public.backup_photos (code_hash, id, data) values (h, photo_id, photo)
    on conflict (code_hash, id) do update set data = excluded.data;
end $$;

create or replace function public.backup_load(code text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('state', b.state, 'updated_at', b.updated_at,
    'photo_ids', coalesce((select jsonb_agg(p.id) from public.backup_photos p where p.code_hash = b.code_hash), '[]'::jsonb))
  from public.backups b where b.code_hash = encode(sha256(convert_to(code, 'utf8')), 'hex');
$$;

create or replace function public.backup_photo_load(code text, photo_id text)
returns text language sql stable security definer set search_path = '' as $$
  select p.data from public.backup_photos p where p.code_hash = encode(sha256(convert_to(code, 'utf8')), 'hex') and p.id = photo_id;
$$;

create or replace function public.backup_delete(code text)
returns void language sql security definer set search_path = '' as $$
  delete from public.backups b where b.code_hash = encode(sha256(convert_to(code, 'utf8')), 'hex');
$$;

revoke all on function public.backup_save(text, jsonb, text[]), public.backup_photo(text, text, text), public.backup_load(text), public.backup_photo_load(text, text), public.backup_delete(text) from public;
grant execute on function public.backup_save(text, jsonb, text[]), public.backup_photo(text, text, text), public.backup_load(text), public.backup_photo_load(text, text), public.backup_delete(text) to anon, authenticated;
