import { z } from "zod";

/** Máscaras e validações de formatos brasileiros (usadas no navegador e no servidor). */

export const onlyDigits = (v: string) => (v ?? "").replace(/\D/g, "");

export const UFS = [
  "AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO", "MA", "MT", "MS", "MG", "PA", "PB", "PR", "PE", "PI",
  "RJ", "RN", "RS", "RO", "RR", "SC", "SP", "SE", "TO",
] as const;

const DDDS = new Set([
  11, 12, 13, 14, 15, 16, 17, 18, 19, 21, 22, 24, 27, 28, 31, 32, 33, 34, 35, 37, 38, 41, 42, 43, 44, 45, 46, 47,
  48, 49, 51, 53, 54, 55, 61, 62, 63, 64, 65, 66, 67, 68, 69, 71, 73, 74, 75, 77, 79, 81, 82, 83, 84, 85, 86, 87,
  88, 89, 91, 92, 93, 94, 95, 96, 97, 98, 99,
]);

// ---------- Máscaras (para digitação) ----------
export function maskPhone(v: string): string {
  const d = onlyDigits(v).slice(0, 11);
  if (d.length <= 2) return d.length ? `(${d}` : "";
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}

export function maskCep(v: string): string {
  const d = onlyDigits(v).slice(0, 8);
  return d.length > 5 ? `${d.slice(0, 5)}-${d.slice(5)}` : d;
}

export function maskCpf(v: string): string {
  const d = onlyDigits(v).slice(0, 11);
  return d
    .replace(/^(\d{3})(\d)/, "$1.$2")
    .replace(/^(\d{3})\.(\d{3})(\d)/, "$1.$2.$3")
    .replace(/\.(\d{3})(\d)/, ".$1-$2");
}

export function maskCnpj(v: string): string {
  const d = onlyDigits(v).slice(0, 14);
  return d
    .replace(/^(\d{2})(\d)/, "$1.$2")
    .replace(/^(\d{2})\.(\d{3})(\d)/, "$1.$2.$3")
    .replace(/\.(\d{3})(\d)/, ".$1/$2")
    .replace(/(\d{4})(\d)/, "$1-$2");
}

/** CPF até 11 dígitos; acima disso, CNPJ. */
export function maskCpfCnpj(v: string): string {
  return onlyDigits(v).length > 11 ? maskCnpj(v) : maskCpf(v);
}

export const maskUf = (v: string) => v.replace(/[^a-zA-Z]/g, "").slice(0, 2).toUpperCase();

// ---------- Validação ----------
export function isValidPhone(v: string): boolean {
  const d = onlyDigits(v);
  if (d.length !== 10 && d.length !== 11) return false;
  if (!DDDS.has(Number(d.slice(0, 2)))) return false;
  if (d.length === 11) return d[2] === "9"; // celular
  return /[2-9]/.test(d[2]); // fixo
}

export const isValidCep = (v: string) => {
  const d = onlyDigits(v);
  return d.length === 8 && !/^0+$/.test(d);
};

export const isValidUf = (v: string) => (UFS as readonly string[]).includes(v.toUpperCase());

// ---------- Schemas zod (normalizam para o formato canônico mascarado) ----------
export const phoneSchema = z
  .string()
  .trim()
  .refine(isValidPhone, "Telefone inválido. Use DDD + número, ex.: (11) 99999-9999")
  .transform(maskPhone);

export const cepSchema = z
  .string()
  .trim()
  .refine(isValidCep, "CEP inválido. Use 8 dígitos, ex.: 01310-100")
  .transform(maskCep);

export const ufSchema = z
  .string()
  .trim()
  .refine(isValidUf, "UF inválida (ex.: SP)")
  .transform((v) => v.toUpperCase());

/** Aceita "" como ausente (formulários enviam campo vazio). */
export const emptyToUndefined = (v: unknown) => (typeof v === "string" && v.trim() === "" ? undefined : v);

// ---------- Busca de endereço por CEP (ViaCEP) ----------
export interface CepAddress {
  street: string;
  neighborhood: string;
  city: string;
  state: string;
}

/** Consulta o ViaCEP direto do navegador. Retorna null se o CEP não existe ou o serviço não respondeu. */
export async function lookupCep(cep: string): Promise<CepAddress | null> {
  const d = onlyDigits(cep);
  if (d.length !== 8) return null;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 6000);
  try {
    const res = await fetch(`https://viacep.com.br/ws/${d}/json/`, { signal: ctrl.signal });
    if (!res.ok) return null;
    const j = await res.json();
    if (j.erro) return null;
    return { street: j.logradouro ?? "", neighborhood: j.bairro ?? "", city: j.localidade ?? "", state: j.uf ?? "" };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
