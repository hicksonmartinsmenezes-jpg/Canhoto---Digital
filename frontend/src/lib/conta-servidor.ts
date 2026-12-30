import "server-only";

import { randomUUID } from "node:crypto";
import { mkdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { eq } from "drizzle-orm";
import {
  diretorioRaizUploads,
  resolverArquivoComprovante,
} from "@/lib/comprovantes-storage";
import {
  conteudoDeFotoValido,
  MIME_FOTO_PERFIL,
  TAMANHO_MAX_FOTO_PERFIL,
} from "@/lib/conta-validacao";
import { getDb } from "@/lib/db";
import { colaboradores, motoboys, usuariosAdmin } from "@/lib/db/schema";

// Quem está trocando a própria foto/senha. O id sempre vem da sessão, nunca
// do formulário.
export type AlvoConta =
  | { tipo: "admin"; id: string }
  | { tipo: "colaborador"; id: string }
  | { tipo: "motoboy"; id: string };

export interface ResultadoConta {
  ok: boolean;
  error?: string;
}

const PASTA_FOTOS = "perfis";

function tabelaDoAlvo(alvo: AlvoConta) {
  if (alvo.tipo === "admin") return { t: usuariosAdmin, id: usuariosAdmin.id, foto: usuariosAdmin.fotoPerfil };
  if (alvo.tipo === "colaborador") return { t: colaboradores, id: colaboradores.id, foto: colaboradores.fotoPerfil };
  return { t: motoboys, id: motoboys.id, foto: motoboys.fotoPerfil };
}

async function lerFotoRelativa(alvo: AlvoConta): Promise<string | null> {
  const db = getDb();
  if (!db) return null;
  const { t, id, foto } = tabelaDoAlvo(alvo);
  const [linha] = await db.select({ foto }).from(t).where(eq(id, alvo.id)).limit(1);
  return linha?.foto ?? null;
}

async function gravarFotoRelativa(alvo: AlvoConta, relativo: string | null) {
  const db = getDb();
  if (!db) throw new Error("sem banco");
  if (alvo.tipo === "admin") {
    await db.update(usuariosAdmin).set({ fotoPerfil: relativo }).where(eq(usuariosAdmin.id, alvo.id));
  } else if (alvo.tipo === "colaborador") {
    await db.update(colaboradores).set({ fotoPerfil: relativo }).where(eq(colaboradores.id, alvo.id));
  } else {
    await db.update(motoboys).set({ fotoPerfil: relativo }).where(eq(motoboys.id, alvo.id));
  }
}

async function apagarArquivoSilencioso(relativo: string | null) {
  if (!relativo || !relativo.startsWith(`${PASTA_FOTOS}/`)) return;
  const resolvido = resolverArquivoComprovante(relativo);
  if (!resolvido) return;
  await rm(resolvido.caminho, { force: true }).catch(() => undefined);
}

// Valida, grava o arquivo novo, atualiza o banco e só então apaga o antigo.
export async function trocarFoto(
  alvo: AlvoConta,
  entrada: FormDataEntryValue | null
): Promise<ResultadoConta> {
  if (!(entrada instanceof File) || entrada.size === 0) {
    return { ok: false, error: "Escolha uma foto." };
  }
  const extensao = Object.hasOwn(MIME_FOTO_PERFIL, entrada.type)
    ? MIME_FOTO_PERFIL[entrada.type]
    : null;
  if (!extensao) return { ok: false, error: "Use uma foto JPG, PNG ou WebP." };
  if (entrada.size > TAMANHO_MAX_FOTO_PERFIL) {
    return { ok: false, error: "A foto é grande demais (máximo 2 MB)." };
  }

  const bytes = new Uint8Array(await entrada.arrayBuffer());
  if (!conteudoDeFotoValido(bytes, entrada.type)) {
    return { ok: false, error: "Esse arquivo não parece uma foto válida." };
  }

  const anterior = await lerFotoRelativa(alvo);
  const nome = `${alvo.tipo}-${alvo.id}-${randomUUID()}.${extensao}`;
  const relativo = path.posix.join(PASTA_FOTOS, nome);
  const pasta = path.resolve(diretorioRaizUploads(), PASTA_FOTOS);

  try {
    await mkdir(pasta, { recursive: true });
    await writeFile(path.join(pasta, nome), bytes);
    await gravarFotoRelativa(alvo, relativo);
  } catch {
    await apagarArquivoSilencioso(relativo);
    return { ok: false, error: "Não foi possível salvar a foto. Tente de novo." };
  }

  await apagarArquivoSilencioso(anterior);
  return { ok: true };
}

export async function removerFoto(alvo: AlvoConta): Promise<ResultadoConta> {
  const anterior = await lerFotoRelativa(alvo);
  try {
    await gravarFotoRelativa(alvo, null);
  } catch {
    return { ok: false, error: "Não foi possível remover a foto." };
  }
  await apagarArquivoSilencioso(anterior);
  return { ok: true };
}

// Resposta HTTP da foto do próprio usuário (sem cache compartilhado).
export async function respostaDaFoto(alvo: AlvoConta): Promise<Response> {
  const relativo = await lerFotoRelativa(alvo);
  const resolvido = relativo ? resolverArquivoComprovante(relativo) : null;
  if (!relativo || !relativo.startsWith(`${PASTA_FOTOS}/`) || !resolvido) {
    return new Response(null, { status: 404, headers: { "Cache-Control": "no-store" } });
  }
  try {
    const { readFile } = await import("node:fs/promises");
    const conteudo = await readFile(resolvido.caminho);
    return new Response(new Uint8Array(conteudo), {
      headers: {
        "Content-Type": resolvido.mime,
        "Cache-Control": "private, no-cache",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return new Response(null, { status: 404, headers: { "Cache-Control": "no-store" } });
  }
}
