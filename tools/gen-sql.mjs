// Generates sql/schema.sql and sql/reset.sql from js/seed.js.
// Run from the project folder:  node tools/gen-sql.mjs
import { writeFileSync } from 'node:fs';
import { buildSeed, TABLES } from '../js/seed.js';

const DUE_HOUR = 20;
const TZ = 'America/Toronto'; // same time zone as Montreal

function lit(v) {
  if (v === null || v === undefined) return 'null';
  if (typeof v === 'number') return String(v);
  if (typeof v === 'boolean') return v ? 'true' : 'false';
  if (typeof v === 'string') return `'${v.replace(/'/g, "''")}'`;
  if (typeof v === 'object' && !Array.isArray(v)) {
    const k = Object.keys(v);
    if (k.length === 1 && k[0] === 'd') return `(current_date + ${v.d})`;
    if (k.length === 1 && k[0] === 't') return `(now() + interval '${v.t} hours')`;
    if (k.length === 1 && k[0] === 'due') return `(((current_date + ${v.due}) + time '${DUE_HOUR}:00') at time zone '${TZ}')`;
  }
  return `'${JSON.stringify(v).replace(/'/g, "''")}'::jsonb`;
}

const seed = buildSeed();
let inserts = '';
for (const t of TABLES) {
  for (const row of seed[t]) {
    const cols = Object.keys(row);
    inserts += `  insert into public.${t} (${cols.join(', ')}) values (${cols.map((c) => lit(row[c])).join(', ')});\n`;
  }
}

const DDL = `
create extension if not exists btree_gist with schema extensions;

create table public.users (
  id uuid primary key,
  username text not null unique,
  password text not null,               -- prototype only: plain demo passwords, never do this in production
  display_name text not null,
  role text not null default 'user' check (role in ('user', 'support')),
  bio text default '',
  area text,                            -- postal area only, never a live location (Law 25)
  lat double precision,
  lng double precision,
  id_status text not null default 'none' check (id_status in ('none', 'pending', 'verified')),
  id_verified_at timestamptz,
  created_at timestamptz not null default now(),
  deleted boolean not null default false
);

-- Only the result of an ID check is stored, never the images
create table public.identity_checks (
  id uuid primary key,
  user_id uuid not null references public.users(id) on delete cascade,
  provider text,
  document_type text,
  status text not null,
  created_at timestamptz not null default now()
);

-- Only the brand and last digits are kept, never full card or bank numbers
create table public.payment_accounts (
  id uuid primary key,
  user_id uuid not null references public.users(id) on delete cascade,
  kind text not null check (kind in ('card', 'bank')),
  brand text,
  last4 text,
  holder text,
  created_at timestamptz not null default now()
);

create table public.categories (
  id text primary key,
  name text not null,
  icon text,
  deposit_threshold numeric not null,
  checklist_template jsonb not null default '[]',
  sort int not null default 0
);

create table public.items (
  id uuid primary key,
  owner_id uuid not null references public.users(id),
  category_id text not null references public.categories(id),
  title text not null,
  description text default '',
  declared_value numeric not null default 0,
  mode text not null check (mode in ('borrow', 'rent', 'both')),
  daily_price numeric not null default 0,
  free_days_max int not null default 0,
  deposit_required boolean not null default false,
  deposit numeric not null default 0,
  late_fee numeric not null default 0,
  min_days int not null default 1,
  max_days int not null default 7,
  available_from date,
  available_to date,
  radius_km numeric not null default 10,
  pickup_area text,
  lat double precision,
  lng double precision,
  rules text default '',
  checklist jsonb not null default '[]',
  icon text,
  status text not null default 'active' check (status in ('active', 'paused', 'deleted')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.item_photos (
  id uuid primary key,
  item_id uuid not null references public.items(id) on delete cascade,
  path text not null,
  position int not null default 0,
  created_at timestamptz not null default now()
);

create table public.bookings (
  id uuid primary key,
  item_id uuid not null references public.items(id),
  owner_id uuid not null references public.users(id),
  borrower_id uuid not null references public.users(id),
  mode text not null check (mode in ('borrow', 'rent')),
  start_date date not null,
  end_date date not null,
  days int not null,
  daily_price numeric not null default 0,
  rent_total numeric not null default 0,
  deposit_amt numeric not null default 0,
  late_fee numeric not null default 0,
  late_days int default 0,
  note text default '',
  status text not null check (status in ('requested', 'approved', 'active', 'returned', 'settled', 'declined', 'cancelled', 'disputed')),
  created_at timestamptz not null default now(),
  approved_at timestamptz,
  decided_at timestamptz,
  cancelled_by text,
  handover_owner_code text,
  handover_borrower_code text,
  return_owner_code text,
  return_borrower_code text,
  active_at timestamptz,
  due_at timestamptz,
  returned_at timestamptz,
  settled_at timestamptz,
  ext_days int not null default 0,
  ext_status text,
  ext_requested_at timestamptz,
  constraint bookings_dates_ok check (end_date >= start_date),
  -- No double booking: two approved or active bookings of the same item can never overlap,
  -- even if two approvals arrive at the same moment.
  constraint bookings_no_overlap exclude using gist (
    item_id with =,
    daterange(start_date, end_date, '[]') with &&
  ) where (status in ('approved', 'active'))
);

create table public.checklists (
  id uuid primary key,
  booking_id uuid not null references public.bookings(id) on delete cascade,
  phase text not null check (phase in ('handover', 'return')),
  owner_matched boolean not null default false,
  borrower_matched boolean not null default false,
  owner_ok boolean not null default false,
  borrower_ok boolean not null default false,
  owner_ok_at timestamptz,
  borrower_ok_at timestamptz,
  created_at timestamptz not null default now(),
  unique (booking_id, phase)
);

-- Append-only. The id is generated on the phone, so an entry re-sent after being offline is saved once.
create table public.checklist_entries (
  id uuid primary key,
  checklist_id uuid not null references public.checklists(id) on delete cascade,
  booking_id uuid not null references public.bookings(id) on delete cascade,
  phase text not null,
  item_key text not null,
  label text,
  condition text check (condition in ('good', 'minor', 'damaged')),
  note text,
  photo_path text,
  author_id uuid references public.users(id),
  created_at timestamptz not null default now()
);

create table public.payments (
  id uuid primary key,
  booking_id uuid references public.bookings(id) on delete cascade,
  user_id uuid not null references public.users(id),
  kind text not null,
  amount numeric not null,
  status text not null,
  label text,
  created_at timestamptz not null default now()
);

create table public.messages (
  id uuid primary key,
  item_id uuid not null references public.items(id),
  owner_id uuid not null references public.users(id),
  other_id uuid not null references public.users(id),
  from_id uuid not null references public.users(id),
  body text not null,
  created_at timestamptz not null default now(),
  read_at timestamptz
);

create table public.reviews (
  id uuid primary key,
  booking_id uuid not null references public.bookings(id) on delete cascade,
  author_id uuid not null references public.users(id),
  target_id uuid not null references public.users(id),
  stars int not null check (stars between 1 and 5),
  body text,
  reported boolean not null default false,
  created_at timestamptz not null default now(),
  unique (booking_id, author_id)
);

create table public.disputes (
  id uuid primary key,
  booking_id uuid not null references public.bookings(id) on delete cascade,
  opened_by uuid not null references public.users(id),
  type text not null check (type in ('damage', 'fault_at_pickup', 'non_return', 'other')),
  description text,
  photo_path text,
  status text not null default 'open' check (status in ('open', 'resolved')),
  owner_amount numeric,
  borrower_refund numeric,
  resolution_note text,
  resolved_by uuid references public.users(id),
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);

create table public.notifications (
  id uuid primary key,
  user_id uuid not null references public.users(id) on delete cascade,
  kind text,
  text text not null,
  link text,
  key text,
  read boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.reports (
  id uuid primary key,
  reporter_id uuid not null references public.users(id),
  target_type text not null check (target_type in ('item', 'user', 'review')),
  target_id uuid not null,
  reason text not null,
  details text,
  status text not null default 'open',
  created_at timestamptz not null default now()
);

create table public.blocks (
  id uuid primary key,
  blocker_id uuid not null references public.users(id),
  blocked_id uuid not null references public.users(id),
  created_at timestamptz not null default now(),
  unique (blocker_id, blocked_id)
);

create index on public.items (owner_id);
create index on public.bookings (item_id);
create index on public.bookings (borrower_id);
create index on public.checklist_entries (checklist_id);
create index on public.messages (item_id, other_id);
create index on public.notifications (user_id);

-- Reviews cannot be edited once posted (only the reported flag may change)
create or replace function public.reviews_no_edit() returns trigger language plpgsql as $f$
begin
  if new.stars is distinct from old.stars or new.body is distinct from old.body then
    raise exception 'Reviews cannot be edited';
  end if;
  return new;
end $f$;
create trigger reviews_no_edit before update on public.reviews for each row execute function public.reviews_no_edit();
`;

const tablesRev = [...TABLES].reverse();
const DROP = tablesRev.map((t) => `drop table if exists public.${t} cascade;`).join('\n');

const SECURITY = `
-- ---------------------------------------------------------------
-- Access rules for the prototype: the app uses the public anon key and a demo login,
-- so every table is open to the app. Do not reuse this setup for real users.
-- ---------------------------------------------------------------
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on all tables in schema public to anon, authenticated;
${TABLES.map((t) => `alter table public.${t} enable row level security;\ncreate policy "prototype full access" on public.${t} for all to anon, authenticated using (true) with check (true);`).join('\n')}

-- Realtime: send every change to the open apps, so the phone and the PC stay in sync
do $r$
declare t text;
begin
  foreach t in array array[${TABLES.map((t) => `'${t}'`).join(', ')}] loop
    begin
      execute format('alter publication supabase_realtime add table public.%I', t);
    exception when others then null;
    end;
  end loop;
end $r$;

-- Photo storage bucket (public read, so photos load fast and can be cached offline)
insert into storage.buckets (id, name, public) values ('photos', 'photos', true)
on conflict (id) do update set public = true;

drop policy if exists "borrowit photos read" on storage.objects;
drop policy if exists "borrowit photos insert" on storage.objects;
drop policy if exists "borrowit photos update" on storage.objects;
drop policy if exists "borrowit photos delete" on storage.objects;
create policy "borrowit photos read" on storage.objects for select to anon, authenticated using (bucket_id = 'photos');
create policy "borrowit photos insert" on storage.objects for insert to anon, authenticated with check (bucket_id = 'photos');
create policy "borrowit photos update" on storage.objects for update to anon, authenticated using (bucket_id = 'photos') with check (bucket_id = 'photos');
create policy "borrowit photos delete" on storage.objects for delete to anon, authenticated using (bucket_id = 'photos');
`;

const SEEDFN = `
-- ---------------------------------------------------------------
-- Sample data. Dates are relative to today, so the demo always looks current.
-- ---------------------------------------------------------------
create or replace function public.borrowit_seed() returns void language plpgsql as $s$
begin
${inserts}end $s$;
-- The app must not be able to call this function
revoke all on function public.borrowit_seed() from public, anon, authenticated;
`;

const schema = `-- BorrowIt database setup for Supabase
-- How to use: Supabase dashboard > SQL Editor > New query > paste this whole file > Run.
-- Running it again starts from scratch (it drops the BorrowIt tables first).
-- Generated by tools/gen-sql.mjs from js/seed.js.

${DROP}
${DDL}
${SECURITY}
${SEEDFN}
select public.borrowit_seed();

-- Done. Reload the BorrowIt app.
`;

const reset = `-- BorrowIt: reset the demo data
-- Puts every user, item, booking, message and notification back to the starting sample data.
-- How to use: Supabase dashboard > SQL Editor > New query > paste this file > Run.
-- Uploaded photo files stay in the storage bucket, but nothing points to them anymore.
-- Afterwards, reload the app on every device (pull to refresh, or close and reopen it).

truncate table ${TABLES.map((t) => `public.${t}`).join(', ')} cascade;
select public.borrowit_seed();
`;

writeFileSync(new URL('../sql/schema.sql', import.meta.url), schema);
writeFileSync(new URL('../sql/reset.sql', import.meta.url), reset);
console.log('schema.sql and reset.sql written,', inserts.split('\n').length - 1, 'seed rows');
