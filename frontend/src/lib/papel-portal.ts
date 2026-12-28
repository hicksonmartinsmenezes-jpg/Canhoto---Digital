import "server-only";
import { obterUsuarioAdminIdDaSessao } from "@/lib/admin-session";
import { obterSessaoColaborador } from "@/lib/colaborador-session";
import { getPermissoesDoPerfil } from "@/lib/data/permissoes";

// Só para MONTAR O MENU (esconder o que o gestor_setor não pode abrir).
// Lê apenas os cookies assinados, sem consultar o banco — a autorização de
// verdade é feita em cada página/Server Action (ver sessao-operador.ts).
export type PapelPortal = "admin" | "gestor_setor" | null;

export async function obterPapelPortal(): Promise<PapelPortal> {
  if (await obterUsuarioAdminIdDaSessao()) return "admin";
  if (await obterSessaoColaborador()) return "gestor_setor";
  return null;
}

// Chaves de permissão que o menu deve esconder para este papel. Só o
// supervisor tem permissões configuráveis; administrador vê tudo.
export async function obterPermissoesNegadas(
  papel: PapelPortal
): Promise<string[]> {
  if (papel !== "gestor_setor") return [];
  const permissoes = await getPermissoesDoPerfil("supervisor");
  return Object.entries(permissoes)
    .filter(([, permitido]) => !permitido)
    .map(([chave]) => chave);
}
