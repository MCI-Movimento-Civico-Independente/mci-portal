-- Lembretes de reunião e reenvio de convites que falharam. NÃO é migração: rode no SQL Editor,
-- depois de trocar <ENDERECO_DO_PORTAL>. Rodar de novo atualiza o agendamento.
--
-- Usa o mesmo segredo dos avisos de prazo ('portal_cron_secret', criado em prazos.sql com o
-- valor da variável CRON_SECRET da Vercel). Rode o prazos.sql antes, se ainda não rodou.
-- Precisa da migração 20261209120000_reunioes_ajustes.sql.

create extension if not exists pg_cron;
create extension if not exists pg_net;

-- Olha a cada minuto, mas só chama o portal de 10 em 10 minutos (lembretes) ou quando há
-- convite esperando reenvio.
select cron.schedule(
  'portal-lembretes-de-reuniao',
  '* * * * *',
  $$
  select net.http_post(
    url := 'https://<ENDERECO_DO_PORTAL>/api/cron/reunioes',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'portal_cron_secret')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 30000
  )
  where extract(minute from now())::int % 10 = 0
     or exists (select 1 from public.reuniao_envios where proxima_em <= now());
  $$
);

-- Para conferir: select * from cron.job;  select * from net._http_response order by created desc limit 5;
--   select * from reuniao_envios;  (convites esperando)
-- Para desligar: select cron.unschedule('portal-lembretes-de-reuniao');
