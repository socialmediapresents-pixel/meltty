-- 手元で試すときだけ使うデータ。本物のサーバーには入らない
update registration set invite_code = 'koiro-local';
insert into ads (placement, sponsor, title, body, cta, icon, cpm, cpc, monthly_fee, start_date, end_date) values
  ('banner', '花屋ルミエ（架空）', '今週の部屋に、小さな花を', '500円から選べるミニブーケ', '見る', 'flower', 120, 15, 0, current_date - 1, current_date + 365),
  ('talk', 'そよかぜトラベル（架空）', '日帰りで行く、海の見える町', '朝に出て、夕日を見て帰る。', 'プランを見る', 'plane', 400, 30, 0, current_date - 1, current_date + 365);
update push_config set url = 'http://supabase_kong_koiro:8000/functions/v1/push';
