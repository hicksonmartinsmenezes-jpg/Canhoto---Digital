import { getMotoboys } from "@/lib/data/motoboys";
import { getUnidades } from "@/lib/data/setores";
import { diaNaLoja } from "@/lib/fuso-loja";
import { getClientesRecentes } from "@/lib/data/entregas";
import { obterSessaoOperador, setorIdParaFiltro } from "@/lib/sessao-operador";
import { exigirPermissaoNaPagina } from "@/lib/permissao-operador";
import { AdicionarEntregaForm } from "@/components/canhotos/AdicionarEntregaForm";

export const dynamic = "force-dynamic";

export default async function NovaEntregaPage() {
  await exigirPermissaoNaPagina("entregas_criar_editar");
  const sessao = await obterSessaoOperador();
  const [motoboys, clientes, unidades] = await Promise.all([
    getMotoboys(),
    getClientesRecentes(setorIdParaFiltro(sessao)),
    getUnidades(),
  ]);
  const hoje = diaNaLoja();

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight">Adicionar Entrega</h1>
      </div>

      <AdicionarEntregaForm
        motoboys={motoboys}
        clientes={clientes}
        hoje={hoje}
        // Colaborador cadastra na própria unidade; só o Admin escolhe.
        unidades={sessao?.tipo === "admin" ? unidades : []}
      />
    </div>
  );
}
