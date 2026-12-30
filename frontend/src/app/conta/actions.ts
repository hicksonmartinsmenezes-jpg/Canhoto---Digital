"use server";

import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { trocarFoto, removerFoto, type AlvoConta, type ResultadoConta } from "@/lib/conta-servidor";
import { validarNovaSenha } from "@/lib/conta-validacao";
import { getDb } from "@/lib/db";
import { mensagemErroBanco } from "@/lib/db/errors";
import { colaboradores, usuariosAdmin } from "@/lib/db/schema";
import { obterOperadorAutenticado } from "@/lib/operador-auth";
import {
  checarRateLimit,
  contaBloqueadaPorFalhas,
  limparFalhasLogin,
  registrarFalhaLogin,
} from "@/lib/rate-limit";

const ERRO_SESSAO = "Sessão inválida ou expirada. Entre de novo.";
const ERRO_LIMITE = "Muitas tentativas em pouco tempo — aguarde um minuto e tente de novo.";

// Quem está logado no portal (administrador ou supervisor). O id vem sempre
// da sessão: ninguém consegue mexer na conta de outra pessoa por aqui.
async function alvoDaSessao(): Promise<AlvoConta | null> {
  const operador = await obterOperadorAutenticado();
  if (!operador) return null;
  return operador.tipo === "admin"
    ? { tipo: "admin", id: operador.usuarioAdminId }
    : { tipo: "colaborador", id: operador.colaboradorId };
}

export async function alterarMinhaSenha(
  atual: string,
  nova: string,
  confirmacao: string
): Promise<ResultadoConta> {
  const alvo = await alvoDaSessao();
  if (!alvo) return { ok: false, error: ERRO_SESSAO };

  const limite = await checarRateLimit("alterarMinhaSenha");
  if (!limite.permitido) return { ok: false, error: ERRO_LIMITE };
  if (contaBloqueadaPorFalhas("alterarMinhaSenha", alvo.id)) {
    return { ok: false, error: "Muitas tentativas erradas. Aguarde 15 minutos." };
  }

  const invalida = validarNovaSenha(atual, nova, confirmacao);
  if (invalida) return { ok: false, error: invalida };

  const db = getDb();
  if (!db) return { ok: false, error: "Banco de dados indisponível." };

  try {
    const erro = await db.transaction(async (tx) => {
      let hashAtual: string | null = null;
      let colaboradorVinculado: string | null = null;

      if (alvo.tipo === "admin") {
        const [linha] = await tx
          .select({ senhaHash: usuariosAdmin.senhaHash, colaboradorId: usuariosAdmin.colaboradorId })
          .from(usuariosAdmin)
          .where(eq(usuariosAdmin.id, alvo.id))
          .limit(1);
        hashAtual = linha?.senhaHash ?? null;
        colaboradorVinculado = linha?.colaboradorId ?? null;
      } else {
        const [linha] = await tx
          .select({ senhaHash: colaboradores.senhaHash })
          .from(colaboradores)
          .where(eq(colaboradores.id, alvo.id))
          .limit(1);
        hashAtual = linha?.senhaHash ?? null;
      }

      if (!hashAtual || !(await bcrypt.compare(atual, hashAtual))) {
        registrarFalhaLogin("alterarMinhaSenha", alvo.id);
        return "A senha atual não confere.";
      }

      const novoHash = await bcrypt.hash(nova, 12);
      if (alvo.tipo === "admin") {
        await tx
          .update(usuariosAdmin)
          .set({ senhaHash: novoHash, atualizadoEm: new Date().toISOString() })
          .where(eq(usuariosAdmin.id, alvo.id));
        // Administrador promovido a partir de um colaborador tem a mesma
        // senha nos dois registros: mantém os dois iguais.
        if (colaboradorVinculado) {
          await tx
            .update(colaboradores)
            .set({ senhaHash: novoHash })
            .where(eq(colaboradores.id, colaboradorVinculado));
        }
      } else {
        await tx
          .update(colaboradores)
          .set({ senhaHash: novoHash })
          .where(eq(colaboradores.id, alvo.id));
      }
      return null;
    });

    if (erro) return { ok: false, error: erro };
  } catch (error) {
    return { ok: false, error: mensagemErroBanco("alterarMinhaSenha", error) };
  }

  limparFalhasLogin("alterarMinhaSenha", alvo.id);
  return { ok: true };
}

export async function salvarMinhaFoto(formData: FormData): Promise<ResultadoConta> {
  const alvo = await alvoDaSessao();
  if (!alvo) return { ok: false, error: ERRO_SESSAO };
  const limite = await checarRateLimit("salvarMinhaFoto");
  if (!limite.permitido) return { ok: false, error: ERRO_LIMITE };

  const resultado = await trocarFoto(alvo, formData.get("foto"));
  if (resultado.ok) revalidatePath("/conta");
  return resultado;
}

export async function removerMinhaFoto(): Promise<ResultadoConta> {
  const alvo = await alvoDaSessao();
  if (!alvo) return { ok: false, error: ERRO_SESSAO };
  const resultado = await removerFoto(alvo);
  if (resultado.ok) revalidatePath("/conta");
  return resultado;
}
