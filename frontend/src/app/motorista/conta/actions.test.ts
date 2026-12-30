import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/motorista-authorization", () => ({ obterMotoristaAutorizado: vi.fn() }));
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
import { hashPin, verificarPin } from "@/lib/motorista-auth";
import { obterMotoristaAutorizado } from "@/lib/motorista-authorization";
import { checarRateLimit, contaBloqueadaPorFalhas } from "@/lib/rate-limit";
import { alterarMeuPin } from "./actions";

function configurarDb(linha: { pinHash: string | null; ativo: boolean } | null) {
  const updateSet = vi.fn();
  const updateQuery = { set: updateSet, where: vi.fn().mockResolvedValue(undefined) };
  updateSet.mockReturnValue(updateQuery);
  const db = {
    select: vi.fn(() => {
      const c = { from: () => c, where: () => c, limit: async () => (linha ? [linha] : []) };
      return c;
    }),
    update: vi.fn(() => updateQuery),
  };
  vi.mocked(getDb).mockReturnValue(db as unknown as NonNullable<ReturnType<typeof getDb>>);
  return { db, updateSet };
}

describe("minha conta do motorista: trocar o PIN", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(checarRateLimit).mockResolvedValue({ permitido: true, restante: 5 });
    vi.mocked(contaBloqueadaPorFalhas).mockReturnValue(false);
    vi.mocked(obterMotoristaAutorizado).mockResolvedValue("moto-1");
  });

  it("sem sessão de motorista não faz nada", async () => {
    vi.mocked(obterMotoristaAutorizado).mockResolvedValue(null);
    const { db } = configurarDb({ pinHash: hashPin("1234"), ativo: true });

    expect((await alterarMeuPin("1234", "5821", "5821")).ok).toBe(false);
    expect(db.update).not.toHaveBeenCalled();
  });

  it("recusa PIN atual errado", async () => {
    const { db } = configurarDb({ pinHash: hashPin("1234"), ativo: true });

    expect(await alterarMeuPin("9999", "5821", "5821")).toEqual({
      ok: false,
      error: "O PIN atual não confere.",
    });
    expect(db.update).not.toHaveBeenCalled();
  });

  it("recusa PIN novo inválido (3 dígitos, repetido, confirmação diferente)", async () => {
    const { db } = configurarDb({ pinHash: hashPin("1234"), ativo: true });

    expect((await alterarMeuPin("1234", "582", "582")).ok).toBe(false);
    expect((await alterarMeuPin("1234", "7777", "7777")).ok).toBe(false);
    expect((await alterarMeuPin("1234", "5821", "5822")).ok).toBe(false);
    expect(db.select).not.toHaveBeenCalled();
  });

  it("motorista inativo não troca o PIN", async () => {
    const { db } = configurarDb({ pinHash: hashPin("1234"), ativo: false });

    expect((await alterarMeuPin("1234", "5821", "5821")).ok).toBe(false);
    expect(db.update).not.toHaveBeenCalled();
  });

  it("grava o novo PIN só como hash", async () => {
    const { updateSet } = configurarDb({ pinHash: hashPin("1234"), ativo: true });

    expect(await alterarMeuPin("1234", "5821", "5821")).toEqual({ ok: true });
    const gravado = updateSet.mock.calls[0]?.[0] as { pinHash: string };
    expect(gravado.pinHash).not.toContain("5821");
    expect(verificarPin("5821", gravado.pinHash)).toBe(true);
  });
});
