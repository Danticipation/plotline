create table if not exists lot_shares (
  token       text primary key,
  user_id     text not null,
  lot_id      text not null,
  name        text not null,
  payload     jsonb not null,
  created_at  timestamptz not null default now(),
  expires_at  timestamptz
);

create index if not exists lot_shares_lot_id_idx on lot_shares (lot_id);