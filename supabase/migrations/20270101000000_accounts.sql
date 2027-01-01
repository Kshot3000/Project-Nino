-- Accounts, syncing and home links for the realtor tools. See supabase/README.md.
-- Two rules hold everywhere: a realtor reaches only their own rows and photos, and the public reaches one home at a time, by its code, through open_home().


-- ---- A realtor's private work: homes with their visitors and offers, people to call, showings

create table public.desks (
  owner uuid primary key references auth.users on delete cascade,
  rev bigint not null default 0
);
create table public.items (
  owner uuid not null references auth.users on delete cascade,
  kind text not null check (kind in ('home', 'people', 'visits', 'me', 'pic')),
  id text not null check (id ~ '^[A-Za-z0-9_-]{1,60}$'),
  data jsonb,               -- null once it is deleted, so nothing about a removed home or its visitors stays
  rev bigint not null,
  changed timestamptz not null default now(),
  primary key (owner, kind, id),
  check (data is null or pg_column_size(data) < 2000000)
);
create index items_rev on public.items (owner, rev);
alter table public.desks enable row level security;
alter table public.items enable row level security;
revoke all on public.desks, public.items from anon, authenticated;
grant select on public.items to authenticated;
create policy "own items" on public.items for select to authenticated using (owner = (select auth.uid()));

-- The only way to write an item. It saves only when the caller has seen the newest version (was = its rev, 0 for a new one); otherwise it changes
-- nothing and hands back the newest, so two devices can't overwrite each other. Locking the desk row keeps rev in order for one realtor.
create function public.put_item(p_kind text, p_id text, p_data jsonb, p_was bigint) returns table (saved boolean, rev bigint, data jsonb)
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); now_at public.items; next bigint;
begin
  if me is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  insert into public.desks (owner) values (me) on conflict do nothing;
  perform 1 from public.desks d where d.owner = me for update;
  select * into now_at from public.items i where i.owner = me and i.kind = p_kind and i.id = p_id;
  if coalesce(now_at.rev, 0) <> p_was then return query select false, coalesce(now_at.rev, 0), now_at.data; return; end if;
  if now_at.rev is null and (select count(*) from public.items i where i.owner = me) >= 20000 then raise exception 'This account is full' using errcode = '54000'; end if;
  update public.desks d set rev = d.rev + 1 where d.owner = me returning d.rev into next;
  insert into public.items as i (owner, kind, id, data, rev) values (me, p_kind, p_id, p_data, next)
    on conflict (owner, kind, id) do update set data = excluded.data, rev = excluded.rev, changed = now();
  return query select true, next, p_data;
end $$;

create schema private;  -- for the rules themselves. The website can't call anything in here
revoke all on schema private from public;
grant usage on schema private to authenticated;

-- ---- A home's own web page

-- Only these fields may ever reach a public page. Anything else, such as visitors, offers, what is owed or a new field nobody thought about, is refused here,
-- whatever the website sends. To show a new field, add it here and in publicHome() in show/src/desk/public.js.
create function private.only_keys(list jsonb, most int, keys text[]) returns boolean language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(list) = 'array' then jsonb_array_length(list) <= most and not exists (select 1 from jsonb_array_elements(list) o
    where case when jsonb_typeof(o) = 'object' then o - keys <> '{}'::jsonb or exists (select 1 from jsonb_each(o) e where e.key <> 'doors' and jsonb_typeof(e.value) not in ('string', 'number')) else true end) else false end
$$;
create function public.only_public(d jsonb) returns boolean language sql immutable set search_path = '' as $$
  select coalesce(jsonb_typeof(d) = 'object' and pg_column_size(d) < 200000
    and d - array['address','town','price','beds','baths','sqft','year','kind','status','features','open','tax','hoa','listing','sample','agent','rooms','schools','trips'] = '{}'::jsonb
    and jsonb_typeof(d->'agent') = 'object' and (d->'agent') - array['name','firm','phone','email','color'] = '{}'::jsonb
    and not exists (select 1 from jsonb_each(d) e where e.key not in ('agent','rooms','sample','schools','trips') and jsonb_typeof(e.value) <> 'string')
    and not exists (select 1 from jsonb_each(d->'agent') e where jsonb_typeof(e.value) <> 'string')
    and private.only_keys(d->'schools', 40, array['name','miles']) and private.only_keys(d->'trips', 20, array['to','mins','how'])
    and private.only_keys(d->'rooms', 60, array['id','name','pic','bare','w','h','doors'])
    and case when jsonb_typeof(d->'rooms') = 'array' then not exists (select 1 from jsonb_array_elements(d->'rooms') r where not private.only_keys(r->'doors', 12, array['x','y','to','say'])) else false end, false)
$$;
create table public.pages (
  code text primary key default substr(replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''), 1, 20) check (code ~ '^[0-9a-f]{20}$'),
  owner uuid not null default auth.uid() references auth.users on delete cascade,
  home text not null check (home ~ '^[A-Za-z0-9_-]{1,60}$'),
  data jsonb check (data is null or public.only_public(data)),   -- null: the link exists but shows nothing
  changed timestamptz not null default now(),
  unique (owner, home)
);
alter table public.pages enable row level security;
revoke all on public.pages from anon, authenticated;
-- code and owner can't be chosen or changed from the website
grant select, delete on public.pages to authenticated;
grant insert (home, data), update (data, changed) on public.pages to authenticated;
create policy "own pages" on public.pages for all to authenticated using (owner = (select auth.uid())) with check (owner = (select auth.uid()));

-- What a buyer's browser calls. It needs the code, so nobody can list homes or owners.
create function public.open_home(p_code text) returns jsonb language sql stable security definer set search_path = '' as $$
  select p.data from public.pages p where p.code = p_code and p.data is not null
$$;

-- ---- Photos. 'photos' is private: <owner>/<photo>-<version>. 'homes' holds the smaller copies on a shared page: <code>/<photo>-<version>.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('photos', 'photos', false, 5000000, array['image/jpeg', 'image/png', 'image/webp']),
  ('homes', 'homes', true, 2000000, array['image/jpeg']);
create function private.has_room() returns boolean language sql stable security definer set search_path = '' as $$
  select count(*) < 5000 from storage.objects o where o.owner_id = (select auth.uid())::text
$$;
create function private.my_page(p_code text) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.pages p where p.code = p_code and p.owner = (select auth.uid()))
$$;
revoke all on all functions in schema private from public;
grant execute on all functions in schema private to authenticated;
create policy "own photos: see" on storage.objects for select to authenticated using (bucket_id = 'photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "own photos: add" on storage.objects for insert to authenticated with check (bucket_id = 'photos' and (storage.foldername(name))[1] = (select auth.uid())::text and private.has_room());
create policy "own photos: remove" on storage.objects for delete to authenticated using (bucket_id = 'photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "own page photos: see" on storage.objects for select to authenticated using (bucket_id = 'homes' and private.my_page((storage.foldername(name))[1]));
create policy "own page photos: add" on storage.objects for insert to authenticated with check (bucket_id = 'homes' and private.my_page((storage.foldername(name))[1]) and private.has_room());
create policy "own page photos: remove" on storage.objects for delete to authenticated using (bucket_id = 'homes' and private.my_page((storage.foldername(name))[1]));

-- ---- Who may make an account: the emails on this list, in small letters. One row with * opens it to everyone.

create table private.invited (email text primary key check (email = lower(email)));
alter table private.invited enable row level security;
create function private.only_invited() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from private.invited i where i.email in (lower(new.email), '*')) then raise exception 'not on the list' using errcode = '42501'; end if;
  return new;
end $$;
revoke all on function private.only_invited() from public;
create trigger only_invited before insert on auth.users for each row execute function private.only_invited();

-- ---- Leaving. The website removes the photos first, because files can only be deleted through the storage service.

create function public.delete_me() returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  if exists (select 1 from storage.objects o where o.owner_id = auth.uid()::text) then raise exception 'Remove the photos first' using errcode = '55000'; end if;
  delete from auth.users u where u.id = auth.uid();
end $$;

-- Postgres lets everyone run a new function unless told otherwise
revoke all on function public.put_item(text, text, jsonb, bigint), public.only_public(jsonb), public.open_home(text), public.delete_me() from public, anon, authenticated;
grant execute on function public.put_item(text, text, jsonb, bigint), public.delete_me(), public.only_public(jsonb) to authenticated;
grant execute on function public.open_home(text) to anon, authenticated;
