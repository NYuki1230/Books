-- Supabase の SQL Editor で実行済み(控え)。
-- 本のテーブル
create table public.books (
  id          text primary key default gen_random_uuid()::text,
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title       text not null,
  author      text not null,
  genre       text not null default '',
  series      text not null default '',
  started_on  date,
  finished_on date,
  format      text not null default 'Paper',
  rating      smallint check (rating between 1 and 5),
  pages       integer check (pages > 0),
  memo        text not null default '',
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index books_user_id_idx on public.books (user_id);

-- 権限: ログインした人(authenticated)だけに、読み書きを許す。ログインしていない人(anon)には与えない。
-- 後から足した分(最初のSQLには入っていなかった)。
grant select, insert, update, delete on public.books to authenticated;

-- ルール(Row Level Security): ログインした本人の行だけ読み書きできる
alter table public.books enable row level security;

create policy "own rows: select" on public.books
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "own rows: insert" on public.books
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "own rows: update" on public.books
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "own rows: delete" on public.books
  for delete to authenticated
  using ((select auth.uid()) = user_id);
