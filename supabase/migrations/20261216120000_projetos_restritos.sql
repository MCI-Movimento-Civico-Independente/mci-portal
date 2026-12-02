-- Projetos restritos: campo opcional "quem pode ver". Vazio: toda a organização vê o projeto, as
-- abas, as tarefas e as páginas. Com um comitê: só membros dele e admins veem. Revise antes de
-- rodar. Idempotente. Não muda dados: todos os projetos continuam abertos à organização.
--
-- Atenção ao nome: projetos.comite_slug já existe e é o comitê DONO do projeto (obrigatório).
-- Este campo novo é só de visibilidade, e pode ser outro comitê.

alter table public.projetos
  add column if not exists restrito_ao_comite text
    references public.comites_org (slug) on update cascade on delete restrict;

create index if not exists projetos_restritos_idx on public.projetos (restrito_ao_comite)
  where restrito_ao_comite is not null;
