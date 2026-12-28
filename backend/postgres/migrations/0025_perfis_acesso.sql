-- Perfis de acesso: o administrador escolhe o que cada perfil (motoboy,
-- supervisor, administrador) pode usar. Só guarda o que foi configurado:
-- permissão sem linha aqui vale o padrão do código (igual ao comportamento
-- de antes desta migration), então aplicar a migration não muda nada sozinha.

begin;

create table if not exists perfil_permissoes (
  perfil text not null,
  permissao text not null,
  permitido boolean not null,
  atualizado_em timestamptz not null default now(),
  atualizado_por_admin uuid references usuarios_admin(id) on delete set null,
  primary key (perfil, permissao),
  constraint ck_perfil_permissoes_perfil
    check (perfil in ('motoboy', 'supervisor', 'administrador'))
);

-- Quem mudou o quê e quando. Só se acrescenta: não se altera nem se apaga.
create table if not exists perfil_permissoes_historico (
  id uuid primary key default gen_random_uuid(),
  perfil text not null,
  permissao text not null,
  permitido_anterior boolean,
  permitido_novo boolean not null,
  alterado_por_admin uuid references usuarios_admin(id) on delete set null,
  alterado_em timestamptz not null default now(),
  constraint ck_perfil_permissoes_historico_perfil
    check (perfil in ('motoboy', 'supervisor', 'administrador'))
);

create index if not exists idx_perfil_permissoes_historico_em
  on perfil_permissoes_historico(alterado_em desc);

create or replace function bloquear_alteracao_historico_permissoes()
returns trigger language plpgsql as $$
begin
  raise exception 'O histórico de permissões não pode ser alterado nem apagado.';
end;
$$;

drop trigger if exists trg_bloquear_historico_permissoes
  on perfil_permissoes_historico;
create trigger trg_bloquear_historico_permissoes
  before update or delete on perfil_permissoes_historico
  for each row execute function bloquear_alteracao_historico_permissoes();

commit;
