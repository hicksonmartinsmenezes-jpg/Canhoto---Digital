import "server-only";

// Aplica as permissões configuradas em /perfis ao operador logado.
// Administrador sempre pode. Supervisor (colaborador gestor_setor) segue o que
// o administrador configurou para o perfil "supervisor".

import { redirect } from "next/navigation";
import { getPermissoesDoPerfil } from "@/lib/data/permissoes";
import type { OperadorAutenticado } from "@/lib/operador-auth";
import type { ChavePermissao } from "@/lib/permissoes";
import { obterSessaoOperador } from "@/lib/sessao-operador";

export const MENSAGEM_SEM_PERMISSAO =
  "Seu perfil não tem permissão para esta ação. Fale com o administrador.";

export async function operadorPode(
  operador: OperadorAutenticado,
  chave: ChavePermissao
): Promise<boolean> {
  if (operador.tipo === "admin") return true;
  const permissoes = await getPermissoesDoPerfil("supervisor");
  return permissoes[chave] === true;
}

// Para páginas: sem sessão vai para o login; sem permissão volta ao Dashboard.
export async function exigirPermissaoNaPagina(
  chave: ChavePermissao
): Promise<void> {
  const sessao = await obterSessaoOperador();
  if (!sessao) redirect("/login");
  if (sessao.tipo === "admin") return;

  const permissoes = await getPermissoesDoPerfil("supervisor");
  if (permissoes[chave] !== true) redirect("/");
}
