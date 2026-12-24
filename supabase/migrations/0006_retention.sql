-- プライバシーポリシーに書いた期間を過ぎた記録を、毎日1回消す
alter table reports add column closed_at timestamptz;
update reports set closed_at = now() where status <> 'open';

create function stamp_report() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.closed_at := case when new.status = 'open' then null else coalesce(old.closed_at, now()) end;
  return new;
end $$;
create trigger reports_stamp before update on reports for each row execute function stamp_report();
revoke execute on function stamp_report from public, anon, authenticated;

create function purge_expired() returns void
language plpgsql security definer set search_path = '' as $$
begin
  -- 通報：対応が終わってから1年
  delete from public.reports where closed_at < now() - interval '1 year';
  -- IPアドレスと端末の種類は、ログインの記録に入っている。3か月使っていない端末は、ログインし直しになる
  delete from auth.sessions where coalesce(refreshed_at at time zone 'UTC', updated_at, created_at) < now() - interval '89 days';
  delete from auth.audit_log_entries where created_at < now() - interval '89 days';
  -- 生年月日の申告で18歳未満と分かった人：30日以内。プロフィールも写真も、まだ作れていない
  delete from auth.users where id in (
    select id from public.accounts where role = 'member' and birthdate is not null and age_verified_at is null and created_at < now() - interval '28 days'
  );
end $$;
revoke execute on function purge_expired from public, anon, authenticated;

-- 毎日 3時20分（日本時間）。pg_cron がない環境（組み込みの PostgreSQL でのテスト）では、予約だけを省く
do $$ begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('koiro-purge', '20 18 * * *', 'select public.purge_expired()');
  end if;
end $$;
