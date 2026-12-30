import { redirect } from "next/navigation";
import { MinhaConta } from "@/components/conta/MinhaConta";
import type { AlvoConta } from "@/lib/conta-servidor";
import { getDadosConta } from "@/lib/data/conta";
import { obterOperadorAutenticado } from "@/lib/operador-auth";
import { alterarMinhaSenha, removerMinhaFoto, salvarMinhaFoto } from "./actions";

export const dynamic = "force-dynamic";

export default async function MinhaContaPage() {
  const operador = await obterOperadorAutenticado();
  if (!operador) redirect("/login");

  const alvo: AlvoConta =
    operador.tipo === "admin"
      ? { tipo: "admin", id: operador.usuarioAdminId }
      : { tipo: "colaborador", id: operador.colaboradorId };
  const dados = await getDadosConta(alvo);

  return (
    <div>
      <h1 className="mb-7 text-2xl font-bold tracking-tight">Minha conta</h1>
      <MinhaConta
        nome={dados?.nome ?? "Minha conta"}
        detalhe={operador.tipo === "admin" ? "Administrador" : "Supervisor"}
        fotoUrl={dados?.foto ? `/api/conta/foto?v=${encodeURIComponent(dados.foto)}` : null}
        credencial="senha"
        alterarCredencial={alterarMinhaSenha}
        salvarFoto={salvarMinhaFoto}
        removerFoto={removerMinhaFoto}
      />
    </div>
  );
}
