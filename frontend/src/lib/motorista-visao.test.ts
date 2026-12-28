import { describe, expect, it } from "vitest";
import {
  aplicarVisaoNoDetalhe,
  aplicarVisaoNoValor,
  visaoDoMotoboy,
} from "./motorista-visao";
import { resolverPermissoes } from "./permissoes";

const liberado = visaoDoMotoboy(resolverPermissoes("motoboy", []));
const restrito = visaoDoMotoboy(
  resolverPermissoes("motoboy", [
    { permissao: "ver_telefone_cliente", permitido: false },
    { permissao: "ver_valor", permitido: false },
  ])
);

describe("visão do motoboy", () => {
  it("padrão: vê telefone e valor, como antes", () => {
    expect(liberado).toEqual({ verTelefone: true, verValor: true });
  });

  it("sem permissão, telefone e valor saem dos dados", () => {
    expect(
      aplicarVisaoNoDetalhe(
        { valor: "R$ 10,00", clienteTelefone: "79999990000", nome: "A" },
        restrito
      )
    ).toEqual({ valor: "", clienteTelefone: "", nome: "A" });

    expect(
      aplicarVisaoNoValor({ valor: "R$ 10,00", valorNumerico: 10 }, restrito)
    ).toEqual({ valor: "", valorNumerico: 0 });
  });

  it("com permissão, devolve a entrega como está", () => {
    const entrega = { valor: "R$ 10,00", valorNumerico: 10 };
    expect(aplicarVisaoNoValor(entrega, liberado)).toBe(entrega);
  });
});
