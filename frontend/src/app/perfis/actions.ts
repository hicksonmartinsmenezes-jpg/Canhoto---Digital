"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { obterAdminAutenticado } from "@/lib/admin-auth";
import { getDb } from "@/lib/db";
import { mensagemErroBanco } from "@/lib/db/errors";
import { perfilPermissoes, perfilPermissoesHistorico } from "@/lib/db/schema";
import {
  calcularMudancas,
  isPerfilConfiguravel,
  resolverPermissoes,
} from "@/lib/permissoes";
import { checarRateLimit } from "@/lib/rate-limit";

export interface SalvarPerfilResult {
  ok: boolean;
  error?: string;
  /** Quantas permissões mudaram (0 = nada a salvar). */
  alteradas?: number;
}

// Só o administrador muda permissões. O perfil "administrador" não é
// configurável: não existe pedido que o altere.
export async function salvarPermissoesPerfil(
  perfil: string,
  valores: Record<string, boolean>
): Promise<SalvarPerfilResult> {
  const admin = await obterAdminAutenticado();
  if (!admin) {
    return { ok: false, error: "Sessão administrativa inválida ou expirada." };
  }

  if (!isPerfilConfiguravel(perfil)) {
    return { ok: false, error: "Este perfil não pode ser alterado." };
  }

  const limite = await checarRateLimit("salvarPermissoesPerfil");
  if (!limite.permitido) {
    return {
      ok: false,
      error:
        "Muitas tentativas em pouco tempo — aguarde um minuto e tente de novo.",
    };
  }

  const db = getDb();
  if (!db) {
    return { ok: false, error: "Banco de dados não configurado." };
  }

  try {
    const alteradas = await db.transaction(async (tx) => {
      const gravadas = await tx
        .select({
          permissao: perfilPermissoes.permissao,
          permitido: perfilPermissoes.permitido,
        })
        .from(perfilPermissoes)
        .where(eq(perfilPermissoes.perfil, perfil));

      const atuais = resolverPermissoes(perfil, gravadas);
      const mudancas = calcularMudancas(perfil, atuais, valores);
      if (mudancas === null) return null;

      for (const mudanca of mudancas) {
        const anterior = gravadas.find((g) => g.permissao === mudanca.chave);
        await tx
          .insert(perfilPermissoes)
          .values({
            perfil,
            permissao: mudanca.chave,
            permitido: mudanca.para,
            atualizadoPorAdmin: admin.usuarioAdminId,
          })
          .onConflictDoUpdate({
            target: [perfilPermissoes.perfil, perfilPermissoes.permissao],
            set: {
              permitido: mudanca.para,
              atualizadoEm: new Date().toISOString(),
              atualizadoPorAdmin: admin.usuarioAdminId,
            },
          });
        await tx.insert(perfilPermissoesHistorico).values({
          perfil,
          permissao: mudanca.chave,
          permitidoAnterior: anterior ? anterior.permitido : null,
          permitidoNovo: mudanca.para,
          alteradoPorAdmin: admin.usuarioAdminId,
        });
      }
      return mudancas.length;
    });

    if (alteradas === null) {
      return { ok: false, error: "Pedido inválido." };
    }

    // O menu muda junto: atualiza o layout inteiro.
    revalidatePath("/", "layout");
    return { ok: true, alteradas };
  } catch (error) {
    return { ok: false, error: mensagemErroBanco("salvarPermissoesPerfil", error) };
  }
}
