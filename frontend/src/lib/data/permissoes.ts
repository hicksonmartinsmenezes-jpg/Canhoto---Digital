// Leitura das permissões de cada perfil. Sem DATABASE_URL (build do CI) vale
// o padrão do código, como nas demais leituras.

import { asc, desc, eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import {
  perfilPermissoes,
  perfilPermissoesHistorico,
  usuariosAdmin,
} from "@/lib/db/schema";
import {
  resolverPermissoes,
  type ChavePermissao,
  type PerfilConfiguravel,
} from "@/lib/permissoes";

export async function getPermissoesDoPerfil(
  perfil: PerfilConfiguravel
): Promise<Record<ChavePermissao, boolean>> {
  const db = getDb();
  if (!db) return resolverPermissoes(perfil, []);

  const gravadas = await db
    .select({
      permissao: perfilPermissoes.permissao,
      permitido: perfilPermissoes.permitido,
    })
    .from(perfilPermissoes)
    .where(eq(perfilPermissoes.perfil, perfil))
    .orderBy(asc(perfilPermissoes.permissao));

  return resolverPermissoes(perfil, gravadas);
}

export interface AlteracaoPermissao {
  perfil: string;
  permissao: string;
  permitidoAnterior: boolean | null;
  permitidoNovo: boolean;
  alteradoPor: string | null;
  alteradoEm: string;
}

/** As últimas alterações, da mais recente para a mais antiga. */
export async function getHistoricoPermissoes(
  limite = 20
): Promise<AlteracaoPermissao[]> {
  const db = getDb();
  if (!db) return [];

  return db
    .select({
      perfil: perfilPermissoesHistorico.perfil,
      permissao: perfilPermissoesHistorico.permissao,
      permitidoAnterior: perfilPermissoesHistorico.permitidoAnterior,
      permitidoNovo: perfilPermissoesHistorico.permitidoNovo,
      alteradoPor: usuariosAdmin.email,
      alteradoEm: perfilPermissoesHistorico.alteradoEm,
    })
    .from(perfilPermissoesHistorico)
    .leftJoin(
      usuariosAdmin,
      eq(perfilPermissoesHistorico.alteradoPorAdmin, usuariosAdmin.id)
    )
    .orderBy(desc(perfilPermissoesHistorico.alteradoEm))
    .limit(limite);
}
