-- Abas "Visão geral", "Tabela" e "Calendário" nos projetos (junto com o "Cronograma") e as
-- preferências de tela por pessoa (colunas da Tabela). Revise antes de rodar. Idempotente.
-- Não muda dados: só libera os novos tipos de aba. As tarefas e as datas continuam as mesmas.
-- Substitui a migração 20261213120000_cronograma.sql (pode rodar só esta).

alter table public.projeto_abas drop constraint if exists projeto_abas_tipo_check;
alter table public.projeto_abas add constraint projeto_abas_tipo_check
  check (tipo in ('pagina', 'cronograma', 'tabela', 'calendario', 'visao_geral'));

-- Uma aba de cada tipo de visão por projeto (as que estão na lixeira não contam).
drop index if exists public.projeto_abas_um_cronograma_idx;
create unique index if not exists projeto_abas_uma_visao_idx
  on public.projeto_abas (projeto_id, tipo) where tipo <> 'pagina' and excluido_em is null;

-- Preferências de tela de cada pessoa (hoje: quais colunas da Tabela de cada projeto).
create table if not exists public.preferencias_de_tela (
  conta_id uuid not null references public.contas (id) on delete cascade,
  chave text not null check (char_length(chave) between 1 and 120),
  valor jsonb not null,
  atualizado_em timestamptz not null default now(),
  primary key (conta_id, chave)
);
-- Como as demais tabelas: RLS ligado e sem política. Só o servidor (service role) lê e grava.
alter table public.preferencias_de_tela enable row level security;
