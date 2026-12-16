alter table trips
  add column if not exists invite_code text unique;

alter table trip_members
  add column if not exists user_id text;

create index if not exists idx_trip_members_user_id on trip_members(user_id);
create index if not exists idx_trips_invite_code on trips(invite_code);

-- Backfill invite codes for any existing trips
update trips
set invite_code = substr(md5(id || '-dime-invite'), 1, 10)
where invite_code is null;
