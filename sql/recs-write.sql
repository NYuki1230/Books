-- アプリから For You を更新できるようにする。Supabase の SQL Editor で、1回だけ実行する。
-- 自分の行だけ、書き込める(読むだけだった権限に、追加する)。
alter table public.recs alter column user_id set default auth.uid();

grant insert, update on public.recs to authenticated;

create policy "own row: insert" on public.recs
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "own row: update" on public.recs
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
