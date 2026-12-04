-- 가로세로 서버 스키마 (Supabase / Postgres)
-- Supabase SQL Editor에 그대로 붙여 넣어 실행해요.
-- 앱은 anon 키로 아래 RPC 함수만 불러요. 테이블은 RLS로 직접 접근을 막아요.

create extension if not exists pgcrypto;

create table if not exists profiles (
  user_key text primary key,
  nickname text not null unique,
  nick_changed_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists scores (
  user_key text not null references profiles(user_key) on delete cascade,
  lang text not null check (lang in ('ko', 'en')),
  total integer not null default 0,
  primary key (user_key, lang)
);

create table if not exists daily_solves (
  user_key text not null references profiles(user_key) on delete cascade,
  day date not null,
  lang text not null check (lang in ('ko', 'en')),
  count integer not null default 0,
  last_at timestamptz not null default now(),
  primary key (user_key, day, lang)
);

create table if not exists user_puzzles (
  id uuid primary key default gen_random_uuid(),
  author_key text not null references profiles(user_key) on delete cascade,
  lang text not null check (lang in ('ko', 'en')),
  title text not null,
  entries jsonb not null,
  layout jsonb not null,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  reject_reason text,
  plays integer not null default 0,
  created_at timestamptz not null default now(),
  reviewed_at timestamptz
);
create index if not exists user_puzzles_status_idx on user_puzzles (status, lang, plays desc);

create table if not exists puzzle_plays (
  puzzle_id uuid not null references user_puzzles(id) on delete cascade,
  player_key text not null,
  claimed boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (puzzle_id, player_key)
);

create table if not exists creator_rewards (
  user_key text not null,
  day date not null,
  coins integer not null default 0,
  primary key (user_key, day)
);

alter table profiles enable row level security;
alter table scores enable row level security;
alter table daily_solves enable row level security;
alter table user_puzzles enable row level security;
alter table puzzle_plays enable row level security;
alter table creator_rewards enable row level security;

-- 한국 날짜
create or replace function kst_today() returns date language sql stable as $$
  select (now() at time zone 'Asia/Seoul')::date
$$;

-- 닉네임: 'ok' | 'invalid' | 'taken' | 'cooldown'
create or replace function set_nickname(p_key text, p_nick text)
returns text language plpgsql security definer set search_path = public as $$
declare
  cur profiles%rowtype;
  has_row boolean;
begin
  if p_nick is null or char_length(p_nick) < 2 or char_length(p_nick) > 10 or p_nick !~ '^[가-힣A-Za-z0-9]+$' then
    return 'invalid';
  end if;
  select * into cur from profiles where user_key = p_key;
  has_row := found;
  if has_row and cur.nickname = p_nick then
    return 'ok';
  end if;
  if exists (select 1 from profiles where lower(nickname) = lower(p_nick) and user_key <> p_key) then
    return 'taken';
  end if;
  if has_row then
    if cur.nick_changed_at is not null and cur.nick_changed_at > now() - interval '7 days' then
      return 'cooldown';
    end if;
    update profiles set nickname = p_nick, nick_changed_at = now() where user_key = p_key;
  else
    insert into profiles (user_key, nickname) values (p_key, p_nick);
  end if;
  return 'ok';
exception when unique_violation then
  return 'taken';
end $$;

create or replace function nickname_available(p_key text, p_nick text)
returns boolean language sql stable security definer set search_path = public as $$
  select not exists (select 1 from profiles where lower(nickname) = lower(p_nick) and user_key <> p_key)
$$;

-- 퍼즐 완료 기록. 하루 15문제(기본 10 + 추가 5)를 넘는 기록은 무시해요.
create or replace function report_clear(p_key text, p_lang text, p_points integer)
returns void language plpgsql security definer set search_path = public as $$
declare
  solved_today integer;
begin
  if not exists (select 1 from profiles where user_key = p_key) then return; end if;
  select coalesce(sum(count), 0) into solved_today from daily_solves where user_key = p_key and day = kst_today();
  if solved_today >= 15 then return; end if;
  insert into scores (user_key, lang, total) values (p_key, p_lang, greatest(0, least(p_points, 200)))
    on conflict (user_key, lang) do update set total = scores.total + excluded.total;
  insert into daily_solves (user_key, day, lang, count) values (p_key, kst_today(), p_lang, 1)
    on conflict (user_key, day, lang) do update set count = daily_solves.count + 1, last_at = now();
end $$;

-- 랭킹: p_kind 'score' | 'today', p_scope 'all' | 'ko' | 'en'
create or replace function get_rankings(p_kind text, p_scope text, p_key text, p_limit integer default 50)
returns table (rank bigint, nickname text, value bigint, is_me boolean)
language sql stable security definer set search_path = public as $$
  with base as (
    select p.user_key, p.nickname,
      case when p_kind = 'today' then
        (select coalesce(sum(d.count), 0) from daily_solves d where d.user_key = p.user_key and d.day = kst_today() and (p_scope = 'all' or d.lang = p_scope))
      else
        (select coalesce(sum(s.total), 0) from scores s where s.user_key = p.user_key and (p_scope = 'all' or s.lang = p_scope))
      end as value,
      case when p_kind = 'today' then
        (select max(d.last_at) from daily_solves d where d.user_key = p.user_key and d.day = kst_today())
      else p.created_at end as tie
    from profiles p
  ), ranked as (
    select row_number() over (order by value desc, tie asc) as rank, nickname, value, user_key = p_key as is_me
    from base where value > 0 or user_key = p_key
  )
  select rank, nickname, value, is_me from ranked where rank <= p_limit or is_me order by rank
$$;

-- 풀어봐: 검수 요청 (대기 중인 문제는 1인당 5개까지)
create or replace function submit_puzzle(p_key text, p_lang text, p_title text, p_entries jsonb, p_layout jsonb)
returns text language plpgsql security definer set search_path = public as $$
declare
  new_id uuid;
begin
  if not exists (select 1 from profiles where user_key = p_key) then return 'no_profile'; end if;
  if (select count(*) from user_puzzles where author_key = p_key and status = 'pending') >= 5 then return 'too_many'; end if;
  if jsonb_array_length(p_entries) < 3 or jsonb_array_length(p_entries) > 12 then return 'invalid'; end if;
  insert into user_puzzles (author_key, lang, title, entries, layout)
    values (p_key, p_lang, left(coalesce(nullif(trim(p_title), ''), '이름 없는 퍼즐'), 20), p_entries, p_layout)
    returning id into new_id;
  return new_id::text;
end $$;

create or replace function my_puzzles(p_key text)
returns table (id uuid, title text, lang text, status text, reject_reason text, plays integer, word_count integer, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select id, title, lang, status, reject_reason, plays, jsonb_array_length(entries), created_at
  from user_puzzles where author_key = p_key order by created_at desc limit 50
$$;

create or replace function list_puzzles(p_lang text, p_key text, p_limit integer default 30)
returns table (id uuid, title text, author text, word_count integer, plays integer, played boolean)
language sql stable security definer set search_path = public as $$
  select u.id, u.title, p.nickname, jsonb_array_length(u.entries), u.plays,
    exists (select 1 from puzzle_plays pp where pp.puzzle_id = u.id and pp.player_key = p_key)
  from user_puzzles u join profiles p on p.user_key = u.author_key
  where u.status = 'approved' and u.lang = p_lang and u.author_key <> p_key
  order by u.reviewed_at desc nulls last limit p_limit
$$;

create or replace function get_puzzle(p_id uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('title', title, 'layout', layout) from user_puzzles where id = p_id and status = 'approved'
$$;

-- 다른 사람이 끝까지 푼 경우만 기록 (같은 사람은 한 번)
create or replace function record_play(p_id uuid, p_key text)
returns void language plpgsql security definer set search_path = public as $$
declare
  n integer;
begin
  if exists (select 1 from user_puzzles where id = p_id and author_key = p_key) then return; end if;
  insert into puzzle_plays (puzzle_id, player_key) values (p_id, p_key) on conflict do nothing;
  get diagnostics n = row_count;
  if n > 0 then update user_puzzles set plays = plays + 1 where id = p_id; end if;
end $$;

-- 작성자 보상: 풀린 횟수 × 2코인, 하루 20코인까지. 받은 코인 수를 돌려줘요.
create or replace function claim_creator_coins(p_key text)
returns integer language plpgsql security definer set search_path = public as $$
declare
  got integer;
  room integer;
  pending integer;
  take integer;
begin
  select coalesce((select coins from creator_rewards where user_key = p_key and day = kst_today()), 0) into got;
  room := greatest(0, 20 - got) / 2;
  if room = 0 then return 0; end if;
  select count(*) into pending from puzzle_plays pp join user_puzzles u on u.id = pp.puzzle_id
    where u.author_key = p_key and not pp.claimed;
  take := least(room, pending);
  if take = 0 then return 0; end if;
  update puzzle_plays set claimed = true where (puzzle_id, player_key) in (
    select pp.puzzle_id, pp.player_key from puzzle_plays pp join user_puzzles u on u.id = pp.puzzle_id
    where u.author_key = p_key and not pp.claimed order by pp.created_at limit take
  );
  insert into creator_rewards (user_key, day, coins) values (p_key, kst_today(), take * 2)
    on conflict (user_key, day) do update set coins = creator_rewards.coins + excluded.coins;
  return take * 2;
end $$;

-- 운영자 검수 (대시보드 SQL Editor에서 실행)
-- 승인: update user_puzzles set status = 'approved', reviewed_at = now() where id = '...';
-- 반려: update user_puzzles set status = 'rejected', reject_reason = '사유', reviewed_at = now() where id = '...';
-- 대기 목록: select id, title, lang, entries, created_at from user_puzzles where status = 'pending' order by created_at;

revoke all on function set_nickname, nickname_available, report_clear, get_rankings, submit_puzzle, my_puzzles, list_puzzles, get_puzzle, record_play, claim_creator_coins from public;
grant execute on function set_nickname, nickname_available, report_clear, get_rankings, submit_puzzle, my_puzzles, list_puzzles, get_puzzle, record_play, claim_creator_coins to anon;
