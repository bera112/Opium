-- Hanger: wardrobes, taste signals and the daily AI shopper's picks.
-- Everyone signs in anonymously (no account needed); every row belongs to auth.uid().

-- One document per person: the whole app state (closet, outfits, wishlist, settings).
create table if not exists public.wardrobes (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  state jsonb not null,
  updated_at timestamptz not null default now()
);

-- What people do with pieces: the recommender's training data.
create table if not exists public.events (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null check (kind in ('view', 'click', 'wish', 'unwish', 'dismiss', 'buy', 'tryon')),
  item_id text not null,
  shape text not null,
  color text not null,
  styles text[] not null default '{}',
  store text,
  price numeric,
  created_at timestamptz not null default now()
);
create index if not exists events_user_idx on public.events (user_id, created_at desc);
create index if not exists events_item_idx on public.events (item_id, kind);

-- Products the daily shopper (server cron) found for each person.
create table if not exists public.picks (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  item jsonb not null,
  url text not null,
  created_at timestamptz not null default now(),
  unique (user_id, url)
);
create index if not exists picks_user_idx on public.picks (user_id, created_at desc);

alter table public.wardrobes enable row level security;
alter table public.events enable row level security;
alter table public.picks enable row level security;

create policy "own wardrobe: read" on public.wardrobes for select to authenticated using (user_id = (select auth.uid()));
create policy "own wardrobe: insert" on public.wardrobes for insert to authenticated with check (user_id = (select auth.uid()));
create policy "own wardrobe: update" on public.wardrobes for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own wardrobe: delete" on public.wardrobes for delete to authenticated using (user_id = (select auth.uid()));

create policy "own events: read" on public.events for select to authenticated using (user_id = (select auth.uid()));
create policy "own events: insert" on public.events for insert to authenticated with check (user_id = (select auth.uid()));

-- Picks are written by the server (service role); people only read theirs.
create policy "own picks: read" on public.picks for select to authenticated using (user_id = (select auth.uid()));

-- Collaborative signal without exposing anyone: per-item popularity among people who
-- engaged with the same kinds of pieces, aggregated, last 60 days, only counts.
create or replace function public.item_popularity(item_ids text[])
returns table (item_id text, score real)
language sql
stable
security definer
set search_path = ''
as $$
  with mine as (
    select distinct e.item_id from public.events e
    where e.user_id = (select auth.uid()) and e.kind in ('wish', 'click', 'buy')
  ),
  peers as (
    select distinct e.user_id from public.events e
    join mine m on m.item_id = e.item_id
    where e.user_id <> (select auth.uid()) and e.kind in ('wish', 'click', 'buy')
  ),
  counts as (
    select e.item_id,
      sum(case e.kind when 'buy' then 3 when 'click' then 1.5 when 'wish' then 2 when 'dismiss' then -1.5 else 0 end)
        * (case when e.user_id in (select user_id from peers) then 2 else 1 end) as raw
    from public.events e
    where e.item_id = any (item_ids) and e.created_at > now() - interval '60 days'
    group by e.item_id, e.user_id
  )
  select c.item_id, (1 - exp(-greatest(sum(c.raw), 0) / 10.0))::real as score
  from counts c
  group by c.item_id;
$$;

revoke all on function public.item_popularity(text[]) from public, anon;
grant execute on function public.item_popularity(text[]) to authenticated;
