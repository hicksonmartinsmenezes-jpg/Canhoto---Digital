"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Camera, Check, Loader2, Trash2, UserRound } from "lucide-react";
import { comprimirImagem } from "@/lib/comprimir-imagem";

interface Resultado {
  ok: boolean;
  error?: string;
}

interface MinhaContaProps {
  nome: string;
  detalhe: string;
  /** URL da foto (com versão para trocar na hora) ou null se não tem. */
  fotoUrl: string | null;
  /** "PIN" para motorista (4 dígitos), "senha" para o portal. */
  credencial: "senha" | "PIN";
  alterarCredencial: (atual: string, nova: string, confirmacao: string) => Promise<Resultado>;
  salvarFoto: (formData: FormData) => Promise<Resultado>;
  removerFoto: () => Promise<Resultado>;
}

const CAMPO =
  "w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-slate-400 focus:ring-2 focus:ring-slate-400/15";
const ROTULO = "mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-500";

export function MinhaConta({
  nome,
  detalhe,
  fotoUrl,
  credencial,
  alterarCredencial,
  salvarFoto,
  removerFoto,
}: MinhaContaProps) {
  const router = useRouter();
  const ehPin = credencial === "PIN";
  const entradaArquivo = useRef<HTMLInputElement>(null);

  const [atual, setAtual] = useState("");
  const [nova, setNova] = useState("");
  const [confirmacao, setConfirmacao] = useState("");
  const [msgCredencial, setMsgCredencial] = useState<{ ok: boolean; texto: string } | null>(null);
  const [msgFoto, setMsgFoto] = useState<{ ok: boolean; texto: string } | null>(null);
  const [salvandoCredencial, iniciarCredencial] = useTransition();
  const [enviandoFoto, iniciarFoto] = useTransition();

  const limparPin = (valor: string) => valor.replace(/\D/g, "").slice(0, 4);
  const entrada = (valor: string) => (ehPin ? limparPin(valor) : valor);

  function trocarCredencial() {
    setMsgCredencial(null);
    iniciarCredencial(async () => {
      const r = await alterarCredencial(atual, nova, confirmacao);
      if (r.ok) {
        setAtual("");
        setNova("");
        setConfirmacao("");
        setMsgCredencial({ ok: true, texto: ehPin ? "PIN alterado." : "Senha alterada." });
      } else {
        setMsgCredencial({ ok: false, texto: r.error ?? "Não foi possível salvar." });
      }
    });
  }

  function escolherFoto(arquivo: File | undefined) {
    if (!arquivo) return;
    setMsgFoto(null);
    iniciarFoto(async () => {
      // Reduz no aparelho antes de enviar: foto de perfil não precisa de mais
      // que ~512 px.
      const pronto = await comprimirImagem(arquivo, {
        ladoMaximo: 512,
        qualidade: 0.85,
        tamanhoMinimoBytes: 100 * 1024,
      });
      const formData = new FormData();
      formData.set("foto", pronto);
      const r = await salvarFoto(formData);
      if (r.ok) {
        setMsgFoto({ ok: true, texto: "Foto atualizada." });
        router.refresh();
      } else {
        setMsgFoto({ ok: false, texto: r.error ?? "Não foi possível enviar a foto." });
      }
      if (entradaArquivo.current) entradaArquivo.current.value = "";
    });
  }

  function tirarFoto() {
    setMsgFoto(null);
    iniciarFoto(async () => {
      const r = await removerFoto();
      if (r.ok) {
        setMsgFoto({ ok: true, texto: "Foto removida." });
        router.refresh();
      } else {
        setMsgFoto({ ok: false, texto: r.error ?? "Não foi possível remover." });
      }
    });
  }

  return (
    <div className="mx-auto w-full max-w-xl space-y-6">
      <section className="rounded-2xl border border-slate-200 bg-white p-6">
        <div className="flex items-center gap-5">
          <div className="grid size-24 shrink-0 place-items-center overflow-hidden rounded-full bg-slate-100 text-slate-400">
            {fotoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={fotoUrl} alt="Sua foto de perfil" className="size-full object-cover" />
            ) : (
              <UserRound className="size-10" />
            )}
          </div>
          <div className="min-w-0">
            <p className="truncate text-lg font-bold">{nome}</p>
            <p className="text-sm text-slate-500">{detalhe}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                disabled={enviandoFoto}
                onClick={() => entradaArquivo.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3.5 py-2 text-sm font-bold text-white transition-colors hover:bg-amber-400 disabled:opacity-60"
              >
                {enviandoFoto ? <Loader2 className="size-4 animate-spin" /> : <Camera className="size-4" />}
                {fotoUrl ? "Trocar foto" : "Adicionar foto"}
              </button>
              {fotoUrl && (
                <button
                  type="button"
                  disabled={enviandoFoto}
                  onClick={tirarFoto}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3.5 py-2 text-sm font-bold text-slate-600 transition-colors hover:border-red-300 hover:text-red-600 disabled:opacity-60"
                >
                  <Trash2 className="size-4" />
                  Remover
                </button>
              )}
            </div>
          </div>
        </div>
        <input
          ref={entradaArquivo}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="hidden"
          onChange={(e) => escolherFoto(e.target.files?.[0])}
        />
        {msgFoto && (
          <p className={`mt-4 text-sm font-semibold ${msgFoto.ok ? "text-emerald-700" : "text-red-700"}`}>
            {msgFoto.texto}
          </p>
        )}
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-6">
        <h2 className="text-[15px] font-bold">{ehPin ? "Alterar PIN" : "Alterar senha"}</h2>
        <p className="mt-1 text-sm text-slate-500">
          {ehPin
            ? "O PIN tem 4 números e é o que você usa para entrar."
            : "Use pelo menos 6 caracteres."}
        </p>

        <label className={`${ROTULO} mt-4`}>{ehPin ? "PIN atual" : "Senha atual"}</label>
        <input
          type="password"
          inputMode={ehPin ? "numeric" : undefined}
          autoComplete="current-password"
          value={atual}
          onChange={(e) => setAtual(entrada(e.target.value))}
          className={CAMPO}
        />
        <label className={`${ROTULO} mt-4`}>{ehPin ? "Novo PIN" : "Nova senha"}</label>
        <input
          type="password"
          inputMode={ehPin ? "numeric" : undefined}
          autoComplete="new-password"
          value={nova}
          onChange={(e) => setNova(entrada(e.target.value))}
          className={CAMPO}
        />
        <label className={`${ROTULO} mt-4`}>{ehPin ? "Repita o novo PIN" : "Repita a nova senha"}</label>
        <input
          type="password"
          inputMode={ehPin ? "numeric" : undefined}
          autoComplete="new-password"
          value={confirmacao}
          onChange={(e) => setConfirmacao(entrada(e.target.value))}
          className={CAMPO}
        />

        {msgCredencial && (
          <p className={`mt-4 text-sm font-semibold ${msgCredencial.ok ? "text-emerald-700" : "text-red-700"}`}>
            {msgCredencial.texto}
          </p>
        )}

        <button
          type="button"
          disabled={salvandoCredencial}
          onClick={trocarCredencial}
          className="mt-5 inline-flex items-center gap-1.5 bg-amber-500 px-4 py-2.5 text-sm font-bold text-white transition-colors hover:bg-amber-400 disabled:opacity-60"
        >
          {salvandoCredencial ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />}
          {ehPin ? "Salvar PIN" : "Salvar senha"}
        </button>
      </section>
    </div>
  );
}
