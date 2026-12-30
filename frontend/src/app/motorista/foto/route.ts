import { respostaDaFoto } from "@/lib/conta-servidor";
import { obterMotoristaAutorizado } from "@/lib/motorista-authorization";

export const dynamic = "force-dynamic";

// Foto do próprio motorista logado. Não recebe id.
export async function GET() {
  const motoboyId = await obterMotoristaAutorizado();
  if (!motoboyId) {
    return new Response("Não autorizado.", { status: 401, headers: { "Cache-Control": "no-store" } });
  }
  return respostaDaFoto({ tipo: "motoboy", id: motoboyId });
}
