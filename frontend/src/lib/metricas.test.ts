import { describe, expect, it } from "vitest";
import {
  calcularMetricas,
  formatarDuracao,
  minutosDeEntrega,
  type LinhaMetrica,
} from "./metricas";

function linha(parcial: Partial<LinhaMetrica> = {}): LinhaMetrica {
  return {
    status: "entregue",
    data: "2026-11-23", // segunda-feira
    horaSaida: "09:00:00",
    concluidaEm: "2026-11-23T13:00:00.000Z", // 10:00 em Brasília
    formaPagamento: "pix",
    valor: 100,
    motorista: "João",
    unidade: "Matriz",
    ...parcial,
  };
}

describe("minutosDeEntrega", () => {
  it("mede da saída até a conclusão no horário de Brasília", () => {
    expect(minutosDeEntrega("09:00:00", "2026-11-23T13:00:00.000Z")).toBe(60);
  });

  it("trata saída antes da meia-noite e conclusão depois", () => {
    // 23:30 de Brasília → 00:10 do dia seguinte (03:10 UTC)
    expect(minutosDeEntrega("23:30:00", "2026-11-24T03:10:00.000Z")).toBe(40);
  });

  it("descarta tempo acima de 12 h e dados ausentes", () => {
    expect(minutosDeEntrega("06:00:00", "2026-11-23T23:00:00.000Z")).toBeNull();
    expect(minutosDeEntrega(null, "2026-11-23T13:00:00.000Z")).toBeNull();
    expect(minutosDeEntrega("09:00:00", null)).toBeNull();
  });
});

describe("calcularMetricas", () => {
  it("soma entregues e separa cancelamentos", () => {
    const m = calcularMetricas([
      linha(),
      linha({ valor: 300 }),
      linha({ status: "cancelado" }),
      linha({ status: "pendente" }),
    ]);

    expect(m.entregues).toBe(2);
    expect(m.canceladas).toBe(1);
    expect(m.valorEntregue).toBe(400);
    expect(m.ticketMedio).toBe(200);
    expect(m.taxaCancelamento).toBeCloseTo(1 / 3);
  });

  it("agrupa por motorista com tempo médio e ordena por quantidade", () => {
    const m = calcularMetricas([
      linha({ motorista: "Ana" }),
      linha({ motorista: "João" }),
      linha({
        motorista: "João",
        concluidaEm: "2026-11-23T14:00:00.000Z", // 120 min
      }),
      linha({ motorista: null }),
    ]);

    expect(m.porMotorista.map((x) => [x.rotulo, x.entregas])).toEqual([
      ["João", 2],
      ["Ana", 1],
      ["Sem motorista", 1],
    ]);
    expect(m.porMotorista[0].tempoMedioMin).toBe(90);
  });

  it("acha o horário de pico e o dia da semana", () => {
    const m = calcularMetricas([
      linha({ horaSaida: "09:10:00" }),
      linha({ horaSaida: "09:50:00" }),
      linha({ horaSaida: "14:00:00", data: "2026-11-24" }),
    ]);

    expect(m.porHora[9]).toBe(2);
    expect(m.horaPico).toBe(9);
    expect(m.porDiaSemana[1]).toBe(2); // segunda
    expect(m.porDiaSemana[2]).toBe(1); // terça
  });

  it("calcula média e mediana e conta quem ficou sem tempo", () => {
    const m = calcularMetricas([
      linha(), // 60
      linha({ concluidaEm: "2026-11-23T14:00:00.000Z" }), // 120
      linha({ concluidaEm: "2026-11-23T16:00:00.000Z" }), // 240
      linha({ horaSaida: null }),
    ]);

    expect(m.tempo.mediaMin).toBe(140);
    expect(m.tempo.medianaMin).toBe(120);
    expect(m.tempo.semDado).toBe(1);
  });

  it("não quebra sem nenhuma entrega", () => {
    const m = calcularMetricas([]);

    expect(m.entregues).toBe(0);
    expect(m.ticketMedio).toBe(0);
    expect(m.taxaCancelamento).toBe(0);
    expect(m.horaPico).toBeNull();
    expect(m.tempo.mediaMin).toBeNull();
  });

  it("usa o rótulo de pagamento informado", () => {
    const m = calcularMetricas([linha()], () => "Pix");
    expect(m.porPagamento[0].rotulo).toBe("Pix");
  });
});

describe("formatarDuracao", () => {
  it("formata minutos e horas", () => {
    expect(formatarDuracao(42)).toBe("42 min");
    expect(formatarDuracao(65)).toBe("1 h 05 min");
    expect(formatarDuracao(null)).toBe("—");
  });
});
