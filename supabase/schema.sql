-- ============================================================================
--  Bar Crawl — Supabase schema (idempotent)
--  Paste this whole file into Supabase Dashboard → SQL Editor → Run.
--  Safe to re-run: it creates/replaces objects and refreshes seed timestamps
--  for crowd reports, vibe checks and events without duplicating rows.
-- ============================================================================

-- gen_random_uuid() is built into Postgres 13+ (Supabase runs 15+), so no extension is needed.

-- ─── Tables ─────────────────────────────────────────────────────────────────

create table if not exists public.bars (
  id               uuid primary key default gen_random_uuid(),
  slug             text unique not null,
  name             text not null,
  address          text not null default '',
  description      text not null default '',
  tags             text[] not null default '{}',
  music            text not null default '',
  price_level      text not null default '$',
  -- 7 entries, index 0 = Sunday. Each is ["HH:MM","HH:MM"] (close may be after midnight) or null = closed.
  hours            jsonb not null default '[null,null,null,null,null,null,null]'::jsonb,
  image_url        text,
  menu_photo_url   text,
  -- Venue / bouncer live status
  staff_wait_bucket smallint check (staff_wait_bucket between 0 and 4),
  capacity_status  text check (capacity_status in ('Chill','Busy','Packed','At Capacity')),
  cover_charge     text,
  staff_updated_at timestamptz,
  staff_updated_by uuid,
  created_at       timestamptz not null default now()
);

create table if not exists public.profiles (
  id               uuid primary key references auth.users(id) on delete cascade,
  full_name        text not null default '',
  email            text,
  phone            text,
  preferences      text[] not null default '{}',
  saved_bar_ids    uuid[] not null default '{}',
  role             text not null default 'user' check (role in ('user','venue_admin','super_admin')),
  assigned_bar_id  uuid references public.bars(id) on delete set null,
  agreed_terms_at  timestamptz,
  created_at       timestamptz not null default now()
);

create table if not exists public.wait_reports (
  id               uuid primary key default gen_random_uuid(),
  bar_id           uuid not null references public.bars(id) on delete cascade,
  user_id          uuid references auth.users(id) on delete set null,
  bucket           smallint not null check (bucket between 0 and 4),
  is_confirmation  boolean not null default false,
  created_at       timestamptz not null default now()
);
create index if not exists wait_reports_bar_time on public.wait_reports (bar_id, created_at desc);

create table if not exists public.deals (
  id               uuid primary key default gen_random_uuid(),
  bar_id           uuid not null references public.bars(id) on delete cascade,
  title            text not null,
  category         text not null check (category in ('Drink Special','Food Special','Promo/Cover Deal')),
  days             smallint[] not null default '{0,1,2,3,4,5,6}', -- 0 = Sunday
  time_label       text not null default '',
  one_off_date     date, -- set for "Tonight Only" deals
  price            text not null default '',
  details          text not null default '',
  created_at       timestamptz not null default now()
);

create table if not exists public.events (
  id               uuid primary key default gen_random_uuid(),
  bar_id           uuid not null references public.bars(id) on delete cascade,
  title            text not null,
  category         text not null check (category in ('Live Music','Trivia','Pool / Dart Tournament','DJ Set','Watch Party')),
  starts_at        timestamptz not null,
  cover            text not null default 'Free',
  description      text not null default '',
  created_at       timestamptz not null default now()
);

create table if not exists public.menu_items (
  id               uuid primary key default gen_random_uuid(),
  bar_id           uuid not null references public.bars(id) on delete cascade,
  category         text not null default 'Food',
  name             text not null,
  price            numeric(8,2),
  description      text not null default '',
  sort_order       int not null default 0,
  created_at       timestamptz not null default now()
);

create table if not exists public.vibe_checks (
  id               uuid primary key default gen_random_uuid(),
  bar_id           uuid not null references public.bars(id) on delete cascade,
  user_id          uuid references auth.users(id) on delete set null,
  author_name      text not null default 'Someone',
  photo_url        text,
  crowd_level      text not null check (crowd_level in ('Dead','Warming Up','Lively','Packed')),
  music            text not null check (music in ('DJ / Dance','Live Band','TouchTunes / Jukebox','Chill / Talking','Sports')),
  caption          text not null default '' check (char_length(caption) <= 140),
  flag_count       int not null default 0,
  hidden           boolean not null default false,
  created_at       timestamptz not null default now()
);
create index if not exists vibe_checks_time on public.vibe_checks (created_at desc);

create table if not exists public.vibe_flags (
  vibe_check_id    uuid not null references public.vibe_checks(id) on delete cascade,
  user_id          uuid not null references auth.users(id) on delete cascade,
  reason           text not null default '',
  created_at       timestamptz not null default now(),
  primary key (vibe_check_id, user_id)
);

-- ─── Helper functions (SECURITY DEFINER avoids recursive RLS on profiles) ───

create or replace function public.is_super_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'super_admin');
$$;

create or replace function public.my_bar_id()
returns uuid language sql stable security definer set search_path = public as $$
  select assigned_bar_id from public.profiles where id = auth.uid() and role = 'venue_admin';
$$;

create or replace function public.can_manage_bar(target uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_super_admin() or (target is not null and target = public.my_bar_id());
$$;

-- ─── Automatic profile creation on signup ───────────────────────────────────

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, full_name, email, phone, preferences, agreed_terms_at)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name', ''),
    new.email,
    new.raw_user_meta_data->>'phone',
    coalesce(
      (select array_agg(value) from jsonb_array_elements_text(
        case when jsonb_typeof(new.raw_user_meta_data->'preferences') = 'array'
             then new.raw_user_meta_data->'preferences' else '[]'::jsonb end)),
      '{}'),
    case when (new.raw_user_meta_data->>'agreed_terms') = 'true' then now() else null end
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Backfill profiles for any users created before this trigger existed.
insert into public.profiles (id, email, full_name)
select u.id, u.email, coalesce(u.raw_user_meta_data->>'full_name', '')
from auth.users u
on conflict (id) do nothing;

-- Users may not promote themselves. Only super admins (or the SQL editor /
-- service role, where auth.uid() is null) can change role or assigned_bar_id.
create or replace function public.protect_profile_role()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and not public.is_super_admin() then
    new.role := old.role;
    new.assigned_bar_id := old.assigned_bar_id;
  end if;
  return new;
end;
$$;

drop trigger if exists protect_profile_role on public.profiles;
create trigger protect_profile_role
  before update on public.profiles
  for each row execute function public.protect_profile_role();

-- Denormalize the author's first name onto vibe checks so the public feed
-- never needs to read other users' profiles (which hold email/phone).
create or replace function public.set_vibe_author()
returns trigger language plpgsql security definer set search_path = public as $$
declare n text;
begin
  if new.user_id is not null then
    select nullif(split_part(full_name, ' ', 1), '') into n from public.profiles where id = new.user_id;
    new.author_name := coalesce(n, 'Someone');
  end if;
  return new;
end;
$$;

drop trigger if exists set_vibe_author on public.vibe_checks;
create trigger set_vibe_author
  before insert on public.vibe_checks
  for each row execute function public.set_vibe_author();

-- Count flags and auto-hide a post after 3 reports (super admins can restore).
create or replace function public.on_vibe_flag()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  update public.vibe_checks
     set flag_count = flag_count + 1,
         hidden = hidden or (flag_count + 1) >= 3
   where id = new.vibe_check_id;
  return new;
end;
$$;

drop trigger if exists on_vibe_flag on public.vibe_flags;
create trigger on_vibe_flag
  after insert on public.vibe_flags
  for each row execute function public.on_vibe_flag();

-- Let a signed-in user permanently delete their own account. Their profile and
-- report flags cascade; their Vibe Checks and wait reports are removed too.
-- (The app deletes their uploaded photos from Storage before calling this.)
create or replace function public.delete_my_account()
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'Not signed in';
  end if;
  delete from public.vibe_checks  where user_id = uid;
  delete from public.wait_reports where user_id = uid;
  delete from auth.users          where id = uid;
end;
$$;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

-- ─── Row Level Security ─────────────────────────────────────────────────────

alter table public.bars         enable row level security;
alter table public.profiles     enable row level security;
alter table public.wait_reports enable row level security;
alter table public.deals        enable row level security;
alter table public.events       enable row level security;
alter table public.menu_items   enable row level security;
alter table public.vibe_checks  enable row level security;
alter table public.vibe_flags   enable row level security;

-- bars
drop policy if exists "bars: public read"            on public.bars;
drop policy if exists "bars: super admin insert"     on public.bars;
drop policy if exists "bars: managers update"        on public.bars;
drop policy if exists "bars: super admin delete"     on public.bars;
create policy "bars: public read"        on public.bars for select using (true);
create policy "bars: super admin insert" on public.bars for insert to authenticated with check (public.is_super_admin());
create policy "bars: managers update"    on public.bars for update to authenticated using (public.can_manage_bar(id)) with check (public.can_manage_bar(id));
create policy "bars: super admin delete" on public.bars for delete to authenticated using (public.is_super_admin());

-- profiles
drop policy if exists "profiles: read own or admin"   on public.profiles;
drop policy if exists "profiles: insert own"          on public.profiles;
drop policy if exists "profiles: update own or admin" on public.profiles;
create policy "profiles: read own or admin"   on public.profiles for select to authenticated using (id = auth.uid() or public.is_super_admin());
create policy "profiles: insert own"          on public.profiles for insert to authenticated with check (id = auth.uid());
create policy "profiles: update own or admin" on public.profiles for update to authenticated using (id = auth.uid() or public.is_super_admin()) with check (id = auth.uid() or public.is_super_admin());

-- wait_reports
drop policy if exists "wait: public read"  on public.wait_reports;
drop policy if exists "wait: insert own"   on public.wait_reports;
drop policy if exists "wait: admin delete" on public.wait_reports;
create policy "wait: public read"  on public.wait_reports for select using (true);
create policy "wait: insert own"   on public.wait_reports for insert to authenticated with check (user_id = auth.uid());
create policy "wait: admin delete" on public.wait_reports for delete to authenticated using (public.is_super_admin());

-- deals / events / menu_items: everyone reads; venue admin (own bar) or super admin writes
do $$
declare t text;
begin
  foreach t in array array['deals','events','menu_items'] loop
    execute format('drop policy if exists "%1$s: public read" on public.%1$s', t);
    execute format('drop policy if exists "%1$s: managers insert" on public.%1$s', t);
    execute format('drop policy if exists "%1$s: managers update" on public.%1$s', t);
    execute format('drop policy if exists "%1$s: managers delete" on public.%1$s', t);
    execute format('create policy "%1$s: public read" on public.%1$s for select using (true)', t);
    execute format('create policy "%1$s: managers insert" on public.%1$s for insert to authenticated with check (public.can_manage_bar(bar_id))', t);
    execute format('create policy "%1$s: managers update" on public.%1$s for update to authenticated using (public.can_manage_bar(bar_id)) with check (public.can_manage_bar(bar_id))', t);
    execute format('create policy "%1$s: managers delete" on public.%1$s for delete to authenticated using (public.can_manage_bar(bar_id))', t);
  end loop;
end $$;

-- vibe_checks
drop policy if exists "vibes: read visible"         on public.vibe_checks;
drop policy if exists "vibes: insert own"           on public.vibe_checks;
drop policy if exists "vibes: admin update"         on public.vibe_checks;
drop policy if exists "vibes: delete own or admin"  on public.vibe_checks;
create policy "vibes: read visible"        on public.vibe_checks for select using (not hidden or public.is_super_admin() or user_id = auth.uid());
create policy "vibes: insert own"          on public.vibe_checks for insert to authenticated with check (user_id = auth.uid());
create policy "vibes: admin update"        on public.vibe_checks for update to authenticated using (public.is_super_admin());
create policy "vibes: delete own or admin" on public.vibe_checks for delete to authenticated using (public.is_super_admin() or user_id = auth.uid());

-- vibe_flags
drop policy if exists "flags: insert own"        on public.vibe_flags;
drop policy if exists "flags: read own or admin" on public.vibe_flags;
drop policy if exists "flags: admin delete"      on public.vibe_flags;
create policy "flags: insert own"        on public.vibe_flags for insert to authenticated with check (user_id = auth.uid());
create policy "flags: read own or admin" on public.vibe_flags for select to authenticated using (user_id = auth.uid() or public.is_super_admin());
create policy "flags: admin delete"      on public.vibe_flags for delete to authenticated using (public.is_super_admin());

-- ─── Table privileges ────────────────────────────────────────────────────────
-- Newer Supabase projects no longer grant the API roles access to new tables
-- automatically ("permission denied for table …"). Grant it explicitly; the
-- Row Level Security policies above still decide which rows each user can touch.
grant usage on schema public to anon, authenticated;
grant select on public.bars, public.deals, public.events, public.menu_items,
                public.wait_reports, public.vibe_checks to anon;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant execute on function public.is_super_admin(), public.my_bar_id(), public.can_manage_bar(uuid) to anon, authenticated;

-- ─── Storage buckets & policies ─────────────────────────────────────────────
-- vibe-checks: path = <user_id>/<file>.jpg   menus: path = <bar_id>/<file>.jpg

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('vibe-checks', 'vibe-checks', true, 1048576, array['image/jpeg','image/png','image/webp']),
  ('menus',       'menus',       true, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "wtm: public read images"     on storage.objects;
drop policy if exists "wtm: users upload vibes"     on storage.objects;
drop policy if exists "wtm: delete own or admin vibes" on storage.objects;
drop policy if exists "wtm: managers upload menus"  on storage.objects;
drop policy if exists "wtm: managers update menus"  on storage.objects;
drop policy if exists "wtm: managers delete menus"  on storage.objects;

create policy "wtm: public read images" on storage.objects for select
  using (bucket_id in ('vibe-checks','menus'));
create policy "wtm: users upload vibes" on storage.objects for insert to authenticated
  with check (bucket_id = 'vibe-checks' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "wtm: delete own or admin vibes" on storage.objects for delete to authenticated
  using (bucket_id = 'vibe-checks' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_super_admin()));
create policy "wtm: managers upload menus" on storage.objects for insert to authenticated
  with check (bucket_id = 'menus' and public.can_manage_bar(((storage.foldername(name))[1])::uuid));
create policy "wtm: managers update menus" on storage.objects for update to authenticated
  using (bucket_id = 'menus' and public.can_manage_bar(((storage.foldername(name))[1])::uuid));
create policy "wtm: managers delete menus" on storage.objects for delete to authenticated
  using (bucket_id = 'menus' and public.can_manage_bar(((storage.foldername(name))[1])::uuid));

-- ─── Seed data: 19 Athens, OH venues (generated by `npm run seed:sql`) ─────
-- @@SEED_START@@
insert into public.bars (id, slug, name, address, description, tags, music, price_level, hours, staff_wait_bucket, capacity_status, cover_charge, staff_updated_at) values
  ('10000000-0000-4000-8000-010000000000', 'the-pub', 'The Pub', '39 N Court St, Athens, OH 45701', 'Classic Court Street hangout with cheap pitchers, pool tables and a late-night grill.', array['Cheap Drinks','Sports / Pool','Late Night Food']::text[], 'TouchTunes / Jukebox', '$', '[["12:00","02:30"],["16:00","02:30"],["16:00","02:30"],["16:00","02:30"],["14:00","02:30"],["12:00","02:30"],["12:00","02:30"]]'::jsonb, 2, 'Busy', 'Free', now() - interval '12 minutes'),
  ('10000000-0000-4000-8000-020000000000', 'red-brick-tavern', 'Red Brick Tavern', '13 W Union St, Athens, OH 45701', 'Packed dance floor, strong pours and a DJ every weekend night.', array['Dance / DJ','Cheap Drinks']::text[], 'DJ / Dance', '$', '[null,null,null,["20:00","02:30"],["20:00","02:30"],["20:00","02:30"],["20:00","02:30"]]'::jsonb, 3, 'Packed', '$5', now() - interval '6 minutes'),
  ('10000000-0000-4000-8000-030000000000', 'the-crystal', 'The Crystal', '56 N Court St, Athens, OH 45701', 'Uptown staple with a patio up front and dancing in the back.', array['Dance / DJ','Patio']::text[], 'DJ / Dance', '$$', '[null,null,["20:00","02:30"],["20:00","02:30"],["20:00","02:30"],["20:00","02:30"],["20:00","02:30"]]'::jsonb, 2, 'Busy', '$5', now() - interval '20 minutes'),
  ('10000000-0000-4000-8000-040000000000', 'pigskin-bar-grill', 'Pigskin Bar & Grill', '38 N Court St, Athens, OH 45701', 'Sports bar with wall-to-wall TVs, wings and buckets of beer.', array['Sports / Pool','Late Night Food','Cheap Drinks']::text[], 'Sports', '$', '[["11:00","02:30"],["11:00","02:30"],["11:00","02:30"],["11:00","02:30"],["11:00","02:30"],["11:00","02:30"],["11:00","02:30"]]'::jsonb, 1, 'Busy', 'Free', now() - interval '35 minutes'),
  ('10000000-0000-4000-8000-050000000000', 'luckys-sports-tavern', 'Lucky''s Sports Tavern', '26 W Union St, Athens, OH 45701', 'Low-key sports tavern with darts, pool and cheap shots.', array['Sports / Pool','Cheap Drinks','Chill / No Line']::text[], 'Sports', '$', '[["12:00","02:30"],["15:00","02:30"],["15:00","02:30"],["15:00","02:30"],["15:00","02:30"],["12:00","02:30"],["12:00","02:30"]]'::jsonb, 0, 'Chill', 'Free', now() - interval '25 minutes'),
  ('10000000-0000-4000-8000-060000000000', 'broneys-alumni-grill', 'Broney''s Alumni Grill', '8 N Court St, Athens, OH 45701', 'Alumni favorite for burgers, beers and Bobcats games.', array['Late Night Food','Sports / Pool']::text[], 'Sports', '$$', '[["11:00","00:00"],["11:00","00:00"],["11:00","00:00"],["11:00","00:00"],["11:00","02:00"],["11:00","02:30"],["11:00","02:30"]]'::jsonb, null, null, null, null),
  ('10000000-0000-4000-8000-070000000000', 'jackie-os-public-house', 'Jackie O''s Public House', '24 W Union St, Athens, OH 45701', 'Athens'' own brewpub with house-made beer, a full kitchen and live local bands.', array['Live Music','Patio','Late Night Food']::text[], 'Live Band', '$$', '[["11:00","00:00"],["11:00","00:00"],["11:00","00:00"],["11:00","00:00"],["11:00","01:00"],["11:00","02:00"],["11:00","02:00"]]'::jsonb, 1, 'Busy', '$5', now() - interval '15 minutes'),
  ('10000000-0000-4000-8000-080000000000', 'stephens-on-court', 'Stephen''s on Court', '66 N Court St, Athens, OH 45701', 'Relaxed cocktail lounge, good for conversation and a quieter night.', array['Chill / No Line','Patio']::text[], 'Chill / Talking', '$$', '[null,["16:00","00:00"],["16:00","00:00"],["16:00","00:00"],["16:00","01:00"],["16:00","02:00"],["16:00","02:00"]]'::jsonb, 0, 'Chill', 'Free', now() - interval '45 minutes'),
  ('10000000-0000-4000-8000-090000000000', 'el-tenampa', 'El Tenampa', '20 S Court St, Athens, OH 45701', 'Mexican kitchen and bar with margaritas, tacos and a sunny patio.', array['Late Night Food','Cheap Drinks','Patio']::text[], 'Chill / Talking', '$', '[["11:00","22:00"],["11:00","22:00"],["11:00","22:00"],["11:00","22:00"],["11:00","23:00"],["11:00","00:00"],["11:00","00:00"]]'::jsonb, null, null, null, null),
  ('10000000-0000-4000-8000-0a0000000000', 'courtside', 'Courtside', '85 N Court St, Athens, OH 45701', 'Late-night pizza by the slice with a bar that keeps going till close.', array['Late Night Food','Cheap Drinks']::text[], 'TouchTunes / Jukebox', '$', '[["11:00","03:00"],["11:00","03:00"],["11:00","03:00"],["11:00","03:00"],["11:00","03:00"],["11:00","03:00"],["11:00","03:00"]]'::jsonb, 1, 'Busy', 'Free', now() - interval '30 minutes'),
  ('10000000-0000-4000-8000-0b0000000000', 'north-end', 'North End', '100 N Court St, Athens, OH 45701', 'End-of-Court spot mixing local bands early and DJs late.', array['Dance / DJ','Live Music']::text[], 'DJ / Dance', '$', '[null,null,["20:00","02:30"],["20:00","02:30"],["20:00","02:30"],["20:00","02:30"],["20:00","02:30"]]'::jsonb, 0, 'Busy', '$5', now() - interval '18 minutes'),
  ('10000000-0000-4000-8000-0c0000000000', 'the-ci', 'The CI', '43 N Court St, Athens, OH 45701', 'Loud, sweaty and fun. The CI is a go-to for dancing late.', array['Dance / DJ','Cheap Drinks']::text[], 'DJ / Dance', '$', '[null,null,null,["21:00","02:30"],["21:00","02:30"],["21:00","02:30"],["21:00","02:30"]]'::jsonb, 4, 'At Capacity', '$10', now() - interval '3 minutes'),
  ('10000000-0000-4000-8000-0d0000000000', 'smiling-skull-saloon', 'Smiling Skull Saloon', '108 W Union St, Athens, OH 45701', 'Dive bar legend. Cheap beer, rock on the jukebox and the occasional punk show.', array['Live Music','Cheap Drinks','Chill / No Line']::text[], 'TouchTunes / Jukebox', '$', '[["12:00","02:30"],["12:00","02:30"],["12:00","02:30"],["12:00","02:30"],["12:00","02:30"],["12:00","02:30"],["12:00","02:30"]]'::jsonb, null, null, null, null),
  ('10000000-0000-4000-8000-0e0000000000', 'pawpurrs', 'Pawpurrs', '37 N Court St, Athens, OH 45701', 'Cozy upstairs bar with acoustic sets and board games.', array['Live Music','Chill / No Line']::text[], 'Live Band', '$', '[null,["17:00","01:00"],["17:00","01:00"],["17:00","01:00"],["17:00","02:00"],["17:00","02:30"],["17:00","02:30"]]'::jsonb, 0, 'Chill', 'Free', now() - interval '50 minutes'),
  ('10000000-0000-4000-8000-0f0000000000', 'bobs', 'Bobs', '17 W State St, Athens, OH 45701', 'No-frills neighborhood bar. Cheap, friendly, never a line.', array['Cheap Drinks','Chill / No Line']::text[], 'TouchTunes / Jukebox', '$', '[["14:00","02:30"],["14:00","02:30"],["14:00","02:30"],["14:00","02:30"],["14:00","02:30"],["14:00","02:30"],["14:00","02:30"]]'::jsonb, null, null, null, null),
  ('10000000-0000-4000-8000-100000000000', 'the-j-bar', 'The J Bar', '29 S Court St, Athens, OH 45701', 'Small, dark and loud with a dance floor that fills up after midnight.', array['Dance / DJ']::text[], 'DJ / Dance', '$', '[null,null,null,["21:00","02:30"],["21:00","02:30"],["21:00","02:30"],["21:00","02:30"]]'::jsonb, 2, 'Busy', '$5', now() - interval '40 minutes'),
  ('10000000-0000-4000-8000-110000000000', 'overhang', 'Overhang', '71 N Court St, Athens, OH 45701', 'Covered patio bar overlooking Court Street, great for people-watching.', array['Patio','Chill / No Line']::text[], 'Chill / Talking', '$$', '[["15:00","00:00"],null,["16:00","00:00"],["16:00","00:00"],["16:00","02:00"],["14:00","02:30"],["14:00","02:30"]]'::jsonb, 1, 'Busy', 'Free', now() - interval '28 minutes'),
  ('10000000-0000-4000-8000-120000000000', 'cats-eye', 'Cat''s Eye', '50 N Court St, Athens, OH 45701', 'Intimate live-music room with cheap drinks and local acts.', array['Live Music','Chill / No Line']::text[], 'Live Band', '$', '[null,null,["19:00","02:30"],["19:00","02:30"],["19:00","02:30"],["19:00","02:30"],["19:00","02:30"]]'::jsonb, null, null, null, null),
  ('10000000-0000-4000-8000-130000000000', 'tonys-tavern', 'Tony''s Tavern', '7 N Court St, Athens, OH 45701', 'Old-school tavern with darts, pool and the best jukebox uptown.', array['Sports / Pool','Cheap Drinks','Chill / No Line']::text[], 'TouchTunes / Jukebox', '$', '[["12:00","02:30"],["12:00","02:30"],["12:00","02:30"],["12:00","02:30"],["12:00","02:30"],["12:00","02:30"],["12:00","02:30"]]'::jsonb, 0, 'Chill', 'Free', now() - interval '60 minutes')
on conflict (id) do nothing;

insert into public.deals (id, bar_id, title, category, days, time_label, price, details) values
  ('20000000-0000-4000-8000-010000000001', '10000000-0000-4000-8000-010000000000', '$2 Domestic Pints', 'Drink Special', '{4,5,6}'::smallint[], '9 PM–Close', '$2', 'Bud Light, Miller Lite, Coors Light pints.'),
  ('20000000-0000-4000-8000-010000000002', '10000000-0000-4000-8000-010000000000', 'Wing Night', 'Food Special', '{2}'::smallint[], 'All night', '60¢ wings', 'Traditional or boneless, any sauce.'),
  ('20000000-0000-4000-8000-010000000003', '10000000-0000-4000-8000-010000000000', 'Happy Hour Pitchers', 'Drink Special', '{0,1,2,3,4,5,6}'::smallint[], 'Daily 4–7 PM', '$7', 'Domestic pitchers.'),
  ('20000000-0000-4000-8000-020000000001', '10000000-0000-4000-8000-020000000000', '$3 Wells Before 11', 'Drink Special', '{4,5,6}'::smallint[], '8–11 PM', '$3', 'Any well drink.'),
  ('20000000-0000-4000-8000-020000000002', '10000000-0000-4000-8000-020000000000', 'No Cover Before 10', 'Promo/Cover Deal', '{5,6}'::smallint[], 'Before 10 PM', 'Free', 'Show up early, skip the cover.'),
  ('20000000-0000-4000-8000-030000000001', '10000000-0000-4000-8000-030000000000', '$4 Crystal Lemonade', 'Drink Special', '{3,4}'::smallint[], 'All night', '$4', 'House vodka lemonade.'),
  ('20000000-0000-4000-8000-030000000002', '10000000-0000-4000-8000-030000000000', 'Ladies Free Before 11', 'Promo/Cover Deal', '{5}'::smallint[], 'Before 11 PM', 'Free', 'Free cover before 11.'),
  ('20000000-0000-4000-8000-040000000001', '10000000-0000-4000-8000-040000000000', 'Bucket of 5 Domestics', 'Drink Special', '{0,6}'::smallint[], 'Game days', '$12', 'Five bottles on ice.'),
  ('20000000-0000-4000-8000-040000000002', '10000000-0000-4000-8000-040000000000', 'Half-Price Apps', 'Food Special', '{1,2,3,4}'::smallint[], 'Daily 4–7 PM', '50% off', 'All appetizers.'),
  ('20000000-0000-4000-8000-050000000001', '10000000-0000-4000-8000-050000000000', '$2.50 Fireball Shots', 'Drink Special', '{0,1,2,3,4,5,6}'::smallint[], 'Daily', '$2.50', 'All day, every day.'),
  ('20000000-0000-4000-8000-050000000002', '10000000-0000-4000-8000-050000000000', 'Dart League Night', 'Promo/Cover Deal', '{3}'::smallint[], '8 PM', '$1 off drafts', 'For dart league players.'),
  ('20000000-0000-4000-8000-060000000001', '10000000-0000-4000-8000-060000000000', 'Burger & a Beer', 'Food Special', '{1}'::smallint[], 'All day', '$10', 'Classic burger plus a domestic draft.'),
  ('20000000-0000-4000-8000-060000000002', '10000000-0000-4000-8000-060000000000', 'Trivia Tuesday Pitchers', 'Drink Special', '{2}'::smallint[], '8–10 PM', '$8', 'Domestic pitchers during trivia.'),
  ('20000000-0000-4000-8000-070000000001', '10000000-0000-4000-8000-070000000000', 'House Pint Happy Hour', 'Drink Special', '{1,2,3,4,5}'::smallint[], 'Daily 4–6 PM', '$4', 'Any house draft.'),
  ('20000000-0000-4000-8000-070000000002', '10000000-0000-4000-8000-070000000000', 'Pizza & Pint', 'Food Special', '{3}'::smallint[], 'All day', '$14', 'Personal pizza plus a house pint.'),
  ('20000000-0000-4000-8000-080000000001', '10000000-0000-4000-8000-080000000000', '$6 Signature Cocktails', 'Drink Special', '{1,2,3,4,5}'::smallint[], 'Daily 4–7 PM', '$6', 'Old fashioned, mule or espresso martini.'),
  ('20000000-0000-4000-8000-090000000001', '10000000-0000-4000-8000-090000000000', 'Taco Tuesday', 'Food Special', '{2}'::smallint[], 'All day', '$1.75 tacos', 'Street tacos, any meat.'),
  ('20000000-0000-4000-8000-090000000002', '10000000-0000-4000-8000-090000000000', 'Jumbo Margaritas', 'Drink Special', '{4,5}'::smallint[], 'All day', '$7', '32 oz house margaritas.'),
  ('20000000-0000-4000-8000-0a0000000001', '10000000-0000-4000-8000-0a0000000000', '$2 Slices After Midnight', 'Food Special', '{4,5,6}'::smallint[], '12–3 AM', '$2', 'Cheese or pepperoni.'),
  ('20000000-0000-4000-8000-0a0000000002', '10000000-0000-4000-8000-0a0000000000', 'Pizza + Pitcher', 'Food Special', '{0,1,2,3}'::smallint[], 'All night', '$18', 'Large one-topping and a domestic pitcher.'),
  ('20000000-0000-4000-8000-0b0000000001', '10000000-0000-4000-8000-0b0000000000', '$1 Off All Drafts', 'Drink Special', '{2,3,4}'::smallint[], 'Before 11 PM', '$1 off', 'Every draft beer.'),
  ('20000000-0000-4000-8000-0c0000000001', '10000000-0000-4000-8000-0c0000000000', '$2 Shot Specials', 'Drink Special', '{3,4}'::smallint[], '9–11 PM', '$2', 'Rotating shot of the night.'),
  ('20000000-0000-4000-8000-0d0000000001', '10000000-0000-4000-8000-0d0000000000', '$2.50 PBR Tallboys', 'Drink Special', '{0,1,2,3,4,5,6}'::smallint[], 'Daily', '$2.50', 'Always.'),
  ('20000000-0000-4000-8000-0e0000000001', '10000000-0000-4000-8000-0e0000000000', 'Board Game Night', 'Promo/Cover Deal', '{1}'::smallint[], '7 PM', '$1 off ciders', 'Bring friends, games provided.'),
  ('20000000-0000-4000-8000-0f0000000001', '10000000-0000-4000-8000-0f0000000000', '$1.50 Domestic Cans', 'Drink Special', '{1,2,3}'::smallint[], 'All night', '$1.50', 'Cheapest beer on the block.'),
  ('20000000-0000-4000-8000-100000000001', '10000000-0000-4000-8000-100000000000', '$3 Vodka Mixers', 'Drink Special', '{5,6}'::smallint[], 'Before midnight', '$3', 'Any mixer.'),
  ('20000000-0000-4000-8000-110000000001', '10000000-0000-4000-8000-110000000000', 'Patio Pitchers', 'Drink Special', '{5,6,0}'::smallint[], '2–6 PM', '$10', 'Craft or domestic.'),
  ('20000000-0000-4000-8000-110000000002', '10000000-0000-4000-8000-110000000000', 'Wing Basket + Draft', 'Food Special', '{4}'::smallint[], 'All day', '$11', ''),
  ('20000000-0000-4000-8000-120000000001', '10000000-0000-4000-8000-120000000000', 'Show Night Drafts', 'Drink Special', '{4,5,6}'::smallint[], 'During shows', '$3', 'Drafts during live sets.'),
  ('20000000-0000-4000-8000-130000000001', '10000000-0000-4000-8000-130000000000', '$2 Drafts', 'Drink Special', '{0,1,2,3,4,5,6}'::smallint[], 'Daily 4–7 PM', '$2', 'Domestic drafts.')
on conflict (id) do nothing;

-- Events are scheduled relative to tonight; re-running refreshes their dates.
insert into public.events (id, bar_id, title, category, starts_at, cover, description) values
  ('30000000-0000-4000-8000-010000000001', '10000000-0000-4000-8000-010000000000', '8-Ball Pool Tournament', 'Pool / Dart Tournament', (((((now() at time zone 'America/New_York') - interval '4 hours')::date) + 0) + time '21:00') at time zone 'America/New_York', '$5 entry', 'Double elimination, winner takes the pot.'),
  ('30000000-0000-4000-8000-010000000002', '10000000-0000-4000-8000-010000000000', 'Sunday Football Watch Party', 'Watch Party', (((((now() at time zone 'America/New_York') - interval '4 hours')::date) + 2) + time '13:00') at time zone 'America/New_York', 'Free', 'Every game on every screen.'),
  ('30000000-0000-4000-8000-020000000001', '10000000-0000-4000-8000-020000000000', 'DJ Kilo — Throwback Night', 'DJ Set', (((((now() at time zone 'America/New_York') - interval '4 hours')::date) + 0) + time '22:00') at time zone 'America/New_York', '$5', '2000s and 2010s hits all night.'),
  ('30000000-0000-4000-8000-020000000002', '10000000-0000-4000-8000-020000000000', 'DJ Kilo — Saturday Takeover', 'DJ Set', (((((now() at time zone 'America/New_York') - interval '4 hours')::date) + 1) + time '22:00') at time zone 'America/New_York', '$5', 'Top 40 and house.'),
  ('30000000-0000-4000-8000-030000000001', '10000000-0000-4000-8000-030000000000', 'Saturday Night Dance Party', 'DJ Set', (((((now() at time zone 'America/New_York') - interval '4 hours')::date) + 1) + time '22:00') at time zone 'America/New_York', '$5', 'Two rooms, two DJs.'),
  ('30000000-0000-4000-8000-040000000001', '10000000-0000-4000-8000-040000000000', 'Bobcats Basketball Watch Party', 'Watch Party', (((((now() at time zone 'America/New_York') - interval '4 hours')::date) + 1) + time '19:00') at time zone 'America/New_York', 'Free', 'Sound on for the game.'),
  ('30000000-0000-4000-8000-050000000001', '10000000-0000-4000-8000-050000000000', 'Steel-Tip Dart Tournament', 'Pool / Dart Tournament', (((((now() at time zone 'America/New_York') - interval '4 hours')::date) + 5) + time '20:00') at time zone 'America/New_York', '$10 entry', 'Blind draw doubles.'),
  ('30000000-0000-4000-8000-060000000001', '10000000-0000-4000-8000-060000000000', 'Alumni Grill Trivia', 'Trivia', (((((now() at time zone 'America/New_York') - interval '4 hours')::date) + 4) + time '20:00') at time zone 'America/New_York', 'Free', 'Teams up to 6. Prizes for top 3.'),
  ('30000000-0000-4000-8000-070000000001', '10000000-0000-4000-8000-070000000000', 'Live: The Hocking Valley Ramblers', 'Live Music', (((((now() at time zone 'America/New_York') - interval '4 hours')::date) + 0) + time '21:30') at time zone 'America/New_York', '$5', 'Bluegrass and Americana from local favorites.'),
  ('30000000-0000-4000-8000-070000000002', '10000000-0000-4000-8000-070000000000', 'Open Mic Night', 'Live Music', (((((now() at time zone 'America/New_York') - interval '4 hours')::date) + 4) + time '20:00') at time zone 'America/New_York', 'Free', 'Sign up at the bar from 7:30.'),
  ('30000000-0000-4000-8000-080000000001', '10000000-0000-4000-8000-080000000000', 'Jazz Trio Night', 'Live Music', (((((now() at time zone 'America/New_York') - interval '4 hours')::date) + 6) + time '20:00') at time zone 'America/New_York', 'Free', 'Standards and soft jazz.'),
  ('30000000-0000-4000-8000-0b0000000001', '10000000-0000-4000-8000-0b0000000000', 'Local Band Showcase', 'Live Music', (((((now() at time zone 'America/New_York') - interval '4 hours')::date) + 0) + time '21:00') at time zone 'America/New_York', '$5', 'Three Athens bands, then DJ till close.'),
  ('30000000-0000-4000-8000-0c0000000001', '10000000-0000-4000-8000-0c0000000000', 'DJ Night: Club Classics', 'DJ Set', (((((now() at time zone 'America/New_York') - interval '4 hours')::date) + 0) + time '22:30') at time zone 'America/New_York', '$10', 'Hip-hop and club classics.'),
  ('30000000-0000-4000-8000-0d0000000001', '10000000-0000-4000-8000-0d0000000000', 'Punk Night: 3 Bands', 'Live Music', (((((now() at time zone 'America/New_York') - interval '4 hours')::date) + 1) + time '21:00') at time zone 'America/New_York', '$5', 'Loud. Bring earplugs.'),
  ('30000000-0000-4000-8000-0e0000000001', '10000000-0000-4000-8000-0e0000000000', 'Acoustic Sunday', 'Live Music', (((((now() at time zone 'America/New_York') - interval '4 hours')::date) + 2) + time '19:00') at time zone 'America/New_York', 'Free', 'Singer-songwriters.'),
  ('30000000-0000-4000-8000-100000000001', '10000000-0000-4000-8000-100000000000', 'Latin Night', 'DJ Set', (((((now() at time zone 'America/New_York') - interval '4 hours')::date) + 0) + time '22:00') at time zone 'America/New_York', '$5', 'Reggaeton, salsa and bachata.'),
  ('30000000-0000-4000-8000-110000000001', '10000000-0000-4000-8000-110000000000', 'Trivia on the Patio', 'Trivia', (((((now() at time zone 'America/New_York') - interval '4 hours')::date) + 5) + time '20:00') at time zone 'America/New_York', 'Free', 'Heaters on, prizes for first place.'),
  ('30000000-0000-4000-8000-120000000001', '10000000-0000-4000-8000-120000000000', 'Indie Night: The Ridges', 'Live Music', (((((now() at time zone 'America/New_York') - interval '4 hours')::date) + 0) + time '21:00') at time zone 'America/New_York', '$3', 'Local indie rock.'),
  ('30000000-0000-4000-8000-130000000001', '10000000-0000-4000-8000-130000000000', 'Cornhole & Darts Night', 'Pool / Dart Tournament', (((((now() at time zone 'America/New_York') - interval '4 hours')::date) + 3) + time '20:00') at time zone 'America/New_York', 'Free', 'Walk-ins welcome.')
on conflict (id) do update set starts_at = excluded.starts_at;

insert into public.menu_items (id, bar_id, category, name, price, description, sort_order) values
  ('40000000-0000-4000-8000-010000000001', '10000000-0000-4000-8000-010000000000', 'Food', 'Pub Burger', 9.5, 'Half-pound burger, cheddar, fries.', 0),
  ('40000000-0000-4000-8000-010000000002', '10000000-0000-4000-8000-010000000000', 'Food', 'Loaded Tots', 7, 'Cheese, bacon, jalapeños, ranch.', 1),
  ('40000000-0000-4000-8000-010000000003', '10000000-0000-4000-8000-010000000000', 'Drinks', 'Domestic Pitcher', 9, 'Bud Light, Miller Lite or Coors Light.', 2),
  ('40000000-0000-4000-8000-010000000004', '10000000-0000-4000-8000-010000000000', 'Drinks', 'Long Island', 6, 'House pour.', 3),
  ('40000000-0000-4000-8000-020000000001', '10000000-0000-4000-8000-020000000000', 'Drinks', 'Well Drink', 4, 'Vodka, rum, gin or whiskey.', 0),
  ('40000000-0000-4000-8000-020000000002', '10000000-0000-4000-8000-020000000000', 'Drinks', 'Red Brick Bomb', 5, 'House energy bomb.', 1),
  ('40000000-0000-4000-8000-020000000003', '10000000-0000-4000-8000-020000000000', 'Drinks', 'White Claw', 4.5, 'Assorted flavors.', 2),
  ('40000000-0000-4000-8000-030000000001', '10000000-0000-4000-8000-030000000000', 'Drinks', 'Crystal Lemonade', 6, 'Vodka, lemonade, splash of cranberry.', 0),
  ('40000000-0000-4000-8000-030000000002', '10000000-0000-4000-8000-030000000000', 'Drinks', 'Draft Beer', 4, 'Rotating domestic and craft.', 1),
  ('40000000-0000-4000-8000-040000000001', '10000000-0000-4000-8000-040000000000', 'Food', '10 Wings', 12, 'Buffalo, BBQ, garlic parm or dry rub.', 0),
  ('40000000-0000-4000-8000-040000000002', '10000000-0000-4000-8000-040000000000', 'Food', 'Pigskin Nachos', 10, 'Pulled pork, queso, pico.', 1),
  ('40000000-0000-4000-8000-040000000003', '10000000-0000-4000-8000-040000000000', 'Food', 'Chicken Tenders', 9, 'With fries and two sauces.', 2),
  ('40000000-0000-4000-8000-040000000004', '10000000-0000-4000-8000-040000000000', 'Drinks', 'Bucket of 5', 15, 'Domestic bottles.', 3),
  ('40000000-0000-4000-8000-050000000001', '10000000-0000-4000-8000-050000000000', 'Food', 'Pretzel Bites', 6, 'Beer cheese dip.', 0),
  ('40000000-0000-4000-8000-050000000002', '10000000-0000-4000-8000-050000000000', 'Drinks', 'Fireball Shot', 2.5, '', 1),
  ('40000000-0000-4000-8000-050000000003', '10000000-0000-4000-8000-050000000000', 'Drinks', 'Draft Domestic', 3, '16 oz.', 2),
  ('40000000-0000-4000-8000-060000000001', '10000000-0000-4000-8000-060000000000', 'Food', 'Alumni Burger', 11, 'Bacon, cheddar, onion ring.', 0),
  ('40000000-0000-4000-8000-060000000002', '10000000-0000-4000-8000-060000000000', 'Food', 'Philly Cheesesteak', 12, 'Peppers, onions, provolone.', 1),
  ('40000000-0000-4000-8000-060000000003', '10000000-0000-4000-8000-060000000000', 'Drinks', 'Craft Draft', 6, 'Rotating Ohio taps.', 2),
  ('40000000-0000-4000-8000-070000000001', '10000000-0000-4000-8000-070000000000', 'Food', 'Brewpub Burger', 14, 'Local beef, smoked gouda, house pickles.', 0),
  ('40000000-0000-4000-8000-070000000002', '10000000-0000-4000-8000-070000000000', 'Food', 'Wood-Fired Margherita', 13, 'San Marzano, fresh mozzarella, basil.', 1),
  ('40000000-0000-4000-8000-070000000003', '10000000-0000-4000-8000-070000000000', 'Drinks', 'House IPA (pint)', 6, 'Brewed down the street.', 2),
  ('40000000-0000-4000-8000-070000000004', '10000000-0000-4000-8000-070000000000', 'Drinks', 'Flight of 4', 10, 'Pick any four house beers.', 3),
  ('40000000-0000-4000-8000-080000000001', '10000000-0000-4000-8000-080000000000', 'Drinks', 'Old Fashioned', 9, 'Bourbon, demerara, bitters.', 0),
  ('40000000-0000-4000-8000-080000000002', '10000000-0000-4000-8000-080000000000', 'Drinks', 'Espresso Martini', 10, 'Vodka, espresso, coffee liqueur.', 1),
  ('40000000-0000-4000-8000-080000000003', '10000000-0000-4000-8000-080000000000', 'Food', 'Charcuterie Board', 15, 'Cured meats, cheeses, crackers.', 2),
  ('40000000-0000-4000-8000-090000000001', '10000000-0000-4000-8000-090000000000', 'Food', 'Street Tacos (3)', 9, 'Asada, pastor or chicken.', 0),
  ('40000000-0000-4000-8000-090000000002', '10000000-0000-4000-8000-090000000000', 'Food', 'Burrito Supreme', 12, 'Rice, beans, cheese, sour cream.', 1),
  ('40000000-0000-4000-8000-090000000003', '10000000-0000-4000-8000-090000000000', 'Food', 'Chips & Queso', 6, '', 2),
  ('40000000-0000-4000-8000-090000000004', '10000000-0000-4000-8000-090000000000', 'Drinks', 'House Margarita', 6, 'Lime, frozen or on the rocks.', 3),
  ('40000000-0000-4000-8000-0a0000000001', '10000000-0000-4000-8000-0a0000000000', 'Food', 'Slice (Cheese)', 3, '', 0),
  ('40000000-0000-4000-8000-0a0000000002', '10000000-0000-4000-8000-0a0000000000', 'Food', 'Large 1-Topping', 15, '16 inch.', 1),
  ('40000000-0000-4000-8000-0a0000000003', '10000000-0000-4000-8000-0a0000000000', 'Food', 'Breadsticks', 6, 'With garlic butter and marinara.', 2),
  ('40000000-0000-4000-8000-0a0000000004', '10000000-0000-4000-8000-0a0000000000', 'Drinks', 'Domestic Pitcher', 8, '', 3),
  ('40000000-0000-4000-8000-0b0000000001', '10000000-0000-4000-8000-0b0000000000', 'Drinks', 'Draft Beer', 4, '', 0),
  ('40000000-0000-4000-8000-0b0000000002', '10000000-0000-4000-8000-0b0000000000', 'Drinks', 'Vodka Red Bull', 7, '', 1),
  ('40000000-0000-4000-8000-0c0000000001', '10000000-0000-4000-8000-0c0000000000', 'Drinks', 'Shot of the Night', 3, '', 0),
  ('40000000-0000-4000-8000-0c0000000002', '10000000-0000-4000-8000-0c0000000000', 'Drinks', 'Long Island', 7, '', 1),
  ('40000000-0000-4000-8000-0d0000000001', '10000000-0000-4000-8000-0d0000000000', 'Drinks', 'PBR Tallboy', 2.5, '', 0),
  ('40000000-0000-4000-8000-0d0000000002', '10000000-0000-4000-8000-0d0000000000', 'Drinks', 'Whiskey Shot', 4, 'House whiskey.', 1),
  ('40000000-0000-4000-8000-0e0000000001', '10000000-0000-4000-8000-0e0000000000', 'Drinks', 'Hard Cider', 5, '', 0),
  ('40000000-0000-4000-8000-0e0000000002', '10000000-0000-4000-8000-0e0000000000', 'Food', 'Soft Pretzel', 5, 'Honey mustard.', 1),
  ('40000000-0000-4000-8000-0f0000000001', '10000000-0000-4000-8000-0f0000000000', 'Drinks', 'Domestic Can', 2, '', 0),
  ('40000000-0000-4000-8000-100000000001', '10000000-0000-4000-8000-100000000000', 'Drinks', 'Vodka Mixer', 5, '', 0),
  ('40000000-0000-4000-8000-110000000001', '10000000-0000-4000-8000-110000000000', 'Food', 'Wing Basket', 10, '8 wings with fries.', 0),
  ('40000000-0000-4000-8000-110000000002', '10000000-0000-4000-8000-110000000000', 'Drinks', 'Craft Pitcher', 14, '', 1),
  ('40000000-0000-4000-8000-120000000001', '10000000-0000-4000-8000-120000000000', 'Drinks', 'Draft', 4, '', 0),
  ('40000000-0000-4000-8000-130000000001', '10000000-0000-4000-8000-130000000000', 'Drinks', 'Domestic Draft', 3, '', 0),
  ('40000000-0000-4000-8000-130000000002', '10000000-0000-4000-8000-130000000000', 'Food', 'Hot Dog', 3, '', 1)
on conflict (id) do nothing;

-- Sample crowd reports & vibe checks; re-running the file makes them fresh again.
insert into public.wait_reports (id, bar_id, user_id, bucket, created_at) values
  ('50000000-0000-4000-8000-010000000001', '10000000-0000-4000-8000-010000000000', null, 2, now() - interval '8 minutes'),
  ('50000000-0000-4000-8000-010000000002', '10000000-0000-4000-8000-010000000000', null, 2, now() - interval '25 minutes'),
  ('50000000-0000-4000-8000-010000000003', '10000000-0000-4000-8000-010000000000', null, 1, now() - interval '50 minutes'),
  ('50000000-0000-4000-8000-020000000001', '10000000-0000-4000-8000-020000000000', null, 3, now() - interval '4 minutes'),
  ('50000000-0000-4000-8000-020000000002', '10000000-0000-4000-8000-020000000000', null, 4, now() - interval '18 minutes'),
  ('50000000-0000-4000-8000-020000000003', '10000000-0000-4000-8000-020000000000', null, 3, now() - interval '33 minutes'),
  ('50000000-0000-4000-8000-020000000004', '10000000-0000-4000-8000-020000000000', null, 3, now() - interval '70 minutes'),
  ('50000000-0000-4000-8000-030000000001', '10000000-0000-4000-8000-030000000000', null, 2, now() - interval '14 minutes'),
  ('50000000-0000-4000-8000-030000000002', '10000000-0000-4000-8000-030000000000', null, 3, now() - interval '40 minutes'),
  ('50000000-0000-4000-8000-040000000001', '10000000-0000-4000-8000-040000000000', null, 1, now() - interval '20 minutes'),
  ('50000000-0000-4000-8000-050000000001', '10000000-0000-4000-8000-050000000000', null, 0, now() - interval '22 minutes'),
  ('50000000-0000-4000-8000-050000000002', '10000000-0000-4000-8000-050000000000', null, 0, now() - interval '55 minutes'),
  ('50000000-0000-4000-8000-060000000001', '10000000-0000-4000-8000-060000000000', null, 1, now() - interval '40 minutes'),
  ('50000000-0000-4000-8000-070000000001', '10000000-0000-4000-8000-070000000000', null, 1, now() - interval '10 minutes'),
  ('50000000-0000-4000-8000-070000000002', '10000000-0000-4000-8000-070000000000', null, 2, now() - interval '30 minutes'),
  ('50000000-0000-4000-8000-090000000001', '10000000-0000-4000-8000-090000000000', null, 0, now() - interval '60 minutes'),
  ('50000000-0000-4000-8000-0a0000000001', '10000000-0000-4000-8000-0a0000000000', null, 1, now() - interval '5 minutes'),
  ('50000000-0000-4000-8000-0b0000000001', '10000000-0000-4000-8000-0b0000000000', null, 3, now() - interval '7 minutes'),
  ('50000000-0000-4000-8000-0b0000000002', '10000000-0000-4000-8000-0b0000000000', null, 2, now() - interval '21 minutes'),
  ('50000000-0000-4000-8000-0b0000000003', '10000000-0000-4000-8000-0b0000000000', null, 3, now() - interval '38 minutes'),
  ('50000000-0000-4000-8000-0c0000000001', '10000000-0000-4000-8000-0c0000000000', null, 4, now() - interval '6 minutes'),
  ('50000000-0000-4000-8000-0c0000000002', '10000000-0000-4000-8000-0c0000000000', null, 4, now() - interval '16 minutes'),
  ('50000000-0000-4000-8000-0c0000000003', '10000000-0000-4000-8000-0c0000000000', null, 3, now() - interval '29 minutes'),
  ('50000000-0000-4000-8000-0f0000000001', '10000000-0000-4000-8000-0f0000000000', null, 0, now() - interval '35 minutes'),
  ('50000000-0000-4000-8000-100000000001', '10000000-0000-4000-8000-100000000000', null, 2, now() - interval '26 minutes'),
  ('50000000-0000-4000-8000-110000000001', '10000000-0000-4000-8000-110000000000', null, 1, now() - interval '32 minutes'),
  ('50000000-0000-4000-8000-130000000001', '10000000-0000-4000-8000-130000000000', null, 0, now() - interval '45 minutes')
on conflict (id) do update set created_at = excluded.created_at;

insert into public.vibe_checks (id, bar_id, user_id, author_name, crowd_level, music, caption, created_at) values
  ('60000000-0000-4000-8000-010000000001', '10000000-0000-4000-8000-010000000000', null, 'Jordan', 'Lively', 'TouchTunes / Jukebox', 'Pool tourney starting, every table taken 🎱', now() - interval '15 minutes'),
  ('60000000-0000-4000-8000-020000000001', '10000000-0000-4000-8000-020000000000', null, 'Maya', 'Packed', 'DJ / Dance', 'Line wraps past the corner. Worth it, DJ is going off', now() - interval '10 minutes'),
  ('60000000-0000-4000-8000-020000000002', '10000000-0000-4000-8000-020000000000', null, 'Chris', 'Lively', 'DJ / Dance', 'Throwback set hitting 🔥', now() - interval '45 minutes'),
  ('60000000-0000-4000-8000-030000000001', '10000000-0000-4000-8000-030000000000', null, 'Sam', 'Warming Up', 'DJ / Dance', 'Patio is chill, back room filling up', now() - interval '30 minutes'),
  ('60000000-0000-4000-8000-050000000001', '10000000-0000-4000-8000-050000000000', null, 'Tyler', 'Warming Up', 'Sports', 'Open dartboards, no line at all', now() - interval '28 minutes'),
  ('60000000-0000-4000-8000-070000000001', '10000000-0000-4000-8000-070000000000', null, 'Ava', 'Lively', 'Live Band', 'Ramblers soundcheck sounds great, grab a table now', now() - interval '20 minutes'),
  ('60000000-0000-4000-8000-080000000001', '10000000-0000-4000-8000-080000000000', null, 'Priya', 'Warming Up', 'Chill / Talking', 'Actually able to hear each other. Rare.', now() - interval '50 minutes'),
  ('60000000-0000-4000-8000-0b0000000001', '10000000-0000-4000-8000-0b0000000000', null, 'Devin', 'Packed', 'Live Band', 'Bouncer says no wait but the line is out the door lol', now() - interval '9 minutes'),
  ('60000000-0000-4000-8000-0c0000000001', '10000000-0000-4000-8000-0c0000000000', null, 'Nia', 'Packed', 'DJ / Dance', 'At capacity, one in one out. Dance floor is wild', now() - interval '12 minutes'),
  ('60000000-0000-4000-8000-100000000001', '10000000-0000-4000-8000-100000000000', null, 'Luis', 'Lively', 'DJ / Dance', 'Latin night is ON', now() - interval '35 minutes'),
  ('60000000-0000-4000-8000-120000000001', '10000000-0000-4000-8000-120000000000', null, 'Emma', 'Warming Up', 'Live Band', 'Band setting up, plenty of room', now() - interval '55 minutes'),
  ('60000000-0000-4000-8000-130000000001', '10000000-0000-4000-8000-130000000000', null, 'Ben', 'Dead', 'TouchTunes / Jukebox', 'Quiet pregame spot, darts open', now() - interval '140 minutes')
on conflict (id) do update set created_at = excluded.created_at;
-- @@SEED_END@@

-- ─── Make yourself a Super Admin (run after you sign up in the app) ────────
-- update public.profiles set role = 'super_admin' where email = 'you@example.com';
