begin;

create table public.trm_scores (
  id bigint generated always as identity primary key,
  day date not null,
  nickname text not null,
  score integer not null,
  delivered integer not null,
  elapsed_seconds integer not null,
  device_id uuid not null,
  created_at timestamptz not null default now(),
  unique (day, device_id)
);

alter table public.trm_scores enable row level security;
revoke all on table public.trm_scores from public, anon, authenticated;
revoke all on sequence public.trm_scores_id_seq from public, anon, authenticated;

create index trm_scores_ranking_idx
  on public.trm_scores (day, score desc, delivered desc, created_at, id);

create function public.trm_submit_score(
  p_nickname text, p_score integer, p_delivered integer,
  p_elapsed_seconds integer, p_device_id uuid
)
returns jsonb
language plpgsql security definer
set search_path = pg_catalog
as $$
declare
  v_day date := (now() at time zone 'Asia/Tokyo')::date;
  -- Match JavaScript String.trim(), including U+3000 (ideographic space).
  v_nickname text := btrim(p_nickname, U&'\0009\000A\000B\000C\000D\0020\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\FEFF');
  v_entry public.trm_scores%rowtype;
  v_status text := 'registered';
  v_rank bigint;
begin
  if v_nickname is null or char_length(v_nickname) not between 1 and 12
    or v_nickname collate "C" ~ U&'[\0001-\001F\007F-\009F]' then
    raise exception 'invalid_nickname' using errcode = '22023';
  end if;

  if p_device_id is null or p_delivered is null or p_elapsed_seconds is null
    or p_delivered not between 0 and 3000
    or p_elapsed_seconds not between 10 and 86400
    or p_delivered > greatest(60, p_elapsed_seconds) then
    raise exception 'invalid_play_stats' using errcode = '22023';
  end if;

  if p_score is null or p_score not in (p_delivered, p_delivered * 3 / 2) then
    raise exception 'invalid_score' using errcode = '22023';
  end if;

  insert into public.trm_scores (day, nickname, score, delivered, elapsed_seconds, device_id)
  values (v_day, v_nickname, p_score, p_delivered, p_elapsed_seconds, p_device_id)
  on conflict (day, device_id) do nothing
  returning * into v_entry;

  if not found then
    v_status := 'already_registered';
    select * into strict v_entry from public.trm_scores
      where day = v_day and device_id = p_device_id;
  end if;

  select count(*) + 1 into v_rank
    from public.trm_scores s
    where s.day = v_day
      and (-s.score, -s.delivered, s.created_at, s.id)
        < (-v_entry.score, -v_entry.delivered, v_entry.created_at, v_entry.id);

  return jsonb_build_object(
    'status', v_status, 'entry', to_jsonb(v_entry) - 'device_id', 'rank', v_rank
  );
end;
$$;

create function public.trm_get_ranking(p_day date)
returns table (nickname text, score integer, delivered integer, created_at timestamptz)
language sql stable security definer
set search_path = pg_catalog
as $$
  select s.nickname, s.score, s.delivered, s.created_at
  from public.trm_scores s
  where s.day = p_day
  order by s.score desc, s.delivered desc, s.created_at, s.id
  limit 50;
$$;

create function public.trm_get_my_status(p_device_id uuid)
returns jsonb
language sql stable security definer
set search_path = pg_catalog
as $$
  with recursive today as (
    select (now() at time zone 'Asia/Tokyo')::date as day
  ), ranked as (
    select s.device_id, s.score, s.delivered,
      row_number() over (order by s.score desc, s.delivered desc, s.created_at, s.id) as rank
    from public.trm_scores s join today t on s.day = t.day
  ), streak(day) as (
    select max(s.day)
    from public.trm_scores s cross join today t
    where s.device_id = p_device_id and s.day in (t.day, t.day - 1)
    having count(*) > 0
    union all
    select s.day
    from streak previous join public.trm_scores s
      on s.day = previous.day - 1 and s.device_id = p_device_id
  )
  select jsonb_build_object(
    'registration', (select jsonb_build_object('score', score, 'delivered', delivered, 'rank', rank)
      from ranked where device_id = p_device_id),
    'total', (select count(*) from ranked),
    'streak', (select count(*) from streak)
  );
$$;

revoke all on function public.trm_submit_score(text, integer, integer, integer, uuid) from public, anon, authenticated;
revoke all on function public.trm_get_ranking(date) from public, anon, authenticated;
revoke all on function public.trm_get_my_status(uuid) from public, anon, authenticated;

grant execute on function public.trm_submit_score(text, integer, integer, integer, uuid) to anon;
grant execute on function public.trm_get_ranking(date) to anon;
grant execute on function public.trm_get_my_status(uuid) to anon;

commit;
