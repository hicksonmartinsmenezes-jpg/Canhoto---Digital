import { describe, expect, it } from "vitest";
import {
  conteudoDeFotoValido,
  validarNovaSenha,
  validarNovoPin,
} from "./conta-validacao";

describe("troca de senha", () => {
  it("exige senha atual, tamanho mínimo, confirmação e senha diferente", () => {
    expect(validarNovaSenha("", "abcdef", "abcdef")).toMatch(/senha atual/);
    expect(validarNovaSenha("antiga1", "abc", "abc")).toMatch(/pelo menos 6/);
    expect(validarNovaSenha("antiga1", "abcdef", "abcdeg")).toMatch(/confirmação/);
    expect(validarNovaSenha("abcdef", "abcdef", "abcdef")).toMatch(/diferente/);
    expect(validarNovaSenha("a".repeat(2), "a".repeat(80), "a".repeat(80))).toMatch(/longa/);
    expect(validarNovaSenha("antiga1", "novaSenha", "novaSenha")).toBeNull();
  });
});

describe("troca de PIN", () => {
  it("aceita só 4 dígitos, sem repetição e diferente do atual", () => {
    expect(validarNovoPin("12a4", "5821", "5821")).toMatch(/atual/);
    expect(validarNovoPin("1234", "58", "58")).toMatch(/4 dígitos/);
    expect(validarNovoPin("1234", "1111", "1111")).toMatch(/repita/);
    expect(validarNovoPin("1234", "5821", "5822")).toMatch(/confirmação/);
    expect(validarNovoPin("1234", "1234", "1234")).toMatch(/diferente/);
    expect(validarNovoPin("1234", "5821", "5821")).toBeNull();
  });
});

describe("foto de perfil", () => {
  it("confere a assinatura do arquivo contra o tipo declarado", () => {
    const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0]);
    expect(conteudoDeFotoValido(jpeg, "image/jpeg")).toBe(true);
    expect(conteudoDeFotoValido(jpeg, "image/png")).toBe(false);
    expect(conteudoDeFotoValido(new Uint8Array([0x3c, 0x73, 0x76, 0x67]), "image/jpeg")).toBe(false);
    expect(conteudoDeFotoValido(jpeg, "image/svg+xml")).toBe(false);
  });
});
