// Leitura das entregas para a aba Métricas. Traz só os campos usados nas
// contas — nada de nome, telefone ou endereço de cliente.

import { and, eq, gte, inArray, lte } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { entregas, motoboys, setores } from "@/lib/db/schema";
import { calcularMetricas, type Metricas } from "@/lib/metricas";
import { FORMA_PAGAMENTO_LABEL, isFormaPagamento } from "@/lib/status";

export interface MetricasFiltros {
  dataInicio: string;
  dataFim: string;
  unidadeId?: string;
  /** undefined = sem filtro (Admin); null = gestor sem setor (não vê nada). */
  setorId?: string | null;
}

export async function getMetricas(
  filtros: MetricasFiltros
): Promise<Metricas> {
  const db = getDb();
  if (!db || filtros.setorId === null) return calcularMetricas([]);

  const linhas = await db
    .select({
      status: entregas.status,
      data: entregas.data,
      horaSaida: entregas.horaSaida,
      concluidaEm: entregas.clienteAssinouEm,
      formaPagamento: entregas.formaPagamento,
      valor: entregas.valorPagamento,
      motorista: motoboys.nome,
      unidade: setores.nome,
    })
    .from(entregas)
    .leftJoin(motoboys, eq(entregas.motoboyId, motoboys.id))
    .leftJoin(setores, eq(entregas.setorId, setores.id))
    .where(
      and(
        gte(entregas.data, filtros.dataInicio),
        lte(entregas.data, filtros.dataFim),
        inArray(entregas.status, ["entregue", "cancelado"]),
        filtros.setorId ? eq(entregas.setorId, filtros.setorId) : undefined,
        filtros.unidadeId ? eq(entregas.setorId, filtros.unidadeId) : undefined
      )
    );

  return calcularMetricas(
    linhas.map((linha) => ({ ...linha, valor: Number(linha.valor) })),
    (forma) =>
      isFormaPagamento(forma) ? FORMA_PAGAMENTO_LABEL[forma] : forma
  );
}
