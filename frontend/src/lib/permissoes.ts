// Catálogo das permissões configuráveis por perfil. Parte pura (sem banco):
// o que existe, o padrão de cada uma e como juntar o padrão com o que o
// administrador configurou.
//
// O padrão de cada permissão é o comportamento de antes da tela de perfis,
// então nada muda até o administrador mexer. O administrador não é
// configurável: sempre tem tudo, para ninguém se trancar fora do sistema.

const PERFIS = ["motoboy", "supervisor", "administrador"] as const;
export type Perfil = (typeof PERFIS)[number];

/** Perfis que o administrador pode configurar. */
export const PERFIS_CONFIGURAVEIS = ["motoboy", "supervisor"] as const;
export type PerfilConfiguravel = (typeof PERFIS_CONFIGURAVEIS)[number];

export const ROTULO_PERFIL: Record<Perfil, string> = {
  motoboy: "Motoboy",
  supervisor: "Supervisor",
  administrador: "Administrador",
};

export interface DefinicaoPermissao {
  chave: string;
  perfil: PerfilConfiguravel;
  rotulo: string;
  descricao: string;
}

export const CATALOGO_PERMISSOES = [
  {
    chave: "relatorios",
    perfil: "supervisor",
    rotulo: "Relatórios",
    descricao: "Ver a tela de relatórios e exportar o CSV.",
  },
  {
    chave: "metricas",
    perfil: "supervisor",
    rotulo: "Métricas",
    descricao: "Ver a tela de métricas.",
  },
  {
    chave: "veiculos",
    perfil: "supervisor",
    rotulo: "Gestão de veículos",
    descricao: "Abrir a tela de veículos.",
  },
  {
    chave: "treinamentos",
    perfil: "supervisor",
    rotulo: "Treinamentos",
    descricao: "Abrir a tela de treinamentos.",
  },
  {
    chave: "entregas_criar_editar",
    perfil: "supervisor",
    rotulo: "Criar e editar entregas",
    descricao: "Cadastrar entregas novas e alterar as que ainda estão abertas.",
  },
  {
    chave: "entregas_cancelar",
    perfil: "supervisor",
    rotulo: "Cancelar entregas",
    descricao: "Cancelar uma entrega, com motivo.",
  },
  {
    chave: "nota_fiscal",
    perfil: "supervisor",
    rotulo: "Lançar NF-e depois da entrega",
    descricao: "Preencher o número da NF-e de uma entrega já concluída.",
  },
  {
    chave: "ver_telefone_cliente",
    perfil: "motoboy",
    rotulo: "Ver o telefone do cliente",
    descricao: "Mostra o telefone e o botão de ligar na entrega.",
  },
  {
    chave: "ver_valor",
    perfil: "motoboy",
    rotulo: "Ver o valor da entrega",
    descricao:
      "Mostra quanto cobrar na lista, no histórico e na entrega. A forma de pagamento continua aparecendo, porque o comprovante depende dela.",
  },
] as const satisfies readonly DefinicaoPermissao[];

export type ChavePermissao = (typeof CATALOGO_PERMISSOES)[number]["chave"];

/** Padrão de toda permissão: liberada, como era antes da tela de perfis. */
const PADRAO_LIBERADO = true;

export function permissoesDoPerfil(
  perfil: PerfilConfiguravel
): readonly DefinicaoPermissao[] {
  return CATALOGO_PERMISSOES.filter((p) => p.perfil === perfil);
}

export function chaveValidaParaPerfil(
  perfil: PerfilConfiguravel,
  chave: string
): chave is ChavePermissao {
  return permissoesDoPerfil(perfil).some((p) => p.chave === chave);
}

export function isPerfilConfiguravel(valor: unknown): valor is PerfilConfiguravel {
  return (
    typeof valor === "string" &&
    (PERFIS_CONFIGURAVEIS as readonly string[]).includes(valor)
  );
}

export interface PermissaoGravada {
  permissao: string;
  permitido: boolean;
}

/**
 * Junta o padrão com o que está gravado. Linha de permissão que não existe
 * mais no catálogo é ignorada; o que não foi configurado vale o padrão.
 */
export function resolverPermissoes(
  perfil: PerfilConfiguravel,
  gravadas: readonly PermissaoGravada[]
): Record<ChavePermissao, boolean> {
  const resultado = {} as Record<ChavePermissao, boolean>;
  for (const definicao of CATALOGO_PERMISSOES) {
    resultado[definicao.chave] = definicao.perfil === perfil && PADRAO_LIBERADO;
  }
  for (const linha of gravadas) {
    if (chaveValidaParaPerfil(perfil, linha.permissao)) {
      resultado[linha.permissao] = linha.permitido;
    }
  }
  return resultado;
}

/** Tudo liberado: o administrador não é configurável. */
export function permissoesDoAdministrador(): Record<ChavePermissao, boolean> {
  const resultado = {} as Record<ChavePermissao, boolean>;
  for (const definicao of CATALOGO_PERMISSOES) resultado[definicao.chave] = true;
  return resultado;
}

export interface MudancaPermissao {
  chave: ChavePermissao;
  de: boolean;
  para: boolean;
}

/**
 * O que muda ao salvar: só entram as permissões do perfil que vieram no
 * pedido com valor diferente do atual. Chave que não é do perfil ou valor
 * que não é verdadeiro/falso invalida o pedido inteiro (devolve null).
 */
export function calcularMudancas(
  perfil: PerfilConfiguravel,
  atuais: Record<ChavePermissao, boolean>,
  pedido: Record<string, unknown>
): MudancaPermissao[] | null {
  const mudancas: MudancaPermissao[] = [];
  for (const [chave, valor] of Object.entries(pedido)) {
    if (!chaveValidaParaPerfil(perfil, chave) || typeof valor !== "boolean") {
      return null;
    }
    if (atuais[chave] !== valor) {
      mudancas.push({ chave, de: atuais[chave], para: valor });
    }
  }
  return mudancas;
}
