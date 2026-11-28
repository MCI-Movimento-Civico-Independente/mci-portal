-- Notificações do portal e preferências por tipo. Revise antes de rodar. Idempotente.
--
-- RLS ligado e SEM policies, como nas outras tabelas: o acesso é só pelo servidor.

create table if not exists public.notificacoes (
  id uuid primary key default gen_random_uuid(),
  -- Quem recebe.
  conta_id uuid not null references public.contas (id) on delete cascade,
  tipo text not null check (tipo in ('mencao', 'atribuicao', 'comentario', 'concluida', 'liberada', 'prazo')),
  titulo text not null check (char_length(titulo) between 1 and 200),
  corpo text not null default '' check (char_length(corpo) <= 500),
  -- Caminho dentro do portal (começa com /org).
  link text not null,
  ator_conta_id uuid references public.contas (id) on delete set null,
  origem_tipo text not null,
  origem_id uuid not null,
  -- Identifica o acontecimento: o mesmo não notifica a mesma pessoa duas vezes.
  referencia text not null,
  -- Falso quando a pessoa desligou o portal para o tipo (a linha só evita repetir o Telegram).
  no_portal boolean not null default true,
  lida_em timestamptz,
  criado_em timestamptz not null default now(),
  unique (conta_id, tipo, referencia)
);

create index if not exists notificacoes_lista_idx
  on public.notificacoes (conta_id, criado_em desc) where no_portal;
create index if not exists notificacoes_nao_lidas_idx
  on public.notificacoes (conta_id) where no_portal and lida_em is null;

create table if not exists public.notificacao_preferencias (
  conta_id uuid not null references public.contas (id) on delete cascade,
  tipo text not null check (tipo in ('mencao', 'atribuicao', 'comentario', 'concluida', 'liberada', 'prazo')),
  no_portal boolean not null,
  no_telegram boolean not null,
  primary key (conta_id, tipo)
);

alter table public.notificacoes enable row level security;
alter table public.notificacao_preferencias enable row level security;
