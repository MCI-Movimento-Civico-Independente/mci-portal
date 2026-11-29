-- Reuniões, convidados, membros dos comitês e o aviso "reuniao". Revise antes de rodar. Idempotente.
--
-- As duas tabelas de reunião seguem o esquema combinado com o mci-bot, que grava as respostas
-- dos botões "Vou" e "Não vou" direto nelas: não mude colunas sem mudar o bot também.
-- RLS ligado e SEM policies, como nas outras tabelas: o acesso é só pelo servidor.

create table if not exists public.reunioes (
  id uuid primary key default gen_random_uuid(),
  titulo text not null check (char_length(titulo) between 1 and 200),
  pauta text not null default '',
  inicio_em timestamptz not null,
  duracao_min integer not null check (duracao_min between 5 and 720),
  local text,
  link text,
  criado_por uuid references public.contas (id) on delete set null,
  serie_id uuid,                     -- reservado para reuniões repetidas
  remarcada_em timestamptz,
  cancelada_em timestamptz,
  motivo_cancelamento text,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

create table if not exists public.reuniao_convidados (
  reuniao_id uuid not null references public.reunioes (id) on delete cascade,
  conta_id uuid not null references public.contas (id) on delete cascade,
  origem text not null default 'avulso',          -- 'avulso' ou o slug do comitê
  resposta text not null default 'pendente'
    check (resposta in ('pendente', 'vou', 'nao_vou')),
  respondido_em timestamptz,
  respondido_por text check (respondido_por in ('portal', 'telegram')),
  primary key (reuniao_id, conta_id)
);

alter table public.reunioes enable row level security;
alter table public.reuniao_convidados enable row level security;

create index if not exists reunioes_inicio_idx on public.reunioes (inicio_em);
create index if not exists reuniao_convidados_conta_idx on public.reuniao_convidados (conta_id);

-- Membros dos comitês do portal (a lista passa a ser mantida aqui, na tela "Membros").
create table if not exists public.comite_membros (
  comite_slug text not null references public.comites_org (slug) on update cascade on delete cascade,
  conta_id uuid not null references public.contas (id) on delete cascade,
  papel text not null default 'membro' check (papel in ('coordenador', 'membro')),
  entrou_em timestamptz not null default now(),
  primary key (comite_slug, conta_id)
);

create index if not exists comite_membros_conta_idx on public.comite_membros (conta_id);
alter table public.comite_membros enable row level security;

-- Novo tipo de notificação.
alter table public.notificacoes drop constraint if exists notificacoes_tipo_check;
alter table public.notificacoes add constraint notificacoes_tipo_check
  check (tipo in ('mencao', 'atribuicao', 'comentario', 'concluida', 'liberada', 'prazo', 'reuniao'));
alter table public.notificacao_preferencias drop constraint if exists notificacao_preferencias_tipo_check;
alter table public.notificacao_preferencias add constraint notificacao_preferencias_tipo_check
  check (tipo in ('mencao', 'atribuicao', 'comentario', 'concluida', 'liberada', 'prazo', 'reuniao'));
