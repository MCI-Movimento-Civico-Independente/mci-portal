-- Conserto: completa reunioes e reuniao_convidados quando elas já existiam num formato antigo.
-- Nesse caso o "create table if not exists" da 20261208120000 não mudou nada, e agendar falhava
-- com "Could not find the 'origem' column of 'reuniao_convidados'". Rode depois da 20261208120000
-- e da 20261209120000. Revise antes. Idempotente; não apaga tabelas nem linhas.

begin;

-- 1. Tira as regras e ligações antigas dessas duas tabelas (as chaves primárias ficam). Primeiro
--    isto, porque uma regra antiga poderia barrar os ajustes abaixo.
do $$
declare r record;
begin
  for r in
    select conrelid::regclass as tabela, conname from pg_constraint
    where conrelid in ('public.reunioes'::regclass, 'public.reuniao_convidados'::regclass)
      and contype in ('c', 'f')
  loop
    execute format('alter table %s drop constraint %I', r.tabela, r.conname);
  end loop;
end $$;

-- 2. Colunas que faltavam.
alter table public.reunioes
  add column if not exists serie_id uuid,
  add column if not exists remarcada_em timestamptz,
  add column if not exists motivo_cancelamento text,
  add column if not exists atualizado_em timestamptz not null default now();

alter table public.reuniao_convidados
  add column if not exists origem text not null default 'avulso';

-- 3. Padrões e obrigatoriedade do esquema combinado.
update public.reunioes set pauta = '' where pauta is null;
alter table public.reunioes
  alter column id set default gen_random_uuid(),
  alter column pauta set default '',
  alter column pauta set not null,
  alter column criado_em set default now();

update public.reuniao_convidados set resposta = 'pendente' where resposta is null;
alter table public.reuniao_convidados
  alter column resposta set default 'pendente',
  alter column resposta set not null;

-- 4. As regras e ligações certas.
alter table public.reunioes
  add constraint reunioes_titulo_check check (char_length(titulo) between 1 and 200),
  add constraint reunioes_duracao_min_check check (duracao_min between 5 and 720),
  add constraint reunioes_criado_por_fkey foreign key (criado_por) references public.contas (id) on delete set null;

alter table public.reuniao_convidados
  add constraint reuniao_convidados_resposta_check check (resposta in ('pendente', 'vou', 'nao_vou')),
  add constraint reuniao_convidados_respondido_por_check check (respondido_por in ('portal', 'telegram')),
  add constraint reuniao_convidados_reuniao_id_fkey foreign key (reuniao_id) references public.reunioes (id) on delete cascade,
  add constraint reuniao_convidados_conta_id_fkey foreign key (conta_id) references public.contas (id) on delete cascade;

alter table public.reunioes enable row level security;
alter table public.reuniao_convidados enable row level security;

commit;

-- A API do Supabase passa a enxergar as colunas novas.
notify pgrst, 'reload schema';

-- Conferência: o esperado é reunioes 14, reuniao_convidados 6 e nenhuma "policy".
select table_name as item, count(*)::int as total from information_schema.columns
 where table_schema = 'public' and table_name in ('reunioes', 'reuniao_convidados') group by table_name
union all
select 'policy em ' || tablename, count(*)::int from pg_policies
 where schemaname = 'public' and tablename in ('reunioes', 'reuniao_convidados') group by tablename
order by 1;
