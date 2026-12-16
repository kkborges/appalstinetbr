import { validateCPF } from "@/lib/utils";

export const onlyDigits = (v: string) => v.replace(/\D/g, "");

export function validateCNPJ(value: string): boolean {
  const cnpj = onlyDigits(value);
  if (cnpj.length !== 14 || /^(\d)\1+$/.test(cnpj)) return false;
  const calc = (len: number) => {
    const weights = len === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
    const sum = weights.reduce((acc, w, i) => acc + Number(cnpj[i]) * w, 0);
    const mod = sum % 11;
    return mod < 2 ? 0 : 11 - mod;
  };
  return calc(12) === Number(cnpj[12]) && calc(13) === Number(cnpj[13]);
}

/** CPF (11 dígitos) ou CNPJ (14 dígitos) válido. */
export function validateDocument(value: string): boolean {
  const d = onlyDigits(value);
  return d.length === 11 ? validateCPF(d) : d.length === 14 ? validateCNPJ(d) : false;
}
