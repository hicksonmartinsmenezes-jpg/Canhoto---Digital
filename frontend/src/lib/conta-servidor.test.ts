import { existsSync, mkdtempSync, mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/db", () => ({ getDb: vi.fn() }));

import { getDb } from "@/lib/db";
import { removerFoto, trocarFoto } from "./conta-servidor";

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4]);
let pasta: string;
let fotoNoBanco: string | null;
const updateSet = vi.fn();

function arquivo(bytes: Uint8Array, tipo: string, tamanho?: number) {
  const conteudo = tamanho ? new Uint8Array(tamanho).fill(0xff) : bytes;
  return new File([conteudo as BlobPart], "foto", { type: tipo });
}

beforeEach(() => {
  pasta = mkdtempSync(path.join(tmpdir(), "canhoto-fotos-"));
  process.env.CANHOTO_UPLOAD_DIR = pasta;
  fotoNoBanco = null;
  updateSet.mockReset();
  const updateQuery = {
    set: (valores: { fotoPerfil: string | null }) => {
      updateSet(valores);
      fotoNoBanco = valores.fotoPerfil;
      return updateQuery;
    },
    where: async () => undefined,
  };
  const db = {
    select: () => {
      const c = { from: () => c, where: () => c, limit: async () => [{ foto: fotoNoBanco }] };
      return c;
    },
    update: () => updateQuery,
  };
  vi.mocked(getDb).mockReturnValue(db as unknown as NonNullable<ReturnType<typeof getDb>>);
});

afterEach(() => {
  rmSync(pasta, { recursive: true, force: true });
  delete process.env.CANHOTO_UPLOAD_DIR;
});

const alvo = { tipo: "motoboy" as const, id: "11111111-1111-1111-1111-111111111111" };

describe("foto de perfil: armazenamento", () => {
  it("grava a foto em perfis/ e guarda o caminho no banco", async () => {
    expect(await trocarFoto(alvo, arquivo(JPEG, "image/jpeg"))).toEqual({ ok: true });

    expect(fotoNoBanco).toMatch(/^perfis\/motoboy-.*\.jpg$/);
    expect(existsSync(path.join(pasta, fotoNoBanco as string))).toBe(true);
  });

  it("ao trocar, apaga a foto antiga", async () => {
    await trocarFoto(alvo, arquivo(JPEG, "image/jpeg"));
    const primeira = fotoNoBanco as string;

    await trocarFoto(alvo, arquivo(JPEG, "image/jpeg"));

    expect(existsSync(path.join(pasta, primeira))).toBe(false);
    expect(readdirSync(path.join(pasta, "perfis"))).toHaveLength(1);
  });

  it("recusa tipo errado, conteúdo falso e arquivo grande, sem gravar nada", async () => {
    expect((await trocarFoto(alvo, arquivo(JPEG, "image/svg+xml"))).ok).toBe(false);
    expect((await trocarFoto(alvo, arquivo(new Uint8Array([60, 115, 118, 103]), "image/jpeg"))).ok).toBe(false);
    expect((await trocarFoto(alvo, arquivo(JPEG, "image/jpeg", 3 * 1024 * 1024))).ok).toBe(false);
    expect((await trocarFoto(alvo, null)).ok).toBe(false);
    expect(updateSet).not.toHaveBeenCalled();
    expect(existsSync(path.join(pasta, "perfis"))).toBe(false);
  });

  it("remover limpa o banco e apaga o arquivo; não apaga fora de perfis/", async () => {
    await trocarFoto(alvo, arquivo(JPEG, "image/jpeg"));
    const caminho = path.join(pasta, fotoNoBanco as string);

    expect(await removerFoto(alvo)).toEqual({ ok: true });
    expect(fotoNoBanco).toBeNull();
    expect(existsSync(caminho)).toBe(false);

    // Valor estranho no banco (fora de perfis/) nunca é apagado.
    mkdirSync(path.join(pasta, "entregas"), { recursive: true });
    const intocavel = path.join(pasta, "entregas", "comprovante.jpg");
    writeFileSync(intocavel, "x");
    fotoNoBanco = "entregas/comprovante.jpg";
    await removerFoto(alvo);
    expect(existsSync(intocavel)).toBe(true);
  });
});
