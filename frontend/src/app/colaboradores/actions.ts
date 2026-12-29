"use server";

import bcrypt from "bcryptjs";
import { and, eq, ne } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { exigirAdminAutenticado, obterAdminAutenticado } from "@/lib/admin-auth";
import { getDb } from "@/lib/db";
import { codigoErroPostgres, mensagemErroBanco } from "@/lib/db/errors";
import { colaboradores, usuariosAdmin } from "@/lib/db/schema";
import { obterUnidadeValidaId } from "@/lib/data/setores";
import { checarRateLimit, RATE_LIMIT_ESTRITO } from "@/lib/rate-limit";
import type { PapelColaborador } from "@/types/database";

export interface ColaboradorActionResult {
  ok: boolean;
  error?: string;
}

export interface ColaboradorDados {
  // Nome de usuário do login (o mesmo campo "Usuário" da tela de entrada).
  usuario: string;
  // Unidade de origem das entregas que o colaborador cadastra (Matriz ou
  // Distribuidora) — id do setor.
  unidadeId: string;
  // Perfil do acesso: "gestor_setor" = Supervisor, "admin" = Administrador.
  papel: PapelColaborador;
  ativo: boolean;
  // Vazio/undefined ao editar = não mexe na senha já salva. Ao criar, é
  // obrigatória.
  senha?: string;
}

const REGEX_USUARIO = /^[a-z0-9._-]{3,30}$/;
const ERRO_BANCO =
  "Banco de dados indisponível neste ambiente — confirme a DATABASE_URL.";
const ERRO_USUARIO_DUPLICADO = "Esse usuário já está em uso.";
const ERRO_PERFIL_INVALIDO = "Escolha o perfil: Supervisor ou Administrador.";
const ERRO_SEM_SENHA_ADMIN = "Defina uma senha para o administrador.";
const ERRO_REBAIXAR_SI_MESMO =
  "Você não pode tirar o próprio acesso de administrador.";
const ERRO_ULTIMO_ADMIN =
  "Esse é o último administrador ativo. Deixe outro administrador ativo antes.";

const PAPEIS_COM_LOGIN: readonly PapelColaborador[] = ["gestor_setor", "admin"];

// O usuário é sempre guardado em minúsculas e sem espaços nas pontas: o login
// compara sem diferenciar maiúsculas de minúsculas.
function validarUsuario(
  bruto: string
): { ok: true; usuario: string } | { ok: false; error: string } {
  const usuario = bruto.trim().toLowerCase();
  if (!usuario) {
    return { ok: false, error: "Informe o usuário." };
  }
  if (!REGEX_USUARIO.test(usuario)) {
    return {
      ok: false,
      error:
        "Use de 3 a 30 caracteres: letras sem acento, números, ponto, hífen ou _.",
    };
  }
  return { ok: true, usuario };
}

// Retorna o hash pronto pra gravar, ou null se não deve mexer na senha
// atual (edição sem novo valor digitado). "error" só quando o valor
// informado é inválido/insuficiente.
async function resolverSenhaHash(
  papel: PapelColaborador,
  senha: string | undefined,
  { obrigatoria }: { obrigatoria: boolean }
): Promise<{ ok: true; hash: string | null } | { ok: false; error: string }> {
  const senhaLimpa = (senha ?? "").trim();

  if (!PAPEIS_COM_LOGIN.includes(papel)) {
    return { ok: true, hash: null };
  }

  if (!senhaLimpa) {
    if (obrigatoria) {
      return { ok: false, error: "Defina uma senha." };
    }
    return { ok: true, hash: null };
  }

  if (senhaLimpa.length < 4) {
    return { ok: false, error: "A senha deve ter pelo menos 4 caracteres." };
  }
  if (Buffer.byteLength(senhaLimpa, "utf8") > 72) {
    return { ok: false, error: "Senha muito longa." };
  }

  return { ok: true, hash: await bcrypt.hash(senhaLimpa, 12) };
}

async function validarUnidade(
  unidadeId: string
): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  const id = await obterUnidadeValidaId(unidadeId);
  return id ? { ok: true, id } : { ok: false, error: "Escolha a unidade." };
}

export async function criarColaborador(
  dados: ColaboradorDados
): Promise<ColaboradorActionResult> {
  if (!(await exigirAdminAutenticado())) {
    return { ok: false, error: "Sessão administrativa inválida ou expirada." };
  }

  const limite = await checarRateLimit("criarColaborador");
  if (!limite.permitido) {
    return {
      ok: false,
      error:
        "Muitas tentativas em pouco tempo — aguarde um minuto e tente de novo.",
    };
  }

  const db = getDb();
  if (!db) return { ok: false, error: ERRO_BANCO };

  if (!PAPEIS_COM_LOGIN.includes(dados.papel)) {
    return { ok: false, error: ERRO_PERFIL_INVALIDO };
  }

  const validado = validarUsuario(dados.usuario);
  if (!validado.ok) return { ok: false, error: validado.error };

  const senhaResolvida = await resolverSenhaHash(dados.papel, dados.senha, {
    obrigatoria: true,
  });
  if (!senhaResolvida.ok) {
    return { ok: false, error: senhaResolvida.error };
  }

  const unidade = await validarUnidade(dados.unidadeId);
  if (!unidade.ok) return { ok: false, error: unidade.error };

  try {
    // "nome" é obrigatório no banco e aparece no histórico das entregas:
    // enquanto o formulário só pede o usuário, ele serve de nome também.
    await db.transaction(async (tx) => {
      const [criado] = await tx
        .insert(colaboradores)
        .values({
          nome: validado.usuario,
          usuario: validado.usuario,
          setorId: unidade.id,
          papel: dados.papel,
          senhaHash: senhaResolvida.hash,
        })
        .returning({ id: colaboradores.id });

      // Administrador entra pelo mesmo campo "Usuário" da tela de login: o
      // login procura primeiro em usuarios_admin, com o usuário no lugar do
      // e-mail.
      if (dados.papel === "admin" && criado && senhaResolvida.hash) {
        await tx.insert(usuariosAdmin).values({
          colaboradorId: criado.id,
          email: validado.usuario,
          senhaHash: senhaResolvida.hash,
        });
      }
    });
  } catch (error) {
    if (codigoErroPostgres(error) === "23505") {
      return { ok: false, error: ERRO_USUARIO_DUPLICADO };
    }
    return {
      ok: false,
      error: mensagemErroBanco("criarColaborador", error),
    };
  }

  revalidatePath("/colaboradores");
  return { ok: true };
}

export async function atualizarColaborador(
  id: string,
  dados: ColaboradorDados
): Promise<ColaboradorActionResult> {
  if (!(await exigirAdminAutenticado())) {
    return { ok: false, error: "Sessão administrativa inválida ou expirada." };
  }

  const limite = await checarRateLimit("atualizarColaborador");
  if (!limite.permitido) {
    return {
      ok: false,
      error:
        "Muitas tentativas em pouco tempo — aguarde um minuto e tente de novo.",
    };
  }

  const db = getDb();
  if (!db) return { ok: false, error: ERRO_BANCO };

  if (!PAPEIS_COM_LOGIN.includes(dados.papel)) {
    return { ok: false, error: ERRO_PERFIL_INVALIDO };
  }

  const validado = validarUsuario(dados.usuario);
  if (!validado.ok) return { ok: false, error: validado.error };

  // Ao editar, senha não é obrigatória — campo vazio significa "manter a
  // senha atual" (mesmo que ainda não exista nenhuma, nesse caso o
  // colaborador simplesmente continua sem conseguir logar até alguém
  // definir uma).
  const senhaResolvida = await resolverSenhaHash(dados.papel, dados.senha, {
    obrigatoria: false,
  });
  if (!senhaResolvida.ok) {
    return { ok: false, error: senhaResolvida.error };
  }

  const unidade = await validarUnidade(dados.unidadeId);
  if (!unidade.ok) return { ok: false, error: unidade.error };

  const ator = await obterAdminAutenticado();

  try {
    const erro = await db.transaction(async (tx) => {
      const [atual] = await tx
        .select({
          nome: colaboradores.nome,
          usuario: colaboradores.usuario,
          senhaHash: colaboradores.senhaHash,
        })
        .from(colaboradores)
        .where(eq(colaboradores.id, id))
        .limit(1);

      if (!atual) return "Colaborador não encontrado.";

      // Hash que vale depois desta edição: o novo, se foi digitado, ou o
      // que já estava salvo.
      const senhaFinal = senhaResolvida.hash ?? atual.senhaHash ?? null;
      if (dados.papel === "admin" && !senhaFinal) return ERRO_SEM_SENHA_ADMIN;

      // Se o nome era só o próprio usuário (cadastro novo), acompanha a troca;
      // um nome de verdade (cadastro antigo) não é sobrescrito.
      const nomeAcompanhaUsuario =
        atual.usuario !== null && atual.nome === atual.usuario;

      const [atualizado] = await tx
        .update(colaboradores)
        .set({
          usuario: validado.usuario,
          ...(nomeAcompanhaUsuario ? { nome: validado.usuario } : {}),
          setorId: unidade.id,
          papel: dados.papel,
          ativo: dados.ativo,
          ...(senhaResolvida.hash !== null
            ? { senhaHash: senhaResolvida.hash }
            : {}),
        })
        .where(eq(colaboradores.id, id))
        .returning({ id: colaboradores.id });

      if (!atualizado) return "Colaborador não encontrado.";

      // Acesso de administrador: um registro em usuarios_admin ligado ao
      // colaborador. Nunca é apagado (auditoria), só ativado/desativado.
      const [admin] = await tx
        .select({ id: usuariosAdmin.id, ativo: usuariosAdmin.ativo })
        .from(usuariosAdmin)
        .where(eq(usuariosAdmin.colaboradorId, id))
        .limit(1);

      const deveSerAdminAtivo = dados.papel === "admin" && dados.ativo;

      if (deveSerAdminAtivo) {
        if (admin) {
          await tx
            .update(usuariosAdmin)
            .set({
              email: validado.usuario,
              senhaHash: senhaFinal as string,
              ativo: true,
              atualizadoEm: new Date().toISOString(),
            })
            .where(eq(usuariosAdmin.id, admin.id));
        } else {
          await tx.insert(usuariosAdmin).values({
            colaboradorId: id,
            email: validado.usuario,
            senhaHash: senhaFinal as string,
          });
        }
      } else if (admin?.ativo) {
        if (ator?.usuarioAdminId === admin.id) return ERRO_REBAIXAR_SI_MESMO;

        const [outro] = await tx
          .select({ id: usuariosAdmin.id })
          .from(usuariosAdmin)
          .where(
            and(eq(usuariosAdmin.ativo, true), ne(usuariosAdmin.id, admin.id))
          )
          .limit(1);
        if (!outro) return ERRO_ULTIMO_ADMIN;

        await tx
          .update(usuariosAdmin)
          .set({ ativo: false, atualizadoEm: new Date().toISOString() })
          .where(eq(usuariosAdmin.id, admin.id));
      }

      return null;
    });

    if (erro) return { ok: false, error: erro };
  } catch (error) {
    if (codigoErroPostgres(error) === "23505") {
      return { ok: false, error: ERRO_USUARIO_DUPLICADO };
    }
    return {
      ok: false,
      error: mensagemErroBanco("atualizarColaborador", error),
    };
  }

  revalidatePath("/colaboradores");
  return { ok: true };
}

export async function excluirColaborador(
  id: string
): Promise<ColaboradorActionResult> {
  if (!(await exigirAdminAutenticado())) {
    return { ok: false, error: "Sessão administrativa inválida ou expirada." };
  }

  const limite = await checarRateLimit(
    "excluirColaborador",
    RATE_LIMIT_ESTRITO
  );
  if (!limite.permitido) {
    return {
      ok: false,
      error:
        "Muitas tentativas em pouco tempo — aguarde um minuto e tente de novo.",
    };
  }

  const db = getDb();
  if (!db) return { ok: false, error: ERRO_BANCO };

  try {
    // O vínculo com usuarios_admin é "set null": excluir deixaria um login de
    // administrador ativo sem dono. Obriga a tirar o acesso antes.
    const [admin] = await db
      .select({ id: usuariosAdmin.id })
      .from(usuariosAdmin)
      .where(
        and(eq(usuariosAdmin.colaboradorId, id), eq(usuariosAdmin.ativo, true))
      )
      .limit(1);
    if (admin) {
      return {
        ok: false,
        error:
          "Esse colaborador tem acesso de administrador. Mude o perfil para Supervisor antes de excluir.",
      };
    }

    const [excluido] = await db
      .delete(colaboradores)
      .where(eq(colaboradores.id, id))
      .returning({ id: colaboradores.id });

    if (!excluido) {
      return { ok: false, error: "Colaborador não encontrado." };
    }
  } catch (error) {
    if (codigoErroPostgres(error) === "23503") {
      return {
        ok: false,
        error:
          "Esse colaborador já está referenciado em outros registros — desative em vez de excluir.",
      };
    }
    return {
      ok: false,
      error: mensagemErroBanco("excluirColaborador", error),
    };
  }

  revalidatePath("/colaboradores");
  return { ok: true };
}
