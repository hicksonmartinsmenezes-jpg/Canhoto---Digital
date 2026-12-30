// Regras da troca de senha/PIN e da foto de perfil (puras, sem servidor).

const SENHA_MINIMA = 6;
const SENHA_MAXIMA_BYTES = 72; // limite do bcrypt
export const TAMANHO_MAX_FOTO_PERFIL = 2 * 1024 * 1024;

export const MIME_FOTO_PERFIL: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

export function validarNovaSenha(
  atual: string,
  nova: string,
  confirmacao: string
): string | null {
  if (!atual) return "Informe a senha atual.";
  if (nova.length < SENHA_MINIMA) {
    return `A nova senha deve ter pelo menos ${SENHA_MINIMA} caracteres.`;
  }
  if (new TextEncoder().encode(nova).length > SENHA_MAXIMA_BYTES) {
    return "Senha muito longa.";
  }
  if (nova !== confirmacao) return "A confirmação não é igual à nova senha.";
  if (nova === atual) return "A nova senha deve ser diferente da atual.";
  return null;
}

// O motorista entra com PIN de 4 dígitos (tela de login), então o novo PIN
// também precisa ter exatamente 4 dígitos.
export function validarNovoPin(
  atual: string,
  novo: string,
  confirmacao: string
): string | null {
  if (!/^\d{4}$/.test(atual)) return "Informe o PIN atual de 4 dígitos.";
  if (!/^\d{4}$/.test(novo)) return "O novo PIN deve ter 4 dígitos.";
  if (/^(\d)\1{3}$/.test(novo)) return "Escolha um PIN que não repita o mesmo número.";
  if (novo !== confirmacao) return "A confirmação não é igual ao novo PIN.";
  if (novo === atual) return "O novo PIN deve ser diferente do atual.";
  return null;
}

// Confere a assinatura do arquivo (não confia só no tipo declarado).
export function conteudoDeFotoValido(bytes: Uint8Array, mime: string): boolean {
  const igual = (inicio: number, esperado: number[]) =>
    esperado.every((v, i) => bytes[inicio + i] === v);
  const texto = (inicio: number, tamanho: number) =>
    String.fromCharCode(...bytes.slice(inicio, inicio + tamanho));

  if (mime === "image/jpeg") return igual(0, [0xff, 0xd8, 0xff]);
  if (mime === "image/png")
    return igual(0, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  if (mime === "image/webp") return texto(0, 4) === "RIFF" && texto(8, 4) === "WEBP";
  return false;
}
