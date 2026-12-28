// O que o motoboy pode ver, conforme o perfil configurado em /perfis. Aplicado
// no servidor, antes de os dados irem para o celular: o que está oculto nem
// chega ao aparelho.

import type { ChavePermissao } from "@/lib/permissoes";

export interface VisaoMotoboy {
  verTelefone: boolean;
  verValor: boolean;
}

export function visaoDoMotoboy(
  permissoes: Record<ChavePermissao, boolean>
): VisaoMotoboy {
  return {
    verTelefone: permissoes.ver_telefone_cliente === true,
    verValor: permissoes.ver_valor === true,
  };
}

/** Lista e histórico: sem permissão, valor vazio e zerado. */
export function aplicarVisaoNoValor<
  T extends { valor: string; valorNumerico: number },
>(entrega: T, visao: VisaoMotoboy): T {
  return visao.verValor ? entrega : { ...entrega, valor: "", valorNumerico: 0 };
}

/** Detalhe da entrega: telefone e valor conforme a permissão. */
export function aplicarVisaoNoDetalhe<
  T extends { valor: string; clienteTelefone: string },
>(entrega: T, visao: VisaoMotoboy): T {
  return {
    ...entrega,
    clienteTelefone: visao.verTelefone ? entrega.clienteTelefone : "",
    valor: visao.verValor ? entrega.valor : "",
  };
}
