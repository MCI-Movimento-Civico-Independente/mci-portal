-- Ajustes das reuniões. Rode depois da 20261208120000_reunioes.sql. Revise antes. Idempotente.

-- 1. Remarcar zera as respostas na MESMA transação que muda inicio_em: o mci-bot depende disso.
--    Vale para qualquer mudança de horário, venha de onde vier.
create or replace function public.reuniao_zerar_respostas() returns trigger
language plpgsql set search_path = public as $$
begin
  update public.reuniao_convidados
     set resposta = 'pendente', respondido_em = null, respondido_por = null
   where reuniao_id = new.id;
  return new;
end $$;

revoke all on function public.reuniao_zerar_respostas() from public, anon, authenticated;

drop trigger if exists reunioes_remarcada on public.reunioes;
create trigger reunioes_remarcada
  after update of inicio_em on public.reunioes
  for each row when (old.inicio_em is distinct from new.inicio_em)
  execute function public.reuniao_zerar_respostas();

-- 2. Convites (com botões) que ainda não foram confirmados pelo bot. A rotina das reuniões
--    reenvia os que falharam; a linha some quando o bot responde.
create table if not exists public.reuniao_envios (
  reuniao_id uuid not null references public.reunioes (id) on delete cascade,
  conta_id uuid not null references public.contas (id) on delete cascade,
  -- Muda a cada convite novo, para um envio antigo não apagar o mais recente.
  id uuid not null,
  -- O que vai para o bot: título, corpo, caminho do link e campos da reunião.
  pedido jsonb not null,
  -- Quantas vezes falhou.
  tentativas integer not null default 0,
  proxima_em timestamptz not null,
  criado_em timestamptz not null default now(),
  primary key (reuniao_id, conta_id)
);

create index if not exists reuniao_envios_proxima_idx on public.reuniao_envios (proxima_em);
alter table public.reuniao_envios enable row level security;

-- 3. O aviso de convite leva um trecho da pauta: o corpo passa a aceitar 700 caracteres.
alter table public.notificacoes drop constraint if exists notificacoes_corpo_check;
alter table public.notificacoes add constraint notificacoes_corpo_check check (char_length(corpo) <= 700);
