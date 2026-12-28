import { PerfisAcessoManager } from "@/components/perfis/PerfisAcessoManager";
import {
  getHistoricoPermissoes,
  getPermissoesDoPerfil,
} from "@/lib/data/permissoes";
import { exigirAdminNaPagina } from "@/lib/exigir-admin-pagina";
import { FUSO_LOJA } from "@/lib/fuso-loja";
import {
  CATALOGO_PERMISSOES,
  type ChavePermissao,
  PERFIS_CONFIGURAVEIS,
  permissoesDoPerfil,
} from "@/lib/permissoes";

export const dynamic = "force-dynamic";

export default async function PerfisPage() {
  await exigirAdminNaPagina();

  const [motoboy, supervisor, historico] = await Promise.all([
    getPermissoesDoPerfil("motoboy"),
    getPermissoesDoPerfil("supervisor"),
    getHistoricoPermissoes(15),
  ]);
  const atuais = { motoboy, supervisor };

  const perfis = PERFIS_CONFIGURAVEIS.map((perfil) => ({
    perfil,
    permissoes: permissoesDoPerfil(perfil).map((p) => ({
      chave: p.chave,
      rotulo: p.rotulo,
      descricao: p.descricao,
      permitido: atuais[perfil][p.chave as ChavePermissao],
    })),
  }));

  const rotuloDaPermissao = new Map<string, string>(
    CATALOGO_PERMISSOES.map((p) => [p.chave, p.rotulo])
  );

  return (
    <PerfisAcessoManager
      perfis={perfis}
      historico={historico.map((h) => ({
        quando: new Date(h.alteradoEm).toLocaleString("pt-BR", {
          dateStyle: "short",
          timeStyle: "short",
          timeZone: FUSO_LOJA,
        }),
        perfil: h.perfil,
        permissao: rotuloDaPermissao.get(h.permissao) ?? h.permissao,
        permitidoNovo: h.permitidoNovo,
        por: h.alteradoPor ?? "—",
      }))}
    />
  );
}
