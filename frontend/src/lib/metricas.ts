// Cálculo das métricas da aba /metricas. Funções puras: recebem as linhas já
// lidas do banco (sem nome nem endereço de cliente) e devolvem números.

import { diaNaLoja } from "@/lib/fuso-loja";

export interface LinhaMetrica {
  status: "pendente" | "entregue" | "cancelado";
  /** Dia da entrega, "AAAA-MM-DD". */
  data: string;
  /** Hora de saída na loja, "HH:MM:SS". */
  horaSaida: string | null;
  /** Instante da conclusão (ISO). */
  concluidaEm: string | null;
  formaPagamento: string;
  valor: number;
  motorista: string | null;
  unidade: string | null;
}

interface LinhaAgrupada {
  rotulo: string;
  entregas: number;
  valor: number;
}

interface LinhaMotorista extends LinhaAgrupada {
  /** Minutos entre a saída e a conclusão; null sem nenhum registro válido. */
  tempoMedioMin: number | null;
}

export interface Metricas {
  entregues: number;
  canceladas: number;
  taxaCancelamento: number;
  valorEntregue: number;
  ticketMedio: number;
  porMotorista: LinhaMotorista[];
  /** 24 posições: entregas por hora de saída (0 a 23). */
  porHora: number[];
  /** Hora de saída com mais entregas; null sem dados. */
  horaPico: number | null;
  /** 7 posições, domingo a sábado. */
  porDiaSemana: number[];
  porUnidade: LinhaAgrupada[];
  porPagamento: LinhaAgrupada[];
  tempo: {
    mediaMin: number | null;
    medianaMin: number | null;
    /** Entregas concluídas sem tempo calculável (sem hora de saída ou fora do limite). */
    semDado: number;
  };
}

// Uma "entrega" de mais de 12 h entre a saída e a conclusão é rota esquecida
// aberta ou hora errada: não entra na média para não distorcê-la.
const LIMITE_TEMPO_MIN = 12 * 60;

// Brasília não tem horário de verão desde 2019.
const OFFSET_LOJA = "-03:00";

/** Minutos entre a saída e a conclusão, ou null quando não dá para confiar. */
export function minutosDeEntrega(
  horaSaida: string | null,
  concluidaEm: string | null
): number | null {
  if (!horaSaida || !concluidaEm) return null;
  const conclusao = new Date(concluidaEm);
  if (Number.isNaN(conclusao.getTime())) return null;

  const saida = new Date(
    `${diaNaLoja(conclusao)}T${horaSaida.slice(0, 8)}${OFFSET_LOJA}`
  );
  if (Number.isNaN(saida.getTime())) return null;

  let minutos = (conclusao.getTime() - saida.getTime()) / 60000;
  // Saiu antes da meia-noite e concluiu depois dela.
  if (minutos < 0) minutos += 24 * 60;
  return minutos <= LIMITE_TEMPO_MIN ? minutos : null;
}

function mediana(valores: number[]): number | null {
  if (valores.length === 0) return null;
  const ordenados = [...valores].sort((a, b) => a - b);
  const meio = Math.floor(ordenados.length / 2);
  return ordenados.length % 2
    ? ordenados[meio]
    : (ordenados[meio - 1] + ordenados[meio]) / 2;
}

function media(valores: number[]): number | null {
  return valores.length === 0
    ? null
    : valores.reduce((soma, v) => soma + v, 0) / valores.length;
}

function agrupar(
  linhas: LinhaMetrica[],
  chave: (linha: LinhaMetrica) => string
): LinhaAgrupada[] {
  const mapa = new Map<string, LinhaAgrupada>();
  for (const linha of linhas) {
    const rotulo = chave(linha);
    const atual = mapa.get(rotulo) ?? { rotulo, entregas: 0, valor: 0 };
    atual.entregas += 1;
    atual.valor += linha.valor;
    mapa.set(rotulo, atual);
  }
  return [...mapa.values()].sort(
    (a, b) => b.entregas - a.entregas || b.valor - a.valor
  );
}

export function calcularMetricas(
  linhas: LinhaMetrica[],
  rotuloPagamento: (forma: string) => string = (forma) => forma
): Metricas {
  const entregues = linhas.filter((l) => l.status === "entregue");
  const canceladas = linhas.filter((l) => l.status === "cancelado").length;
  const valorEntregue = entregues.reduce((soma, l) => soma + l.valor, 0);

  const porHora = Array.from({ length: 24 }, () => 0);
  const porDiaSemana = Array.from({ length: 7 }, () => 0);
  const tempos: number[] = [];
  const temposPorMotorista = new Map<string, number[]>();

  for (const linha of entregues) {
    const hora = Number(linha.horaSaida?.slice(0, 2));
    if (linha.horaSaida && hora >= 0 && hora <= 23) porHora[hora] += 1;

    const [ano, mes, dia] = linha.data.split("-").map(Number);
    porDiaSemana[new Date(Date.UTC(ano, mes - 1, dia)).getUTCDay()] += 1;

    const minutos = minutosDeEntrega(linha.horaSaida, linha.concluidaEm);
    if (minutos !== null) {
      tempos.push(minutos);
      const nome = linha.motorista ?? "Sem motorista";
      temposPorMotorista.set(nome, [
        ...(temposPorMotorista.get(nome) ?? []),
        minutos,
      ]);
    }
  }

  const maiorHora = Math.max(...porHora);

  return {
    entregues: entregues.length,
    canceladas,
    taxaCancelamento:
      entregues.length + canceladas === 0
        ? 0
        : canceladas / (entregues.length + canceladas),
    valorEntregue,
    ticketMedio: entregues.length ? valorEntregue / entregues.length : 0,
    porMotorista: agrupar(entregues, (l) => l.motorista ?? "Sem motorista").map(
      (linha) => ({
        ...linha,
        tempoMedioMin: media(temposPorMotorista.get(linha.rotulo) ?? []),
      })
    ),
    porHora,
    horaPico: maiorHora > 0 ? porHora.indexOf(maiorHora) : null,
    porDiaSemana,
    porUnidade: agrupar(entregues, (l) => l.unidade ?? "Sem unidade"),
    porPagamento: agrupar(entregues, (l) => rotuloPagamento(l.formaPagamento)),
    tempo: {
      mediaMin: media(tempos),
      medianaMin: mediana(tempos),
      semDado: entregues.length - tempos.length,
    },
  };
}

/** "1 h 05 min" ou "42 min". */
export function formatarDuracao(minutos: number | null): string {
  if (minutos === null) return "—";
  const total = Math.round(minutos);
  const horas = Math.floor(total / 60);
  const resto = total % 60;
  return horas > 0
    ? `${horas} h ${String(resto).padStart(2, "0")} min`
    : `${resto} min`;
}
