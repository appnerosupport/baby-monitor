-- Migration aplicada no projeto Supabase "baby-monitor" (ref fxsytrnrsswbfxblavmj) em 12/11/2026.
-- Versão 20261112205958 · nome baby_monitor_sync. Ver docs/TECNICO.md, seção 5.

create extension if not exists pgcrypto with schema extensions;

create table public.families (
  id uuid primary key default gen_random_uuid(),
  secret text not null unique,
  cfg jsonb not null default '{}'::jsonb,
  cfg_mtime bigint not null default 0,
  cfg_updated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create table public.events (
  family_id uuid not null references public.families(id) on delete cascade,
  id text not null,
  type text not null,
  ts bigint not null,
  extra jsonb not null default '{}'::jsonb,
  deleted boolean not null default false,
  mtime bigint not null default 0,
  updated_at timestamptz not null default now(),
  primary key (family_id, id)
);
create index events_family_updated_idx on public.events (family_id, updated_at);

-- acesso só pelas funções abaixo (que exigem o código secreto da família)
alter table public.families enable row level security;
alter table public.events enable row level security;
revoke all on public.families, public.events from anon, authenticated;

create or replace function public.bm_family_id(p_secret text)
returns uuid language sql stable security definer set search_path = public as $$
  select id from public.families where secret = p_secret and length(p_secret) >= 20;
$$;
revoke all on function public.bm_family_id(text) from public, anon, authenticated;

create or replace function public.bm_create_family(p_cfg jsonb)
returns text language plpgsql security definer set search_path = public, extensions as $$
declare s text;
begin
  if p_cfg is null or length(p_cfg::text) > 5000 then raise exception 'cfg inválido'; end if;
  s := translate(encode(extensions.gen_random_bytes(24), 'base64'), '+/=', '-_');
  insert into public.families(secret, cfg, cfg_mtime) values (s, p_cfg, (extract(epoch from now())*1000)::bigint);
  return s;
end $$;

create or replace function public.bm_pull(p_secret text, p_since timestamptz default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare fid uuid; fam record;
begin
  fid := public.bm_family_id(p_secret);
  if fid is null then raise exception 'família não encontrada' using errcode = 'P0002'; end if;
  select * into fam from public.families where id = fid;
  return jsonb_build_object(
    'family_id', fid,
    'server_time', now(),
    'cfg', fam.cfg, 'cfg_mtime', fam.cfg_mtime,
    'events', coalesce((
      select jsonb_agg(jsonb_build_object('id', e.id, 'type', e.type, 'ts', e.ts, 'extra', e.extra,
                                          'deleted', e.deleted, 'mtime', e.mtime) order by e.ts)
      from public.events e
      where e.family_id = fid and (p_since is null or e.updated_at > p_since)
    ), '[]'::jsonb));
end $$;

create or replace function public.bm_push(p_secret text, p_events jsonb)
returns integer language plpgsql security definer set search_path = public as $$
declare fid uuid; n integer;
begin
  fid := public.bm_family_id(p_secret);
  if fid is null then raise exception 'família não encontrada' using errcode = 'P0002'; end if;
  if jsonb_typeof(p_events) <> 'array' or jsonb_array_length(p_events) > 2000 then raise exception 'lote inválido'; end if;
  insert into public.events as t (family_id, id, type, ts, extra, deleted, mtime, updated_at)
  select fid, x->>'id', x->>'type', (x->>'ts')::bigint, coalesce(x->'extra', '{}'::jsonb),
         coalesce((x->>'deleted')::boolean, false), coalesce((x->>'mtime')::bigint, 0), now()
  from jsonb_array_elements(p_events) x
  where length(x->>'id') between 1 and 64 and length(x->>'type') between 1 and 32
    and length(coalesce(x->'extra', '{}'::jsonb)::text) <= 5000
  on conflict (family_id, id) do update
    set type = excluded.type, ts = excluded.ts, extra = excluded.extra, deleted = excluded.deleted,
        mtime = excluded.mtime, updated_at = now()
    where excluded.mtime >= t.mtime;          -- a edição mais recente vence
  get diagnostics n = row_count;
  return n;
end $$;

create or replace function public.bm_set_cfg(p_secret text, p_cfg jsonb, p_mtime bigint)
returns void language plpgsql security definer set search_path = public as $$
declare fid uuid;
begin
  fid := public.bm_family_id(p_secret);
  if fid is null then raise exception 'família não encontrada' using errcode = 'P0002'; end if;
  if p_cfg is null or length(p_cfg::text) > 5000 then raise exception 'cfg inválido'; end if;
  update public.families set cfg = p_cfg, cfg_mtime = p_mtime, cfg_updated_at = now()
   where id = fid and p_mtime >= cfg_mtime;
end $$;

revoke all on function public.bm_create_family(jsonb), public.bm_pull(text, timestamptz),
  public.bm_push(text, jsonb), public.bm_set_cfg(text, jsonb, bigint) from public;
grant execute on function public.bm_create_family(jsonb), public.bm_pull(text, timestamptz),
  public.bm_push(text, jsonb), public.bm_set_cfg(text, jsonb, bigint) to anon, authenticated;
