-- Área da comunidade: descrição curta de cada comitê (aparece em /comunidade/comites).
-- Idempotente. Sem esta migração a página funciona, só que sem a descrição.
-- Só preenche a descrição de quem ainda não tem: textos editados à mão ficam como estão.

alter table public.comites_org add column if not exists descricao text check (descricao is null or char_length(descricao) <= 400);

update public.comites_org set descricao = 'Cuida da direção do movimento: prioridades, calendário e a ligação entre os comitês.' where slug = 'coordenacao' and descricao is null;
update public.comites_org set descricao = 'Pesquisa dados públicos e monta as pautas e os dossiês que alimentam o conteúdo.' where slug = 'pesquisa' and descricao is null;
update public.comites_org set descricao = 'Mantém o portal, o bot e as automações no ar, e resolve a logística das ferramentas.' where slug = 'ti' and descricao is null;
update public.comites_org set descricao = 'Transforma ideias em peças: design, vídeo e edição para as redes do movimento.' where slug = 'midia' and descricao is null;
update public.comites_org set descricao = 'Escreve os textos, roteiros e posts que levam as pautas ao público.' where slug = 'conteudo' and descricao is null;
