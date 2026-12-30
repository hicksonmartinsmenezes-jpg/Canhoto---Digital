import bcrypt from "bcryptjs";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/operador-auth", () => ({ obterOperadorAutenticado: vi.fn() }));
vi.mock("@/lib/db", () => ({ getDb: vi.fn() }));
vi.mock("@/lib/db/errors", () => ({ mensagemErroBanco: vi.fn(() => "Erro de banco.") }));
vi.mock("@/lib/conta-servidor", () => ({ trocarFoto: vi.fn(), removerFoto: vi.fn() }));
vi.mock("@/lib/rate-limit", () => ({
  checarRateLimit: vi.fn(),
  contaBloqueadaPorFalhas: vi.fn(),
  registrarFalhaLogin: vi.fn(),
  limparFalhasLogin: vi.fn(),
}));

import { getDb } from "@/lib/db";
import { trocarFoto } from "@/lib/conta-servidor";
import { obterOperadorAutenticado } from "@/lib/operador-auth";
import { checarRateLimit, contaBloqueadaPorFalhas } from "@/lib/rate-limit";
import { alterarMinhaSenha, salvarMinhaFoto } from "./actions";

const HASH_ATUAL = bcrypt.hashSync("senhaAntiga1", 4);

function configurarDb(linha: { senhaHash: string | null; colaboradorId?: string | null }) {
  const updateSet = vi.fn();
  const updateQuery = { set: updateSet, where: vi.fn().mockResolvedValue(undefined) };
  updateSet.mockReturnValue(updateQuery);
  const tx = {
    select: vi.fn(() => {
      const c = { from: () => c, where: () => c, limit: async () => [linha] };
      return c;
    }),
    update: vi.fn(() => updateQuery),
  };
  const db = { transaction: async (cb: (t: typeof tx) => Promise<unknown>) => cb(tx) };
  vi.mocked(getDb).mockReturnValue(db as unknown as NonNullable<ReturnType<typeof getDb>>);
  return { tx, updateSet };
}

describe("minha conta: trocar a própria senha", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(checarRateLimit).mockResolvedValue({ permitido: true, restante: 5 });
    vi.mocked(contaBloqueadaPorFalhas).mockReturnValue(false);
    vi.mocked(obterOperadorAutenticado).mockResolvedValue({
      tipo: "gestor_setor",
      colaboradorId: "colab-1",
      setorId: "setor-1",
    });
  });

  it("sem sessão não faz nada", async () => {
    vi.mocked(obterOperadorAutenticado).mockResolvedValue(null);
    const { tx } = configurarDb({ senhaHash: HASH_ATUAL });

    const r = await alterarMinhaSenha("senhaAntiga1", "novaSenha9", "novaSenha9");

    expect(r.ok).toBe(false);
    expect(tx.update).not.toHaveBeenCalled();
  });

  it("recusa quando a senha atual está errada", async () => {
    const { tx } = configurarDb({ senhaHash: HASH_ATUAL });

    expect(await alterarMinhaSenha("errada123", "novaSenha9", "novaSenha9")).toEqual({
      ok: false,
      error: "A senha atual não confere.",
    });
    expect(tx.update).not.toHaveBeenCalled();
  });

  it("valida a nova senha antes de consultar o banco", async () => {
    const { tx } = configurarDb({ senhaHash: HASH_ATUAL });

    expect((await alterarMinhaSenha("senhaAntiga1", "123", "123")).ok).toBe(false);
    expect((await alterarMinhaSenha("senhaAntiga1", "novaSenha9", "outraCoisa")).ok).toBe(false);
    expect(tx.select).not.toHaveBeenCalled();
  });

  it("bloqueia depois de muitas tentativas erradas", async () => {
    vi.mocked(contaBloqueadaPorFalhas).mockReturnValue(true);
    const { tx } = configurarDb({ senhaHash: HASH_ATUAL });

    const r = await alterarMinhaSenha("senhaAntiga1", "novaSenha9", "novaSenha9");

    expect(r.ok).toBe(false);
    expect(tx.select).not.toHaveBeenCalled();
  });

  it("supervisor troca a senha gravando só um bcrypt novo", async () => {
    const { updateSet } = configurarDb({ senhaHash: HASH_ATUAL });

    const r = await alterarMinhaSenha("senhaAntiga1", "novaSenha9", "novaSenha9");

    expect(r).toEqual({ ok: true });
    const gravado = updateSet.mock.calls[0]?.[0] as { senhaHash: string };
    expect(gravado.senhaHash).toMatch(/^\$2[aby]\$/);
    expect(bcrypt.compareSync("novaSenha9", gravado.senhaHash)).toBe(true);
  });

  it("administrador vinculado a colaborador mantém as duas senhas iguais", async () => {
    vi.mocked(obterOperadorAutenticado).mockResolvedValue({
      tipo: "admin",
      usuarioAdminId: "adm-1",
      colaboradorId: "colab-9",
      setorId: null,
    });
    const { updateSet } = configurarDb({ senhaHash: HASH_ATUAL, colaboradorId: "colab-9" });

    const r = await alterarMinhaSenha("senhaAntiga1", "novaSenha9", "novaSenha9");

    expect(r).toEqual({ ok: true });
    expect(updateSet).toHaveBeenCalledTimes(2);
  });

  it("a foto é sempre da pessoa da sessão", async () => {
    vi.mocked(trocarFoto).mockResolvedValue({ ok: true });
    const formData = new FormData();

    await salvarMinhaFoto(formData);

    expect(trocarFoto).toHaveBeenCalledWith({ tipo: "colaborador", id: "colab-1" }, null);
  });
});
