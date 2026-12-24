-- 問い合わせ先。ログインできない人や会員ではない人も見られる。アドレスはリポジトリに書かず、管理画面で入れる
alter table registration add column contact_email text check (contact_email ~ '^[^\s@]+@[^\s@]+\.[^\s@]+$');

create function contact_email() returns text
language sql stable security definer set search_path = '' as $$ select contact_email from public.registration $$;
revoke execute on function contact_email from public;
grant execute on function contact_email to anon, authenticated;
