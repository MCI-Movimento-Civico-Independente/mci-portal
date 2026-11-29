-- Lembretes de reunião (1 dia e 1 hora antes). NÃO é migração: rode uma vez no SQL Editor,
-- depois de trocar <ENDERECO_DO_PORTAL>. Rodar de novo atualiza o agendamento.
--
-- Usa o mesmo segredo dos avisos de prazo ('portal_cron_secret', criado em prazos.sql com o
-- valor da variável CRON_SECRET da Vercel). Rode o prazos.sql antes, se ainda não rodou.

create extension if not exists pg_cron;
create extension if not exists pg_net;

-- A cada 10 minutos.
select cron.schedule(
  'portal-lembretes-de-reuniao',
  '*/10 * * * *',
  $$
  select net.http_post(
    url := 'https://<ENDERECO_DO_PORTAL>/api/cron/reunioes',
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
-- Para desligar: select cron.unschedule('portal-lembretes-de-reuniao');
