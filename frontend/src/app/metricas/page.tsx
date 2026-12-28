import Link from "next/link";
import { Clock, Filter, Package, Timer, Wallet, X } from "lucide-react";
import { BarrasHorizontais } from "@/components/metricas/BarrasHorizontais";
import { StatCard } from "@/components/dashboard/StatCard";
import { Card } from "@/components/ui/Card";
import { CampoPeriodo } from "@/components/ui/CampoPeriodo";
import { getMetricas } from "@/lib/data/metricas";
import { getUnidades } from "@/lib/data/setores";
import { formatBRL } from "@/lib/format";
import { diaNaLoja } from "@/lib/fuso-loja";
import { formatarDuracao } from "@/lib/metricas";
import { obterSessaoOperador, setorIdParaFiltro } from "@/lib/sessao-operador";
import { exigirPermissaoNaPagina } from "@/lib/permissao-operador";
import { isDataIsoValida } from "@/lib/status";

export const dynamic = "force-dynamic";

const DIAS_DA_SEMANA = [
  "Domingo",
  "Segunda",
  "Terça",
  "Quarta",
  "Quinta",
  "Sexta",
  "Sábado",
];

// Mais que isso é leitura grande demais para uma tela só.
const LIMITE_DIAS = 366;

function primeiroDiaDoMes(): { inicio: string; fim: string } {
  const fim = diaNaLoja();
  return { inicio: `${fim.slice(0, 7)}-01`, fim };
}

function diasEntre(inicio: string, fim: string): number {
  return (Date.parse(fim) - Date.parse(inicio)) / 86_400_000;
}

function hora(h: number): string {
  return `${String(h).padStart(2, "0")}h`;
}

function Secao({
  titulo,
  descricao,
  children,
}: {
  titulo: string;
  descricao?: string;
  children: React.ReactNode;
}) {
  return (
    <Card className="p-5 sm:p-6">
      <h2 className="text-[15px] font-bold">{titulo}</h2>
      {descricao && (
        <p className="mt-0.5 mb-4 text-xs text-slate-500">{descricao}</p>
      )}
      {!descricao && <div className="mb-4" />}
      {children}
    </Card>
  );
}

export default async function MetricasPage({
  searchParams,
}: {
  searchParams: Promise<{ inicio?: string; fim?: string; unidade?: string }>;
}) {
  await exigirPermissaoNaPagina("metricas");
  const params = await searchParams;
  const padrao = primeiroDiaDoMes();

  let dataInicio = isDataIsoValida(params.inicio) ? params.inicio : padrao.inicio;
  const dataFim = isDataIsoValida(params.fim) ? params.fim : padrao.fim;
  const periodoLimitado = diasEntre(dataInicio, dataFim) > LIMITE_DIAS;
  if (periodoLimitado) {
    dataInicio = new Date(Date.parse(dataFim) - LIMITE_DIAS * 86_400_000)
      .toISOString()
      .slice(0, 10);
  }
  const unidadeId =
    params.unidade && /^[0-9a-f-]{36}$/i.test(params.unidade)
      ? params.unidade
      : undefined;

  const sessao = await obterSessaoOperador();
  const [metricas, unidades] = await Promise.all([
    getMetricas({
      dataInicio,
      dataFim,
      unidadeId,
      setorId: setorIdParaFiltro(sessao),
    }),
    getUnidades(),
  ]);

  const semDados = metricas.entregues + metricas.canceladas === 0;
  const maiorMotorista = metricas.porMotorista[0];

  return (
    <div>
      <div className="mb-7">
        <h1 className="text-2xl font-bold tracking-tight">Métricas</h1>
        <p className="mt-1 text-sm text-slate-500">
          Entregas concluídas e canceladas no período. Dados agregados, sem
          informações de clientes.
        </p>
      </div>

      <Card className="mb-6 overflow-hidden">
        <form className="flex flex-wrap items-end gap-3 px-6 py-5">
          <CampoPeriodo
            nomeInicio="inicio"
            nomeFim="fim"
            valorInicio={dataInicio}
            valorFim={dataFim}
            className="gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-500"
          />
          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-bold uppercase tracking-wide text-slate-500">
              Unidade
            </span>
            <select
              name="unidade"
              defaultValue={unidadeId ?? ""}
              className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-600 outline-none transition-colors focus:border-slate-400"
            >
              <option value="">Todas</option>
              {unidades.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.nome}
                </option>
              ))}
            </select>
          </label>
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3.5 py-2 text-sm font-semibold text-slate-600 transition-[transform,color,border-color] duration-150 hover:border-amber-500/40 hover:text-amber-600 active:scale-95"
          >
            <Filter className="size-4" />
            Filtrar
          </button>
          {unidadeId && (
            <Link
              href={`/metricas?inicio=${dataInicio}&fim=${dataFim}`}
              prefetch={false}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3.5 py-2 text-sm font-semibold text-slate-600 transition-[transform,color,border-color] duration-150 hover:border-red-500/40 hover:text-red-600 active:scale-95"
            >
              <X className="size-4" />
              Limpar
            </Link>
          )}
        </form>
        {periodoLimitado && (
          <p className="border-t border-slate-200 px-6 py-3 text-xs text-slate-500">
            O período máximo é de um ano: o início foi ajustado para{" "}
            {dataInicio.split("-").reverse().join("/")}.
          </p>
        )}
      </Card>

      {semDados ? (
        <Card className="p-8 text-center text-sm text-slate-500">
          Nenhuma entrega concluída ou cancelada neste período.
        </Card>
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              label="Entregas concluídas"
              value={String(metricas.entregues)}
              sub={`${metricas.canceladas} cancelada(s) · ${(
                metricas.taxaCancelamento * 100
              ).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`}
              icon={<Package className="size-5" strokeWidth={2} />}
              iconBare
            />
            <StatCard
              label="Valor entregue"
              value={formatBRL(metricas.valorEntregue)}
              sub={`Ticket médio ${formatBRL(metricas.ticketMedio)}`}
              icon={<Wallet className="size-5" strokeWidth={2} />}
              iconBare
            />
            <StatCard
              label="Tempo médio de entrega"
              value={formatarDuracao(metricas.tempo.mediaMin)}
              sub={
                metricas.tempo.medianaMin === null
                  ? "Sem hora de saída registrada"
                  : `Mediana ${formatarDuracao(metricas.tempo.medianaMin)}`
              }
              icon={<Timer className="size-5" strokeWidth={2} />}
              iconBare
            />
            <StatCard
              label="Horário de pico"
              value={
                metricas.horaPico === null ? "—" : hora(metricas.horaPico)
              }
              sub="Hora de saída com mais entregas"
              icon={<Clock className="size-5" strokeWidth={2} />}
              iconBare
            />
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <Secao
              titulo="Entregas por motorista"
              descricao={
                maiorMotorista
                  ? "Quantidade, valor e tempo médio de cada um. Rotas longas levam mais tempo: compare com cuidado."
                  : undefined
              }
            >
              <BarrasHorizontais
                itens={metricas.porMotorista.map((m) => ({
                  rotulo: m.rotulo,
                  valor: m.entregas,
                  detalhe: `${m.entregas} · ${formatBRL(m.valor)} · ${formatarDuracao(m.tempoMedioMin)}`,
                }))}
              />
            </Secao>

            <Secao
              titulo="Por unidade"
              descricao="Matriz e Distribuidora no período."
            >
              <BarrasHorizontais
                itens={metricas.porUnidade.map((u) => ({
                  rotulo: u.rotulo,
                  valor: u.entregas,
                  detalhe: `${u.entregas} · ${formatBRL(u.valor)}`,
                }))}
              />
            </Secao>

            <Secao
              titulo="Por hora de saída"
              descricao="Só entregas com hora de saída registrada."
            >
              <BarrasHorizontais
                itens={metricas.porHora
                  .map((total, h) => ({
                    rotulo: hora(h),
                    valor: total,
                    detalhe: String(total),
                  }))
                  .filter((item) => item.valor > 0)}
              />
            </Secao>

            <Secao
              titulo="Por dia da semana"
              descricao="Pelo dia da entrega."
            >
              <BarrasHorizontais
                itens={metricas.porDiaSemana.map((total, dia) => ({
                  rotulo: DIAS_DA_SEMANA[dia],
                  valor: total,
                  detalhe: String(total),
                }))}
              />
            </Secao>

            <Secao titulo="Por forma de pagamento">
              <BarrasHorizontais
                itens={metricas.porPagamento.map((p) => ({
                  rotulo: p.rotulo,
                  valor: p.entregas,
                  detalhe: `${p.entregas} · ${formatBRL(p.valor)}`,
                }))}
              />
            </Secao>
          </div>

          {metricas.tempo.semDado > 0 && (
            <p className="text-xs text-slate-500">
              {metricas.tempo.semDado} entrega(s) ficaram fora do tempo médio
              por não terem hora de saída ou por passarem de 12 horas entre a
              saída e a conclusão.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
