-- OSMSKART Supabase Schema
-- Run this SQL once in your Supabase Dashboard -> SQL Editor.
-- All reads and writes go through the OSMSKART backend using SUPABASE_SERVICE_ROLE_KEY.
-- Row Level Security is enabled with no public policies so browser clients cannot read or modify store data directly.

create table if not exists public.osmskart_state (
  id text primary key,
  data jsonb not null,
  version integer not null default 1,
  updated_at timestamptz not null default now()
);

alter table public.osmskart_state enable row level security;

-- Lock down direct anonymous / authenticated browser access; only service_role bypasses RLS.
revoke all on table public.osmskart_state from anon, authenticated;
