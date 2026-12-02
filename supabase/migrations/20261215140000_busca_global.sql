-- Busca global (Ctrl+K): tarefas, projetos, páginas de projeto, pessoas e comitês, sem diferenciar
-- acento nem maiúscula. Os documentos usam a função buscar_documentos (migração de Documentos).
-- Revise antes de rodar. Idempotente. Só o servidor (service role) executa; o servidor ainda
-- filtra o que a pessoa pode ver (pastas e projetos restritos) antes de mostrar.
-- Precisa da extensão unaccent (criada em 20261215120000_documentos.sql).

create extension if not exists unaccent with schema extensions;

create or replace function public.buscar_global(p_termo text, p_numero int default null, p_limite int default 30)
returns table (tipo text, id text, titulo text, detalhe text, projeto_id uuid, aba_id uuid, numero int)
language sql stable set search_path = public, extensions as $$
  with q as (
    select '%' || replace(replace(replace(unaccent(lower(btrim(p_termo))), '\', '\\'), '%', '\%'), '_', '\_') || '%' as padrao
  )
  (select 'tarefa'::text, t.id::text, t.titulo, p.nome, t.projeto_id, null::uuid, t.numero
     from public.tarefas t left join public.projetos p on p.id = t.projeto_id, q
    where t.pai_id is null
      and ((p_numero is not null and t.numero = p_numero) or unaccent(lower(t.titulo)) like q.padrao)
    order by (p_numero is not null and t.numero = p_numero) desc, t.numero desc
    limit least(p_limite, 100))
  union all
  (select 'projeto'::text, p.id::text, p.nome, case when p.status = 'arquivado' then 'Arquivado' end, p.id, null::uuid, null::int
     from public.projetos p, q
    where unaccent(lower(p.nome)) like q.padrao
    order by (p.status = 'ativo') desc, p.nome
    limit least(p_limite, 100))
  union all
  (select 'pagina'::text, a.id::text, a.titulo, p.nome, a.projeto_id, a.id, null::int
     from public.projeto_abas a
     join public.projetos p on p.id = a.projeto_id
     left join public.projeto_paginas g on g.aba_id = a.id, q
    where a.tipo = 'pagina' and a.excluido_em is null
      and (unaccent(lower(a.titulo)) like q.padrao or unaccent(lower(g.conteudo_texto)) like q.padrao)
    order by (unaccent(lower(a.titulo)) like q.padrao) desc, a.titulo
    limit least(p_limite, 100))
  union all
  (select 'pessoa'::text, c.id::text, coalesce(nullif(btrim(c.nome), ''), 'Membro'), case c.papel when 'admin' then 'Admin' else 'Organização' end, null::uuid, null::uuid, null::int
     from public.contas c, q
    where c.papel in ('organizacao', 'admin') and unaccent(lower(coalesce(c.nome, ''))) like q.padrao
    order by c.nome
    limit least(p_limite, 100))
  union all
  (select 'comite'::text, o.slug, o.nome, null::text, null::uuid, null::uuid, null::int
     from public.comites_org o, q
    where unaccent(lower(o.nome)) like q.padrao or unaccent(lower(o.slug)) like q.padrao
    order by o.ordem
    limit least(p_limite, 100));
$$;
revoke execute on function public.buscar_global(text, int, int) from public, anon, authenticated;
grant execute on function public.buscar_global(text, int, int) to service_role;
