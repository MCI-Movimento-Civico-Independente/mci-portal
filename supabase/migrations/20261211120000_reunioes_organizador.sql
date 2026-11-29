-- Quem organiza a reunião vai a ela. Rode depois da 20261210120000. Revise antes. Idempotente.

-- 1. Na remarcação (mesma transação que muda inicio_em) as respostas voltam para "pendente",
--    menos a de quem criou a reunião, que volta para "vou".
create or replace function public.reuniao_zerar_respostas() returns trigger
language plpgsql set search_path = public as $$
begin
  update public.reuniao_convidados
     set resposta       = case when conta_id = new.criado_por then 'vou' else 'pendente' end,
         respondido_em  = case when conta_id = new.criado_por then now() end,
         respondido_por = case when conta_id = new.criado_por then 'portal' end
   where reuniao_id = new.id;
  return new;
end $$;

revoke all on function public.reuniao_zerar_respostas() from public, anon, authenticated;

-- 2. Reuniões que ainda vão acontecer e em que quem criou está como "pendente".
update public.reuniao_convidados c
   set resposta = 'vou', respondido_em = now(), respondido_por = 'portal'
  from public.reunioes r
 where r.id = c.reuniao_id
   and c.conta_id = r.criado_por
   and c.resposta = 'pendente'
   and r.cancelada_em is null
   and r.inicio_em > now();
