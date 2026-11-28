-- Agendamento diário dos avisos de prazo. NÃO é migração: rode uma vez no SQL Editor,
-- depois de trocar os dois valores marcados com <...>. Rodar de novo atualiza o agendamento.

create extension if not exists pg_cron;
create extension if not exists pg_net;

-- 1) Guarde o mesmo valor da variável CRON_SECRET da Vercel no cofre do Supabase
--    (rode só na primeira vez; para trocar, use vault.update_secret).
select vault.create_secret('<VALOR_DO_CRON_SECRET>', 'portal_cron_secret');

-- 2) Todo dia às 11:00 UTC (08:00 em Brasília).
select cron.schedule(
  'portal-avisos-de-prazo',
  '0 11 * * *',
  $$
  select net.http_post(
    url := 'https://<ENDERECO_DO_PORTAL>/api/cron/prazos',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'portal_cron_secret')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 30000
  );
  $$
);

-- Para conferir: select * from cron.job;  select * from net._http_response order by created desc limit 5;
-- Para desligar: select cron.unschedule('portal-avisos-de-prazo');
