create table if not exists trips (
  id text primary key,
  name text not null,
  home_currency text not null default 'CAD',
  created_by text not null default 'local',
  created_at timestamptz not null default now()
);

create table if not exists trip_members (
  id text primary key,
  trip_id text not null references trips(id) on delete cascade,
  name text not null,
  email text,
  is_current_user boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists expenses (
  id text primary key,
  trip_id text not null references trips(id) on delete cascade,
  title text not null,
  category text not null default 'food',
  amount_cents integer not null check (amount_cents > 0),
  currency text not null,
  exchange_rate double precision not null default 1 check (exchange_rate > 0),
  converted_amount_cents integer not null check (converted_amount_cents > 0),
  paid_by_member_id text not null references trip_members(id) on delete cascade,
  split_type text not null default 'equal',
  expense_date text not null,
  notes text,
  receipt_items jsonb,
  created_at timestamptz not null default now()
);

create table if not exists expense_splits (
  id text primary key,
  expense_id text not null references expenses(id) on delete cascade,
  member_id text not null references trip_members(id) on delete cascade,
  amount_cents integer not null check (amount_cents >= 0),
  converted_amount_cents integer not null check (converted_amount_cents >= 0),
  percentage double precision
);

create table if not exists settlements (
  id text primary key,
  trip_id text not null references trips(id) on delete cascade,
  from_member_id text not null references trip_members(id) on delete cascade,
  to_member_id text not null references trip_members(id) on delete cascade,
  amount_cents integer not null check (amount_cents > 0),
  currency text not null,
  payment_method text not null default 'manual',
  status text not null default 'completed',
  note text,
  settled_at timestamptz not null default now()
);

create index if not exists idx_trip_members_trip_id on trip_members(trip_id);
create index if not exists idx_expenses_trip_id on expenses(trip_id);
create index if not exists idx_expense_splits_expense_id on expense_splits(expense_id);
create index if not exists idx_settlements_trip_id on settlements(trip_id);

-- Sample trip so the app is immediately useful on first open
insert into trips (id, name, home_currency, created_by)
values ('trip-sample-tokyo', 'Tokyo Ski Trip', 'CAD', 'local')
on conflict (id) do nothing;

insert into trip_members (id, trip_id, name, is_current_user)
values
  ('mem-sample-you', 'trip-sample-tokyo', 'You', true),
  ('mem-sample-alex', 'trip-sample-tokyo', 'Alex', false),
  ('mem-sample-maya', 'trip-sample-tokyo', 'Maya', false),
  ('mem-sample-sam', 'trip-sample-tokyo', 'Sam', false)
on conflict (id) do nothing;

insert into expenses (
  id, trip_id, title, category, amount_cents, currency, exchange_rate,
  converted_amount_cents, paid_by_member_id, split_type, expense_date, notes, receipt_items
)
values
  (
    'exp-sample-1', 'trip-sample-tokyo', 'Ichiran Ramen Dinner', 'food',
    1280000, 'JPY', 0.0091, 11648, 'mem-sample-you', 'equal', '2026-12-12',
    'Shibuya ramen after landing',
    '[{"name":"Tonkotsu Ramen x4","amount":8800},{"name":"Gyoza & Drinks","amount":4000}]'::jsonb
  ),
  (
    'exp-sample-2', 'trip-sample-tokyo', 'Hakuba Chalet (2 nights)', 'lodging',
    84000, 'CAD', 1.0, 84000, 'mem-sample-alex', 'equal', '2026-12-13',
    'Split equally among all four',
    null
  ),
  (
    'exp-sample-3', 'trip-sample-tokyo', 'Shinkansen Tickets', 'transport',
    4200000, 'JPY', 0.0091, 38220, 'mem-sample-maya', 'equal', '2026-12-14',
    'Tokyo to Nagano round trip',
    null
  )
on conflict (id) do nothing;

insert into expense_splits (id, expense_id, member_id, amount_cents, converted_amount_cents, percentage)
values
  ('spl-1-1', 'exp-sample-1', 'mem-sample-you', 320000, 2912, 25),
  ('spl-1-2', 'exp-sample-1', 'mem-sample-alex', 320000, 2912, 25),
  ('spl-1-3', 'exp-sample-1', 'mem-sample-maya', 320000, 2912, 25),
  ('spl-1-4', 'exp-sample-1', 'mem-sample-sam', 320000, 2912, 25),

  ('spl-2-1', 'exp-sample-2', 'mem-sample-you', 21000, 21000, 25),
  ('spl-2-2', 'exp-sample-2', 'mem-sample-alex', 21000, 21000, 25),
  ('spl-2-3', 'exp-sample-2', 'mem-sample-maya', 21000, 21000, 25),
  ('spl-2-4', 'exp-sample-2', 'mem-sample-sam', 21000, 21000, 25),

  ('spl-3-1', 'exp-sample-3', 'mem-sample-you', 1050000, 9555, 25),
  ('spl-3-2', 'exp-sample-3', 'mem-sample-alex', 1050000, 9555, 25),
  ('spl-3-3', 'exp-sample-3', 'mem-sample-maya', 1050000, 9555, 25),
  ('spl-3-4', 'exp-sample-3', 'mem-sample-sam', 1050000, 9555, 25)
on conflict (id) do nothing;
