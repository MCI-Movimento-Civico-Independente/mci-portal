-- Boas-vindas do primeiro acesso ao /org: guarda quando a pessoa viu (ou pulou) a tela.
-- Revise antes de rodar. Idempotente.
--
-- Quem já tem conta hoje NÃO deve ver a tela de "primeiro acesso": ao criar a coluna, todas as
-- contas existentes são marcadas como "já viu". Só quem entrar depois disso vê as boas-vindas.
-- (Se a coluna já existe, nada é alterado.)

do $$
begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'contas' and column_name = 'boas_vindas_em'
  ) then
    alter table public.contas add column boas_vindas_em timestamptz;
    update public.contas set boas_vindas_em = now();
  end if;
end $$;
