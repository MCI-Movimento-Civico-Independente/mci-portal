-- Jogos da comunidade: salas, jogadores, pacotes de cartas e o canal ao vivo de cada sala.
--
-- Revise antes de rodar (SQL Editor do Supabase ou `supabase db push`).
-- É idempotente: pode rodar mais de uma vez sem efeito colateral.
--
-- Como o resto do portal, o navegador não lê estas tabelas: o servidor lê e grava com a
-- service role, sempre pela conta da sessão. A única coisa que o navegador acessa direto é o
-- Realtime (cursores e o aviso "o estado mudou"), liberado pelas policies do fim do arquivo.

-- 1. Pacotes e cartas. Ficam no banco para a organização poder criar pacotes depois.
create table if not exists public.cartas_pacotes (
  slug text primary key check (slug ~ '^[a-z0-9-]{1,40}$'),
  jogo text not null default 'plenario',
  nome text not null,
  descricao text,
  ordem int not null default 0,
  ativo boolean not null default true,
  criado_em timestamptz not null default now()
);

create table if not exists public.cartas (
  id bigint generated always as identity primary key,
  pacote text not null references public.cartas_pacotes (slug) on delete cascade,
  -- pauta: a carta escura, com lacunas (____). resposta: a carta clara.
  tipo text not null check (tipo in ('pauta', 'resposta')),
  texto text not null check (char_length(texto) between 1 and 200),
  lacunas smallint not null default 0 check (lacunas between 0 and 3),
  ativa boolean not null default true,
  criado_em timestamptz not null default now(),
  unique (pacote, tipo, texto)
);
create index if not exists cartas_pacote_idx on public.cartas (pacote) where ativa;

-- 2. Salas. O estado da partida inteiro (baralho, mãos, rodada) fica em `estado`, que só o
--    servidor lê; `versao` evita que duas jogadas ao mesmo tempo se atropelem.
create table if not exists public.jogo_salas (
  id uuid primary key default gen_random_uuid(),
  jogo text not null,
  codigo text not null unique check (codigo ~ '^[A-Z0-9]{5}$'),
  nome text not null check (char_length(nome) between 1 and 60),
  anfitriao uuid not null references public.contas (id) on delete cascade,
  -- saguao: esperando gente; jogando; encerrada.
  status text not null default 'saguao' check (status in ('saguao', 'jogando', 'encerrada')),
  publica boolean not null default true,
  max_jogadores smallint not null default 10,
  jogadores_n smallint not null default 0,
  estado jsonb not null default '{}'::jsonb,
  versao int not null default 0,
  criada_em timestamptz not null default now(),
  atualizada_em timestamptz not null default now()
);
create index if not exists jogo_salas_abertas_idx on public.jogo_salas (jogo, atualizada_em desc) where status <> 'encerrada';

create table if not exists public.jogo_sala_jogadores (
  sala_id uuid not null references public.jogo_salas (id) on delete cascade,
  conta_id uuid not null references public.contas (id) on delete cascade,
  entrou_em timestamptz not null default now(),
  saiu_em timestamptz,
  primary key (sala_id, conta_id)
);
create index if not exists jogo_sala_jogadores_conta_idx on public.jogo_sala_jogadores (conta_id) where saiu_em is null;

alter table public.cartas_pacotes enable row level security;
alter table public.cartas enable row level security;
alter table public.jogo_salas enable row level security;
alter table public.jogo_sala_jogadores enable row level security;

-- 3. Realtime. Canais privados:
--    'jogos:salas'  → aviso de que a lista de salas mudou (qualquer pessoa logada lê);
--    'sala:<uuid>'  → cursores, presença e o aviso "o estado mudou" (só quem está na sala).
create or replace function public.jogos_estou_na_sala(topico text)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  sala uuid;
begin
  if topico !~ '^sala:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    return false;
  end if;
  sala := substring(topico from 6)::uuid;
  return exists (
    select 1
      from public.jogo_sala_jogadores j
      join public.contas c on c.id = j.conta_id
     where j.sala_id = sala
       and j.saiu_em is null
       and c.auth_user_id = auth.uid()
  );
end;
$$;
revoke all on function public.jogos_estou_na_sala(text) from public, anon;
grant execute on function public.jogos_estou_na_sala(text) to authenticated;

drop policy if exists "jogos: ouvir canais" on realtime.messages;
create policy "jogos: ouvir canais" on realtime.messages
  for select to authenticated
  using (
    realtime.messages.extension in ('broadcast', 'presence')
    and (realtime.topic() = 'jogos:salas' or public.jogos_estou_na_sala(realtime.topic()))
  );

drop policy if exists "jogos: falar na sala" on realtime.messages;
create policy "jogos: falar na sala" on realtime.messages
  for insert to authenticated
  with check (
    realtime.messages.extension in ('broadcast', 'presence')
    and public.jogos_estou_na_sala(realtime.topic())
  );
