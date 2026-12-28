import { describe, expect, it } from "vitest";
import {
  CATALOGO_PERMISSOES,
  calcularMudancas,
  chaveValidaParaPerfil,
  isPerfilConfiguravel,
  permissoesDoAdministrador,
  permissoesDoPerfil,
  resolverPermissoes,
} from "./permissoes";

describe("catálogo de permissões", () => {
  it("não repete chave", () => {
    const chaves = CATALOGO_PERMISSOES.map((p) => p.chave);
    expect(new Set(chaves).size).toBe(chaves.length);
  });

  it("separa as permissões por perfil", () => {
    expect(permissoesDoPerfil("supervisor").map((p) => p.chave)).toContain(
      "relatorios"
    );
    expect(permissoesDoPerfil("motoboy").map((p) => p.chave)).toEqual([
      "ver_telefone_cliente",
      "ver_valor",
    ]);
  });

  it("só aceita chave do próprio perfil", () => {
    expect(chaveValidaParaPerfil("motoboy", "ver_telefone_cliente")).toBe(true);
    expect(chaveValidaParaPerfil("motoboy", "relatorios")).toBe(false);
    expect(chaveValidaParaPerfil("supervisor", "inventada")).toBe(false);
  });

  it("administrador não é perfil configurável", () => {
    expect(isPerfilConfiguravel("supervisor")).toBe(true);
    expect(isPerfilConfiguravel("administrador")).toBe(false);
    expect(isPerfilConfiguravel(undefined)).toBe(false);
  });
});

describe("resolverPermissoes", () => {
  it("sem nada gravado, libera o que é do perfil (comportamento de antes)", () => {
    const supervisor = resolverPermissoes("supervisor", []);
    expect(supervisor.relatorios).toBe(true);
    expect(supervisor.nota_fiscal).toBe(true);
    // permissão de outro perfil não vale para este
    expect(supervisor.ver_telefone_cliente).toBe(false);
  });

  it("o que o administrador desligou fica desligado", () => {
    const supervisor = resolverPermissoes("supervisor", [
      { permissao: "relatorios", permitido: false },
    ]);
    expect(supervisor.relatorios).toBe(false);
    expect(supervisor.metricas).toBe(true);
  });

  it("ignora linha de outro perfil ou de permissão que não existe mais", () => {
    const motoboy = resolverPermissoes("motoboy", [
      { permissao: "relatorios", permitido: true },
      { permissao: "antiga", permitido: false },
    ]);
    expect(motoboy.relatorios).toBe(false);
    expect(motoboy.ver_valor).toBe(true);
  });
});

describe("administrador", () => {
  it("tem tudo liberado", () => {
    expect(Object.values(permissoesDoAdministrador()).every(Boolean)).toBe(true);
  });
});

describe("calcularMudancas", () => {
  const atuais = resolverPermissoes("supervisor", []);

  it("devolve só o que mudou", () => {
    expect(
      calcularMudancas("supervisor", atuais, { relatorios: false, metricas: true })
    ).toEqual([{ chave: "relatorios", de: true, para: false }]);
  });

  it("sem mudança, lista vazia", () => {
    expect(calcularMudancas("supervisor", atuais, { relatorios: true })).toEqual(
      []
    );
  });

  it("recusa chave de outro perfil, chave inventada e valor que não é booleano", () => {
    expect(
      calcularMudancas("supervisor", atuais, { ver_telefone_cliente: false })
    ).toBeNull();
    expect(calcularMudancas("supervisor", atuais, { inventada: true })).toBeNull();
    expect(
      calcularMudancas("supervisor", atuais, { relatorios: "false" })
    ).toBeNull();
  });
});
