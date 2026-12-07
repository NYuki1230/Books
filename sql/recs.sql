-- For You(おすすめ)の表。Supabase の SQL Editor で実行する。
-- 1人1行。アプリは読むだけで、書き換えは SQL Editor からだけ行う(アプリに書き込みの権限は与えない)。
create table public.recs (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  content    jsonb not null,
  updated_on date not null default current_date
);

-- 権限: ログインした人は読むだけ。
grant select on public.recs to authenticated;

alter table public.recs enable row level security;

create policy "own row: select" on public.recs
  for select to authenticated
  using ((select auth.uid()) = user_id);
