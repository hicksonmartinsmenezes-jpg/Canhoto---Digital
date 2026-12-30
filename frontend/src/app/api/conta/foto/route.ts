import { respostaDaFoto, type AlvoConta } from "@/lib/conta-servidor";
import { obterOperadorAutenticado } from "@/lib/operador-auth";

export const dynamic = "force-dynamic";

// Foto do próprio usuário logado no portal. Não recebe id: quem pede só vê a
// sua.
export async function GET() {
  const operador = await obterOperadorAutenticado();
  if (!operador) {
    return new Response("Não autorizado.", { status: 401, headers: { "Cache-Control": "no-store" } });
  }
  const alvo: AlvoConta =
    operador.tipo === "admin"
      ? { tipo: "admin", id: operador.usuarioAdminId }
      : { tipo: "colaborador", id: operador.colaboradorId };
  return respostaDaFoto(alvo);
}
