-- Foto de perfil de cada usuário (administrador, supervisor e motoboy).
-- Guarda só o caminho relativo do arquivo no diretório de uploads; sem foto
-- o campo fica nulo. Aplicar como o dono das tabelas (canhoto_app) ou
-- conferir o dono depois.

begin;

alter table usuarios_admin add column if not exists foto_perfil text;
alter table colaboradores add column if not exists foto_perfil text;
alter table motoboys add column if not exists foto_perfil text;

commit;
