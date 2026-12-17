create table if not exists user_profiles (
  user_id text primary key,
  display_name text not null,
  avatar_url text,
  default_currency text not null default 'CAD',
  etransfer_email text,
  wealthsimple_handle text,
  cashapp_tag text,
  venmo_handle text,
  updated_at timestamptz not null default now()
);

create table if not exists push_subscriptions (
  id text primary key,
  user_id text,
  guest_member_id text,
  trip_id text references trips(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_push_subscriptions_user_id on push_subscriptions(user_id);
create index if not exists idx_push_subscriptions_trip_id on push_subscriptions(trip_id);
