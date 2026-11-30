-- Importação de projetos: cria projeto, grupos, tarefas e subtarefas de uma vez só (se algo
-- falhar, nada fica gravado). Revise antes de rodar. Idempotente.

-- Uma linha por importação feita. Serve para o mesmo envio não criar tudo duas vezes.
create table if not exists public.importacoes (
  id uuid primary key,
  conta_id uuid references public.contas (id) on delete set null,
  projeto_id uuid references public.projetos (id) on delete cascade,
  resultado jsonb,
  criado_em timestamptz not null default now()
);
-- RLS ligado e SEM policies, como nas outras tabelas (acesso só pelo servidor).
alter table public.importacoes enable row level security;

-- Recebe o plano já conferido pelo servidor. "id" preenchido em um grupo ou tarefa significa
-- que já existe: nada nele é alterado, só entram os filhos novos.
create or replace function public.portal_importar(p jsonb) returns jsonb
language plpgsql set search_path = public as $$
declare
  v_id uuid := (p ->> 'id')::uuid;
  v_conta uuid := (p ->> 'conta_id')::uuid;
  v_form uuid := (p ->> 'formulario_id')::uuid;
  v_projeto uuid := (p -> 'projeto' ->> 'id')::uuid;
  v_projeto_novo boolean := false;
  v_comite text;
  v_ja record;
  g jsonb;
  t jsonb;
  s jsonb;
  v_grupo uuid;
  v_tarefa uuid;
  v_sub uuid;
  v_numero bigint;
  v_ordem double precision;
  v_ordem_sub double precision;
  n_grupos int := 0;
  n_tarefas int := 0;
  n_subtarefas int := 0;
  v_atribuicoes jsonb := '[]'::jsonb;
  v_resultado jsonb;
begin
  -- Um envio repetido (ou dois cliques juntos) espera o primeiro e devolve o mesmo resultado.
  insert into importacoes (id, conta_id) values (v_id, v_conta) on conflict (id) do nothing;
  if not found then
    select conta_id, resultado into v_ja from importacoes where id = v_id;
    if v_ja.conta_id is distinct from v_conta then
      raise exception 'importacao_de_outra_conta';
    end if;
    return v_ja.resultado || '{"repetida": true}'::jsonb;
  end if;

  if v_projeto is null then
    insert into projetos (comite_slug, nome, descricao, criado_por)
      values (p -> 'projeto' ->> 'comite_slug', p -> 'projeto' ->> 'nome', p -> 'projeto' ->> 'descricao', v_conta)
      returning id, comite_slug into v_projeto, v_comite;
    v_projeto_novo := true;
  else
    select comite_slug into v_comite from projetos where id = v_projeto and status = 'ativo' for update;
    if not found then
      raise exception 'projeto_indisponivel';
    end if;
  end if;

  for g in select value from jsonb_array_elements(p -> 'grupos') loop
    v_grupo := (g ->> 'id')::uuid;
    if v_grupo is null then
      select id into v_grupo from projeto_grupos
        where projeto_id = v_projeto and lower(btrim(nome)) = lower(btrim(g ->> 'nome'));
      if v_grupo is null then
        insert into projeto_grupos (projeto_id, nome, cor, ordem)
          values (v_projeto, g ->> 'nome', g ->> 'cor',
                  coalesce((select max(ordem) from projeto_grupos where projeto_id = v_projeto), 0) + 1)
          returning id into v_grupo;
        n_grupos := n_grupos + 1;
      end if;
    elsif not exists (select 1 from projeto_grupos where id = v_grupo and projeto_id = v_projeto) then
      raise exception 'grupo_indisponivel';
    end if;

    -- As novas entram no fim do grupo, na ordem do plano.
    select greatest(coalesce(max(ordem), 0), extract(epoch from now())) into v_ordem
      from tarefas where grupo_id = v_grupo and pai_id is null;

    for t in select value from jsonb_array_elements(g -> 'tarefas') loop
      v_tarefa := (t ->> 'id')::uuid;
      if v_tarefa is null then
        v_ordem := v_ordem + 1;
        insert into tarefas (titulo, descricao, descricao_doc, prioridade, data_inicio, prazo, responsavel_id,
                             solicitante_id, criado_por, comite_slug, projeto_id, grupo_id, formulario_id, ordem, criado_em)
          values (t ->> 'titulo', t ->> 'descricao',
                  case when jsonb_typeof(t -> 'descricao_doc') = 'object' then t -> 'descricao_doc' end,
                  t ->> 'prioridade', (t ->> 'data_inicio')::date, (t ->> 'prazo')::date, (t ->> 'responsavel_id')::uuid,
                  v_conta, v_conta, v_comite, v_projeto, v_grupo, v_form, v_ordem, clock_timestamp())
          returning id, numero into v_tarefa, v_numero;
        insert into tarefa_historico (tarefa_id, autor_id, tipo) values (v_tarefa, v_conta, 'criada');
        n_tarefas := n_tarefas + 1;
        if t ->> 'responsavel_id' is not null then
          v_atribuicoes := v_atribuicoes || jsonb_build_object(
            'id', v_tarefa, 'numero', v_numero, 'titulo', t ->> 'titulo', 'responsavel_id', t ->> 'responsavel_id');
        end if;
      elsif not exists (select 1 from tarefas where id = v_tarefa and projeto_id = v_projeto and pai_id is null) then
        raise exception 'tarefa_indisponivel';
      end if;

      select greatest(coalesce(max(ordem), 0), extract(epoch from now())) into v_ordem_sub
        from tarefas where pai_id = v_tarefa;

      for s in select value from jsonb_array_elements(coalesce(t -> 'subtarefas', '[]'::jsonb)) loop
        v_ordem_sub := v_ordem_sub + 1;
        -- Como na tela: a subtarefa segue o projeto e o grupo da tarefa original.
        insert into tarefas (titulo, descricao, descricao_doc, prioridade, data_inicio, prazo, responsavel_id,
                             solicitante_id, criado_por, pai_id, ordem, criado_em)
          values (s ->> 'titulo', s ->> 'descricao',
                  case when jsonb_typeof(s -> 'descricao_doc') = 'object' then s -> 'descricao_doc' end,
                  s ->> 'prioridade', (s ->> 'data_inicio')::date, (s ->> 'prazo')::date, (s ->> 'responsavel_id')::uuid,
                  v_conta, v_conta, v_tarefa, v_ordem_sub, clock_timestamp())
          returning id, numero into v_sub, v_numero;
        insert into tarefa_historico (tarefa_id, autor_id, tipo) values (v_sub, v_conta, 'criada');
        insert into tarefa_historico (tarefa_id, autor_id, tipo, para_texto)
          values (v_tarefa, v_conta, 'subtarefa_adicionada', s ->> 'titulo');
        n_subtarefas := n_subtarefas + 1;
        if s ->> 'responsavel_id' is not null then
          v_atribuicoes := v_atribuicoes || jsonb_build_object(
            'id', v_sub, 'numero', v_numero, 'titulo', s ->> 'titulo', 'responsavel_id', s ->> 'responsavel_id');
        end if;
      end loop;
    end loop;
  end loop;

  v_resultado := jsonb_build_object(
    'projeto_id', v_projeto, 'projeto_novo', v_projeto_novo, 'repetida', false,
    'grupos', n_grupos, 'tarefas', n_tarefas, 'subtarefas', n_subtarefas, 'atribuicoes', v_atribuicoes);
  update importacoes set projeto_id = v_projeto, resultado = v_resultado where id = v_id;
  return v_resultado;
end $$;

revoke all on function public.portal_importar(jsonb) from public, anon, authenticated;
grant execute on function public.portal_importar(jsonb) to service_role;
