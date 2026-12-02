-- Área Documentos (/org/documentos): pastas em árvore, documentos, busca em português, favoritos,
-- recentes, atas de reunião e arquivos dos documentos. Revise antes de rodar. Idempotente.
-- Precisa das migrações de páginas (20261203..20261206), notificações e reuniões.
--
-- RLS ligado e SEM policies, como nas outras tabelas: o acesso é só pelo servidor, que confere o
-- login, o papel e, nas pastas restritas, o comitê.

-- 1) Busca: configuração "pt_unaccent" (português que ignora acentos, nos dois lados da busca).
create extension if not exists unaccent with schema extensions;

do $$
declare dic text;
begin
  select format('%I.%I', n.nspname, d.dictname) into dic
    from pg_ts_dict d join pg_namespace n on n.oid = d.dictnamespace
   where d.dictname = 'unaccent'
   limit 1;
  if dic is null then
    raise exception 'O dicionário "unaccent" não foi encontrado: ative a extensão unaccent.';
  end if;
  if not exists (
    select 1 from pg_ts_config c join pg_namespace n on n.oid = c.cfgnamespace
     where c.cfgname = 'pt_unaccent' and n.nspname = 'public'
  ) then
    create text search configuration public.pt_unaccent (copy = pg_catalog.portuguese);
    execute format(
      'alter text search configuration public.pt_unaccent alter mapping for hword, hword_part, word with %s, portuguese_stem',
      dic
    );
  end if;
end $$;

-- 2) Pastas em árvore. Excluir uma pasta marca ela, as de dentro e os documentos com o MESMO
--    instante em excluido_em: é assim que a Lixeira restaura tudo junto.
create table if not exists public.doc_pastas (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (char_length(btrim(nome)) between 1 and 60),
  pai_id uuid references public.doc_pastas (id) on delete cascade,
  posicao int not null default 0,
  -- Pasta restrita: só membros do comitê e admins veem (vale também para as pastas de dentro).
  comite_slug text references public.comites_org (slug) on update cascade on delete restrict,
  criado_por uuid references public.contas (id) on delete set null,
  criado_em timestamptz not null default now(),
  excluido_em timestamptz
);
create index if not exists doc_pastas_pai_idx on public.doc_pastas (pai_id, posicao) where excluido_em is null;

-- 3) Documentos. `arquivos` guarda os anexos citados (como em projeto_paginas).
create table if not exists public.documentos (
  id uuid primary key default gen_random_uuid(),
  -- Sem pasta: fica na raiz de Documentos.
  pasta_id uuid references public.doc_pastas (id) on delete cascade,
  titulo text not null check (char_length(btrim(titulo)) between 1 and 120),
  conteudo jsonb not null default '{"type":"doc","content":[{"type":"paragraph"}]}'::jsonb
    check (octet_length(conteudo::text) <= 1048576),
  conteudo_texto text not null default '',
  -- Controle de conflito: cada salvamento confere a versão carregada e soma 1.
  versao int not null default 1,
  modelo text not null default 'branco' check (modelo in ('branco', 'ata', 'guia', 'proposta')),
  -- Ata criada a partir de uma reunião.
  reuniao_id uuid references public.reunioes (id) on delete set null,
  arquivos uuid[] not null default '{}',
  criado_por uuid references public.contas (id) on delete set null,
  atualizado_por uuid references public.contas (id) on delete set null,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  excluido_em timestamptz
);
create index if not exists documentos_pasta_idx on public.documentos (pasta_id) where excluido_em is null;
create index if not exists documentos_recentes_idx on public.documentos (atualizado_em desc) where excluido_em is null;
-- Uma ata por reunião (a que está na lixeira não conta).
create unique index if not exists documentos_uma_ata_idx
  on public.documentos (reuniao_id) where reuniao_id is not null and excluido_em is null;
create index if not exists documentos_busca_idx on public.documentos
  using gin (to_tsvector('public.pt_unaccent'::regconfig, titulo || ' ' || conteudo_texto)) where excluido_em is null;

-- 4) Favoritos e "abertos recentemente", por pessoa.
create table if not exists public.documento_favoritos (
  conta_id uuid not null references public.contas (id) on delete cascade,
  documento_id uuid not null references public.documentos (id) on delete cascade,
  criado_em timestamptz not null default now(),
  primary key (conta_id, documento_id)
);
create table if not exists public.documento_acessos (
  conta_id uuid not null references public.contas (id) on delete cascade,
  documento_id uuid not null references public.documentos (id) on delete cascade,
  acessado_em timestamptz not null default now(),
  primary key (conta_id, documento_id)
);
create index if not exists documento_acessos_recentes_idx on public.documento_acessos (conta_id, acessado_em desc);

-- 5) "Mencionada em": onde cada documento cita tarefas e grupos (o servidor mantém ao salvar).
create table if not exists public.documentos_referencias (
  documento_id uuid not null references public.documentos (id) on delete cascade,
  tipo text not null check (tipo in ('tarefa', 'grupo')),
  ref_id uuid not null,
  bloco_id text not null,
  trecho text not null default '',
  primary key (documento_id, tipo, ref_id, bloco_id)
);
create index if not exists documentos_referencias_ref_idx on public.documentos_referencias (tipo, ref_id);

-- 6) Arquivos dos documentos: a mesma tabela dos projetos (e o mesmo bucket "paginas"), com
--    documento_id no lugar de projeto_id. A cota de Documentos soma os que têm projeto_id nulo.
alter table public.projeto_arquivos alter column projeto_id drop not null;
alter table public.projeto_arquivos
  add column if not exists documento_id uuid references public.documentos (id) on delete set null;
create index if not exists projeto_arquivos_documento_idx on public.projeto_arquivos (documento_id);
alter table public.projeto_arquivos drop constraint if exists projeto_arquivos_dono;
alter table public.projeto_arquivos add constraint projeto_arquivos_dono
  check (projeto_id is not null or documento_id is not null);
create index if not exists projeto_arquivos_uso_idx on public.projeto_arquivos (projeto_id) where excluido_em is null;

-- 7) Aviso de armazenamento para os admins (sininho).
alter table public.notificacoes drop constraint if exists notificacoes_tipo_check;
alter table public.notificacoes add constraint notificacoes_tipo_check
  check (tipo in ('mencao', 'atribuicao', 'comentario', 'concluida', 'liberada', 'prazo', 'reuniao', 'armazenamento'));
alter table public.notificacao_preferencias drop constraint if exists notificacao_preferencias_tipo_check;
alter table public.notificacao_preferencias add constraint notificacao_preferencias_tipo_check
  check (tipo in ('mencao', 'atribuicao', 'comentario', 'concluida', 'liberada', 'prazo', 'reuniao', 'armazenamento'));

-- 8) Busca: recebe a consulta já montada pelo servidor (termos com prefixo, ex.: "ata:* & junt:*").
--    O trecho vem com  e  marcando o começo e o fim de cada palavra achada.
create or replace function public.buscar_documentos(p_consulta text, p_limite int default 100)
returns table (id uuid, titulo text, pasta_id uuid, atualizado_em timestamptz, trecho text)
language sql stable set search_path = public, extensions as $$
  with q as (select to_tsquery('public.pt_unaccent'::regconfig, p_consulta) as t)
  select d.id, d.titulo, d.pasta_id, d.atualizado_em,
         ts_headline(
           'public.pt_unaccent'::regconfig, d.conteudo_texto, q.t,
           'StartSel=' || chr(57344) || ', StopSel=' || chr(57345) || ', MaxWords=28, MinWords=10, MaxFragments=1'
         ) as trecho
    from public.documentos d, q
   where d.excluido_em is null
     and to_tsvector('public.pt_unaccent'::regconfig, d.titulo || ' ' || d.conteudo_texto) @@ q.t
   order by ts_rank(to_tsvector('public.pt_unaccent'::regconfig, d.titulo || ' ' || d.conteudo_texto), q.t) desc, d.atualizado_em desc
   limit least(p_limite, 200);
$$;
revoke execute on function public.buscar_documentos(text, int) from public, anon, authenticated;
grant execute on function public.buscar_documentos(text, int) to service_role;

alter table public.doc_pastas enable row level security;
alter table public.documentos enable row level security;
alter table public.documento_favoritos enable row level security;
alter table public.documento_acessos enable row level security;
alter table public.documentos_referencias enable row level security;
