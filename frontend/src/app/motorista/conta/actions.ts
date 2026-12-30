"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { trocarFoto, removerFoto, type ResultadoConta } from "@/lib/conta-servidor";
import { validarNovoPin } from "@/lib/conta-validacao";
import { getDb } from "@/lib/db";
import { mensagemErroBanco } from "@/lib/db/errors";
import { motoboys } from "@/lib/db/schema";
import { hashPin, verificarPin } from "@/lib/motorista-auth";
import { obterMotoristaAutorizado } from "@/lib/motorista-authorization";
import {
  checarRateLimit,
  contaBloqueadaPorFalhas,
  limparFalhasLogin,
  registrarFalhaLogin,
} from "@/lib/rate-limit";

const ERRO_SESSAO = "Sessão expirada. Entre de novo.";
const ERRO_LIMITE = "Muitas tentativas em pouco tempo — aguarde um minuto e tente de novo.";

export async function alterarMeuPin(
  atual: string,
  novo: string,
  confirmacao: string
): Promise<ResultadoConta> {
  const motoboyId = await obterMotoristaAutorizado();
  if (!motoboyId) return { ok: false, error: ERRO_SESSAO };

  const limite = await checarRateLimit("alterarMeuPin");
  if (!limite.permitido) return { ok: false, error: ERRO_LIMITE };
  if (contaBloqueadaPorFalhas("alterarMeuPin", motoboyId)) {
    return { ok: false, error: "Muitas tentativas erradas. Aguarde 15 minutos." };
  }

  const invalido = validarNovoPin(atual, novo, confirmacao);
  if (invalido) return { ok: false, error: invalido };

  const db = getDb();
  if (!db) return { ok: false, error: "Banco de dados indisponível." };

  try {
    const [linha] = await db
      .select({ pinHash: motoboys.pinHash, ativo: motoboys.ativo })
      .from(motoboys)
      .where(eq(motoboys.id, motoboyId))
      .limit(1);

    if (!linha || !linha.ativo || !linha.pinHash) {
      return { ok: false, error: ERRO_SESSAO };
    }
    if (!verificarPin(atual, linha.pinHash)) {
      registrarFalhaLogin("alterarMeuPin", motoboyId);
      return { ok: false, error: "O PIN atual não confere." };
    }

    await db.update(motoboys).set({ pinHash: hashPin(novo) }).where(eq(motoboys.id, motoboyId));
  } catch (error) {
    return { ok: false, error: mensagemErroBanco("alterarMeuPin", error) };
  }

  limparFalhasLogin("alterarMeuPin", motoboyId);
  return { ok: true };
}

export async function salvarMinhaFotoMotorista(formData: FormData): Promise<ResultadoConta> {
  const motoboyId = await obterMotoristaAutorizado();
  if (!motoboyId) return { ok: false, error: ERRO_SESSAO };
  const limite = await checarRateLimit("salvarMinhaFotoMotorista");
  if (!limite.permitido) return { ok: false, error: ERRO_LIMITE };

  const resultado = await trocarFoto({ tipo: "motoboy", id: motoboyId }, formData.get("foto"));
  if (resultado.ok) revalidatePath("/motorista/conta");
  return resultado;
}

export async function removerMinhaFotoMotorista(): Promise<ResultadoConta> {
  const motoboyId = await obterMotoristaAutorizado();
  if (!motoboyId) return { ok: false, error: ERRO_SESSAO };
  const resultado = await removerFoto({ tipo: "motoboy", id: motoboyId });
  if (resultado.ok) revalidatePath("/motorista/conta");
  return resultado;
}
