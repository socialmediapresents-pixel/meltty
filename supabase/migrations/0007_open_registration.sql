-- 登録画面に招待コードの欄を出すか。受付の開け閉めを、画面を作り直さずに切り替えられるようにする
create function needs_invite() returns boolean
language sql stable security definer set search_path = '' as $$ select not is_open from public.registration $$;
revoke execute on function needs_invite from public;
grant execute on function needs_invite to anon, authenticated;
