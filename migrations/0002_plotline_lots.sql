create table if not exists lots (
  id         text primary key,
  user_id    text not null,
  name       text not null,
  payload    jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists lots_user_id_idx on lots (user_id);

create table if not exists ask_usage (
  user_id     text not null,
  usage_date  date not null,
  count       integer not null default 0,
  primary key (user_id, usage_date)
);