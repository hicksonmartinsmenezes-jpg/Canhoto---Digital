import "server-only";

import { eq } from "drizzle-orm";
import type { AlvoConta } from "@/lib/conta-servidor";
import { getDb } from "@/lib/db";
import { colaboradores, motoboys, usuariosAdmin } from "@/lib/db/schema";

export interface DadosConta {
  /** Nome mostrado na tela (usuário/e-mail de login ou nome do motorista). */
  nome: string;
  /** Caminho relativo da foto; só serve para saber se existe e invalidar cache. */
  foto: string | null;
}

export async function getDadosConta(alvo: AlvoConta): Promise<DadosConta | null> {
  const db = getDb();
  if (!db) return null;

  if (alvo.tipo === "admin") {
    const [l] = await db
      .select({ nome: usuariosAdmin.email, foto: usuariosAdmin.fotoPerfil })
      .from(usuariosAdmin)
      .where(eq(usuariosAdmin.id, alvo.id))
      .limit(1);
    return l ?? null;
  }
  if (alvo.tipo === "colaborador") {
    const [l] = await db
      .select({
        usuario: colaboradores.usuario,
        nome: colaboradores.nome,
        foto: colaboradores.fotoPerfil,
      })
      .from(colaboradores)
      .where(eq(colaboradores.id, alvo.id))
      .limit(1);
    return l ? { nome: l.usuario ?? l.nome, foto: l.foto } : null;
  }
  const [l] = await db
    .select({ nome: motoboys.nome, foto: motoboys.fotoPerfil })
    .from(motoboys)
    .where(eq(motoboys.id, alvo.id))
    .limit(1);
  return l ?? null;
}
