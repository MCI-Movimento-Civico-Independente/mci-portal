-- Jogos: convidados (quem entra pelo link da sala sem conta no portal).
--
-- Revise antes de rodar (SQL Editor do Supabase ou `supabase db push`). É idempotente.
-- Precisa também ligar, no painel do Supabase, Authentication > Sign In / Providers >
-- "Allow anonymous sign-ins". O convidado ganha um login anônimo (papel `authenticated`,
-- com is_anonymous = true no token) e NÃO ganha linha em `contas`: não vira membro,
-- não aparece em listas, no admin nem no bot. Ele só existe dentro das partidas.

-- 1. O jogador da sala passa a ser "conta (membro) ou login anônimo (convidado)".
--    Por isso sai a chave estrangeira para `contas`; o servidor continua sendo o único que grava.
alter table public.jogo_sala_jogadores drop constraint if exists jogo_sala_jogadores_conta_id_fkey;
comment on column public.jogo_sala_jogadores.conta_id is
  'Quem joga: id da conta (membro) ou id do login anônimo do Supabase (convidado).';

-- Quem cria a sala é sempre membro, mas a sala pode passar para um convidado se o anfitrião sair.
alter table public.jogo_salas drop constraint if exists jogo_salas_anfitriao_fkey;

-- 2. Canal ao vivo da sala: vale para o membro (pela conta) e para o convidado (pelo login anônimo).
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
      left join public.contas c on c.id = j.conta_id
     where j.sala_id = sala
       and j.saiu_em is null
       and (
         c.auth_user_id = auth.uid()
         or (c.id is null and j.conta_id = auth.uid() and coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false))
       )
  );
end;
$$;

revoke all on function public.jogos_estou_na_sala(text) from public, anon;
grant execute on function public.jogos_estou_na_sala(text) to authenticated;
