-- Documentos: pastas em que só admins editam (ex.: "06 · Modelos") e o marcador da estrutura
-- inicial de pastas (criada uma única vez pelo portal, na primeira vez que Documentos abre sem
-- nenhuma pasta). Revise antes de rodar. Idempotente. Roda depois de 20261215120000_documentos.sql.

-- Vale também para as pastas e documentos de dentro. Todos continuam vendo; só admins alteram.
alter table public.doc_pastas add column if not exists edicao_admin boolean not null default false;

-- Marcadores de uma vez só (hoje: "estrutura_inicial"). Se a criação falhar no meio, o portal
-- apaga o marcador e tenta de novo na próxima abertura; as pastas já criadas são reaproveitadas.
create table if not exists public.documentos_config (
  chave text primary key,
  feito_em timestamptz not null default now()
);
alter table public.documentos_config enable row level security;
