"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Check, Loader2, Lock, ShieldCheck } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { salvarPermissoesPerfil } from "@/app/perfis/actions";
import { ROTULO_PERFIL, type PerfilConfiguravel } from "@/lib/permissoes";

interface PermissaoItem {
  chave: string;
  rotulo: string;
  descricao: string;
  permitido: boolean;
}

interface PerfilItem {
  perfil: PerfilConfiguravel;
  permissoes: PermissaoItem[];
}

interface HistoricoItem {
  quando: string;
  perfil: string;
  permissao: string;
  permitidoNovo: boolean;
  por: string;
}

// Como cada perfil entra no sistema (o login já existe; esta tela só mostra
// onde cadastrar e não mexe em senhas).
const COMO_ENTRA: Record<
  PerfilConfiguravel | "administrador",
  { texto: string; link?: { href: string; rotulo: string } }
> = {
  motoboy: {
    texto: "Entra pelo celular com telefone e PIN.",
    link: { href: "/motoboys", rotulo: "Cadastrar motoristas e PIN" },
  },
  supervisor: {
    texto: "Entra com usuário e senha, como colaborador com papel de gestor.",
    link: { href: "/colaboradores", rotulo: "Cadastrar colaboradores e senha" },
  },
  administrador: {
    texto: "Entra com e-mail e senha de administrador. Tem acesso a tudo.",
  },
};

function CartaoPerfil({ item }: { item: PerfilItem }) {
  const router = useRouter();
  const [valores, setValores] = useState<Record<string, boolean>>(
    Object.fromEntries(item.permissoes.map((p) => [p.chave, p.permitido]))
  );
  const [mensagem, setMensagem] = useState<{ ok: boolean; texto: string } | null>(
    null
  );
  const [salvando, iniciar] = useTransition();

  const mudou = item.permissoes.some((p) => valores[p.chave] !== p.permitido);

  function salvar() {
    setMensagem(null);
    iniciar(async () => {
      const resultado = await salvarPermissoesPerfil(item.perfil, valores);
      if (resultado.ok) {
        setMensagem({
          ok: true,
          texto:
            resultado.alteradas === 0
              ? "Nada mudou."
              : "Salvo. Vale a partir do próximo clique do usuário.",
        });
        router.refresh();
      } else {
        setMensagem({ ok: false, texto: resultado.error ?? "Não foi possível salvar." });
      }
    });
  }

  const entra = COMO_ENTRA[item.perfil];

  return (
    <Card className="flex flex-col p-5 sm:p-6">
      <h2 className="text-[15px] font-bold">{ROTULO_PERFIL[item.perfil]}</h2>
      <p className="mt-1 text-xs text-slate-500">{entra.texto}</p>
      {entra.link && (
        <Link
          href={entra.link.href}
          className="mt-1 text-xs font-semibold text-amber-600 hover:underline"
        >
          {entra.link.rotulo}
        </Link>
      )}

      <ul className="mt-4 flex-1 space-y-3">
        {item.permissoes.map((p) => (
          <li key={p.chave}>
            <label className="flex cursor-pointer items-start gap-3">
              <input
                type="checkbox"
                checked={valores[p.chave]}
                onChange={(e) =>
                  setValores((atual) => ({ ...atual, [p.chave]: e.target.checked }))
                }
                className="mt-0.5 size-4 accent-[#0A1F44]"
              />
              <span>
                <span className="block text-sm font-semibold text-slate-700">
                  {p.rotulo}
                </span>
                <span className="block text-xs text-slate-500">{p.descricao}</span>
              </span>
            </label>
          </li>
        ))}
      </ul>

      <div className="mt-5 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={salvar}
          disabled={!mudou || salvando}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A1F44] px-4 py-2 text-sm font-semibold text-white transition-opacity disabled:opacity-40"
        >
          {salvando ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <Check className="size-4" />
          )}
          Salvar
        </button>
        {mensagem && (
          <span
            role="status"
            className={`text-xs ${mensagem.ok ? "text-emerald-600" : "text-red-600"}`}
          >
            {mensagem.texto}
          </span>
        )}
      </div>
    </Card>
  );
}

export function PerfisAcessoManager({
  perfis,
  historico,
}: {
  perfis: PerfilItem[];
  historico: HistoricoItem[];
}) {
  return (
    <div>
      <div className="mb-7">
        <h1 className="text-2xl font-bold tracking-tight">Perfis e acessos</h1>
        <p className="mt-1 text-sm text-slate-500">
          Escolha o que cada perfil pode usar. Só o administrador vê esta tela.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {perfis.map((item) => (
          <CartaoPerfil key={item.perfil} item={item} />
        ))}

        <Card className="flex flex-col p-5 sm:p-6">
          <h2 className="flex items-center gap-2 text-[15px] font-bold">
            {ROTULO_PERFIL.administrador}
            <Lock className="size-4 text-slate-400" aria-hidden />
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            {COMO_ENTRA.administrador.texto}
          </p>
          <p className="mt-4 flex items-start gap-2 text-sm text-slate-600">
            <ShieldCheck className="mt-0.5 size-4 shrink-0 text-emerald-600" />
            Acesso total e fixo. Não pode ser reduzido por esta tela, para
            ninguém ficar sem acesso ao sistema.
          </p>
        </Card>
      </div>

      <Card className="mt-6 p-5 sm:p-6">
        <h2 className="text-[15px] font-bold">Últimas alterações</h2>
        {historico.length === 0 ? (
          <p className="mt-3 text-sm text-slate-500">
            Nenhuma alteração ainda: todos os perfis seguem o padrão.
          </p>
        ) : (
          <ul className="mt-3 divide-y divide-slate-100 text-sm">
            {historico.map((h, i) => (
              <li key={i} className="flex flex-wrap justify-between gap-2 py-2">
                <span>
                  <strong className="font-semibold">{h.permissao}</strong> (
                  {h.perfil}) →{" "}
                  {h.permitidoNovo ? "liberado" : "bloqueado"}
                </span>
                <span className="text-xs text-slate-500">
                  {h.quando} · {h.por}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
