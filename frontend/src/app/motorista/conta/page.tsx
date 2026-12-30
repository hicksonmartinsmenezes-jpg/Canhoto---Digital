import Link from "next/link";
import { redirect } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { MinhaConta } from "@/components/conta/MinhaConta";
import { getDadosConta } from "@/lib/data/conta";
import { obterMotoristaAutorizado } from "@/lib/motorista-authorization";
import { alterarMeuPin, removerMinhaFotoMotorista, salvarMinhaFotoMotorista } from "./actions";

export const dynamic = "force-dynamic";

export default async function MotoristaContaPage() {
  const motoboyId = await obterMotoristaAutorizado();
  if (!motoboyId) redirect("/motorista/login");

  const dados = await getDadosConta({ tipo: "motoboy", id: motoboyId });

  return (
    <div className="min-h-screen bg-[#F5F7FB] px-4 py-5">
      <Link
        href="/motorista?view=perfil"
        className="mb-4 inline-flex items-center gap-1 text-sm font-bold text-[#315A8E]"
      >
        <ChevronLeft className="size-4" />
        Voltar
      </Link>
      <h1 className="mb-5 text-xl font-black text-[#0A1F44]">Minha conta</h1>
      <MinhaConta
        nome={dados?.nome ?? "Motorista"}
        detalhe="Motorista"
        fotoUrl={dados?.foto ? `/motorista/foto?v=${encodeURIComponent(dados.foto)}` : null}
        credencial="PIN"
        alterarCredencial={alterarMeuPin}
        salvarFoto={salvarMinhaFotoMotorista}
        removerFoto={removerMinhaFotoMotorista}
      />
    </div>
  );
}
