create table if not exists budget_ask_usage (
  user_id     text not null,
  usage_date  date not null,
  count       integer not null default 0,
  primary key (user_id, usage_date)
);