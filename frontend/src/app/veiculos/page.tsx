import { exigirPermissaoNaPagina } from "@/lib/permissao-operador";
import { VeiculosManager } from "@/components/veiculos/VeiculosManager";
import { getVeiculosData } from "@/lib/data/veiculos";

export const dynamic = "force-dynamic";

export default async function VeiculosPage() {
  await exigirPermissaoNaPagina("veiculos");
  const data = await getVeiculosData();

  return <VeiculosManager data={data} />;
}
