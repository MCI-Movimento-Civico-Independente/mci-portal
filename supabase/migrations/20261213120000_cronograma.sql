-- Aba "Cronograma" nos projetos. Revise antes de rodar. Idempotente.
-- Não muda dados: só libera o novo tipo de aba. As datas continuam sendo as das tarefas.

alter table public.projeto_abas drop constraint if exists projeto_abas_tipo_check;
alter table public.projeto_abas add constraint projeto_abas_tipo_check check (tipo in ('pagina', 'cronograma'));

-- Um Cronograma por projeto (os que estão na lixeira não contam).
create unique index if not exists projeto_abas_um_cronograma_idx
  on public.projeto_abas (projeto_id) where tipo = 'cronograma' and excluido_em is null;
