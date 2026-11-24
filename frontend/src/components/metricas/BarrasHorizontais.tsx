import { BarChart3 } from "lucide-react";
import { EmptyState } from "@/components/ui/EmptyState";

export interface ItemBarra {
  rotulo: string;
  /** Tamanho da barra. */
  valor: number;
  /** Texto à direita (ex.: "12 · R$ 1.200,00"). */
  detalhe: string;
}

/** Barras horizontais simples, desenhadas com CSS (sem biblioteca de gráfico). */
export function BarrasHorizontais({ itens }: { itens: ItemBarra[] }) {
  if (itens.length === 0) {
    return <EmptyState icon={BarChart3} title="Sem entregas no período" compact />;
  }
  const maximo = Math.max(...itens.map((item) => item.valor), 1);

  return (
    <ul className="space-y-3">
      {itens.map((item) => (
        <li key={item.rotulo}>
          <div className="mb-1 flex items-baseline justify-between gap-3 text-sm">
            <span className="truncate font-semibold text-slate-700">
              {item.rotulo}
            </span>
            <span className="shrink-0 text-xs text-slate-500">
              {item.detalhe}
            </span>
          </div>
          <div className="h-2.5 rounded-full bg-slate-100">
            <div
              className="h-full rounded-full bg-[#0A1F44]"
              style={{ width: `${(item.valor / maximo) * 100}%` }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}
