import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/admin-auth", () => ({
  exigirAdminAutenticado: vi.fn(),
  obterAdminAutenticado: vi.fn(),
}));
vi.mock("@/lib/db", () => ({ getDb: vi.fn() }));
vi.mock("@/lib/data/setores", () => ({
  obterUnidadeValidaId: vi.fn(),
}));
vi.mock("@/lib/db/errors", () => ({
  codigoErroPostgres: vi.fn((erro: { code?: string }) => erro.code),
  mensagemErroBanco: vi.fn(() => "Erro de banco."),
}));
vi.mock("@/lib/rate-limit", () => ({
  checarRateLimit: vi.fn(),
  RATE_LIMIT_ESTRITO: 5,
}));

import { exigirAdminAutenticado, obterAdminAutenticado } from "@/lib/admin-auth";
import { getDb } from "@/lib/db";
import { colaboradores } from "@/lib/db/schema";
import { obterUnidadeValidaId } from "@/lib/data/setores";
import { checarRateLimit } from "@/lib/rate-limit";
import { atualizarColaborador, criarColaborador } from "./actions";

type ColaboradorAtual = {
  nome: string;
  usuario: string | null;
  senhaHash?: string | null;
};
type AdminLigado = { id: string; ativo: boolean };

function configurarDb({
  atual = { nome: "ana", usuario: "ana", senhaHash: "hash-antigo" },
  erroInsert,
  admin = null,
  outroAdminAtivo = true,
}: {
  atual?: ColaboradorAtual;
  erroInsert?: { code: string };
  // Registro de usuarios_admin já ligado ao colaborador (se houver).
  admin?: AdminLigado | null;
  // Existe outro administrador ativo além do ligado a este colaborador?
  outroAdminAtivo?: boolean;
} = {}) {
  const insertValues = vi.fn(async (_valores?: unknown) => {
    if (erroInsert) throw erroInsert;
  });
  const insertQuery = {
    values: insertValues,
  };
  const updateSet = vi.fn();
  const updateQuery = {
    set: updateSet,
    where: vi.fn(),
    returning: vi.fn().mockResolvedValue([{ id: "colab-1" }]),
  };
  updateSet.mockReturnValue(updateQuery);
  updateQuery.where.mockReturnValue(updateQuery);

  // Ordem das consultas dentro da edição: colaborador atual, registro de
  // administrador ligado a ele e, ao rebaixar, outro administrador ativo.
  const respostas: unknown[][] = [
    [atual],
    admin ? [admin] : [],
    outroAdminAtivo ? [{ id: "outro-admin" }] : [],
  ];
  const db = {
    select: vi.fn(() => {
      const resultado = respostas.shift() ?? [];
      const consulta = {
        from: () => consulta,
        where: () => consulta,
        limit: async () => resultado,
      };
      return consulta;
    }),
    insert: vi.fn(() => {
      insertValues.mockImplementation(async (_valores?: unknown) => {
        if (erroInsert) throw erroInsert;
      });
      return {
        values: (valores: unknown) => {
          const promessa = insertValues(valores);
          promessa.catch(() => undefined);
          return Object.assign(promessa, {
            returning: async () => {
              await promessa;
              return [{ id: "colab-novo" }];
            },
          });
        },
      };
    }),
    update: vi.fn(() => updateQuery),
    transaction: async (cb: (tx: unknown) => Promise<unknown>) => cb(db),
  };
  void insertQuery;
  vi.mocked(getDb).mockReturnValue(
    db as unknown as NonNullable<ReturnType<typeof getDb>>
  );
  expect(colaboradores).toBeDefined();
  return { insertValues, updateSet };
}

const dadosBase = {
  usuario: "ana.silva",
  unidadeId: "setor-1",
  papel: "gestor_setor" as const,
  ativo: true,
  senha: "1234",
};

describe("cadastro de colaborador por usuário e senha", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(exigirAdminAutenticado).mockResolvedValue(true as never);
    vi.mocked(obterUnidadeValidaId).mockImplementation(async (id) =>
      id === "setor-1" ? "setor-1" : null
    );
    vi.mocked(checarRateLimit).mockResolvedValue({ permitido: true, restante: 9 });
    vi.mocked(obterAdminAutenticado).mockResolvedValue({
      usuarioAdminId: "admin-logado",
      colaboradorId: null,
      email: "dono",
    } as never);
  });

  it("cria o colaborador só com usuário e senha, usando o usuário como nome", async () => {
    const { insertValues } = configurarDb();

    const resultado = await criarColaborador({ ...dadosBase, usuario: "  Ana.Silva " });

    expect(resultado).toEqual({ ok: true });
    expect(insertValues).toHaveBeenCalledWith(
      expect.objectContaining({
        nome: "ana.silva",
        usuario: "ana.silva",
        papel: "gestor_setor",
        setorId: "setor-1",
        senhaHash: expect.stringMatching(/^\$2[aby]\$/),
      })
    );
  });

  it("exige usuário, formato válido e senha", async () => {
    const { insertValues } = configurarDb();

    expect(await criarColaborador({ ...dadosBase, usuario: " " })).toEqual({
      ok: false,
      error: "Informe o usuário.",
    });
    expect((await criarColaborador({ ...dadosBase, usuario: "ana silva" })).ok).toBe(false);
    expect((await criarColaborador({ ...dadosBase, usuario: "ab" })).ok).toBe(false);
    expect((await criarColaborador({ ...dadosBase, usuario: "ana@rildon.com" })).ok).toBe(false);
    expect(await criarColaborador({ ...dadosBase, senha: "" })).toEqual({
      ok: false,
      error: "Defina uma senha.",
    });
    expect(await criarColaborador({ ...dadosBase, senha: "123" })).toEqual({
      ok: false,
      error: "A senha deve ter pelo menos 4 caracteres.",
    });
    expect(insertValues).not.toHaveBeenCalled();
  });

  it("avisa quando o usuário já está em uso", async () => {
    configurarDb({ erroInsert: { code: "23505" } });

    expect(await criarColaborador(dadosBase)).toEqual({
      ok: false,
      error: "Esse usuário já está em uso.",
    });
  });

  it("exige escolher uma unidade válida (Matriz ou Distribuidora)", async () => {
    const { insertValues } = configurarDb();

    expect(await criarColaborador({ ...dadosBase, unidadeId: "" })).toEqual({
      ok: false,
      error: "Escolha a unidade.",
    });
    expect(
      await criarColaborador({ ...dadosBase, unidadeId: "setor-qualquer" })
    ).toEqual({ ok: false, error: "Escolha a unidade." });
    expect(insertValues).not.toHaveBeenCalled();
  });

  it("exige sessão de administrador", async () => {
    configurarDb();
    vi.mocked(exigirAdminAutenticado).mockResolvedValue(false as never);

    expect((await criarColaborador(dadosBase)).ok).toBe(false);
  });

  it("ao editar, a troca de usuário leva o nome junto quando eram iguais", async () => {
    const { updateSet } = configurarDb({ atual: { nome: "ana", usuario: "ana" } });

    const resultado = await atualizarColaborador("colab-1", {
      ...dadosBase,
      usuario: "ana.nova",
      senha: "",
    });

    expect(resultado).toEqual({ ok: true });
    const gravado = updateSet.mock.calls[0]?.[0] as Record<string, unknown>;
    expect(gravado).toMatchObject({ usuario: "ana.nova", nome: "ana.nova" });
    expect(gravado).not.toHaveProperty("senhaHash");
  });

  it("ao editar um cadastro antigo, mantém o nome real e só define o usuário", async () => {
    const { updateSet } = configurarDb({
      atual: { nome: "Ana da Silva", usuario: null },
    });

    await atualizarColaborador("colab-1", { ...dadosBase, senha: "" });

    const gravado = updateSet.mock.calls[0]?.[0] as Record<string, unknown>;
    expect(gravado).toMatchObject({ usuario: "ana.silva" });
    expect(gravado).not.toHaveProperty("nome");
  });

  it("promove a Administrador criando o login em usuarios_admin com o mesmo usuário e senha", async () => {
    const { updateSet } = configurarDb();
    const db = vi.mocked(getDb)()!;

    const resultado = await atualizarColaborador("colab-1", {
      ...dadosBase,
      papel: "admin",
      senha: "",
    });

    expect(resultado).toEqual({ ok: true });
    expect(updateSet.mock.calls[0]?.[0]).toMatchObject({ papel: "admin" });
    expect(db.insert).toHaveBeenCalled();
  });

  it("Administrador exige senha quando o colaborador ainda não tem uma", async () => {
    configurarDb({ atual: { nome: "ana", usuario: "ana", senhaHash: null } });

    expect(
      await atualizarColaborador("colab-1", { ...dadosBase, papel: "admin", senha: "" })
    ).toEqual({ ok: false, error: "Defina uma senha para o administrador." });
  });

  it("volta para Supervisor desativando (sem apagar) o login de administrador", async () => {
    const { updateSet } = configurarDb({ admin: { id: "adm-1", ativo: true } });

    const resultado = await atualizarColaborador("colab-1", {
      ...dadosBase,
      papel: "gestor_setor",
      senha: "",
    });

    expect(resultado).toEqual({ ok: true });
    expect(updateSet).toHaveBeenCalledWith(
      expect.objectContaining({ ativo: false })
    );
  });

  it("não deixa o administrador tirar o próprio acesso", async () => {
    configurarDb({ admin: { id: "admin-logado", ativo: true } });

    expect(
      await atualizarColaborador("colab-1", { ...dadosBase, papel: "gestor_setor", senha: "" })
    ).toEqual({
      ok: false,
      error: "Você não pode tirar o próprio acesso de administrador.",
    });
  });

  it("não deixa o sistema sem nenhum administrador ativo", async () => {
    configurarDb({ admin: { id: "adm-1", ativo: true }, outroAdminAtivo: false });

    expect(
      await atualizarColaborador("colab-1", { ...dadosBase, papel: "gestor_setor", senha: "" })
    ).toEqual({
      ok: false,
      error: "Esse é o último administrador ativo. Deixe outro administrador ativo antes.",
    });
  });

  it("rejeita perfis que não têm login (ex.: colaborador)", async () => {
    configurarDb();

    expect(
      (await atualizarColaborador("colab-1", { ...dadosBase, papel: "colaborador" })).ok
    ).toBe(false);
    expect((await criarColaborador({ ...dadosBase, papel: "colaborador" })).ok).toBe(false);
  });

  it("cria um Administrador já com o login em usuarios_admin", async () => {
    const { insertValues } = configurarDb();

    const resultado = await criarColaborador({ ...dadosBase, papel: "admin" });

    expect(resultado).toEqual({ ok: true });
    expect(insertValues).toHaveBeenCalledTimes(2);
    expect(insertValues).toHaveBeenLastCalledWith(
      expect.objectContaining({ email: "ana.silva", colaboradorId: "colab-novo" })
    );
  });
});
