-- Índices para as telas mais usadas: quadro do projeto, Início e calendário. Só criam índices
-- (não mudam dados nem colunas) e são idempotentes. Em tabelas grandes, rode fora do horário de
-- pico: criar índice trava escritas na tabela enquanto roda (aqui, segundos).

-- Calendário: tarefas com prazo ou início dentro do período do mês.
create index if not exists tarefas_prazo_idx on public.tarefas (prazo) where prazo is not null;
create index if not exists tarefas_data_inicio_idx on public.tarefas (data_inicio) where data_inicio is not null;

-- Calendário aviso "tarefas em aberto sem data": só as que não têm data nenhuma.
create index if not exists tarefas_sem_data_idx on public.tarefas (id)
  where prazo is null and data_inicio is null and status <> 'concluida';

-- Início: contagem de tarefas abertas por comitê (só tarefas de primeiro nível), lida só do índice,
-- na ordem de id (a mesma da leitura em páginas).
create index if not exists tarefas_abertas_comite_idx on public.tarefas (id) include (comite_slug, projeto_id)
  where pai_id is null and status <> 'concluida';

-- Quadro do projeto: tarefas de primeiro nível de um projeto, lidas em ordem de id.
create index if not exists tarefas_projeto_topo_idx on public.tarefas (projeto_id, id) where pai_id is null;
