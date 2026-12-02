-- Bônus de entrega no prazo: de 5 para 3 XP. Revise antes de rodar. Idempotente.
-- Vale só para conclusões novas: o XP já concedido não muda.

update public.xp_regras set xp = 3 where acao = 'tarefa_no_prazo';
