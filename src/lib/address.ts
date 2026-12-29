// src/lib/address.ts
import { z } from "zod";
import { cepSchema, emptyToUndefined, ufSchema } from "@/lib/br";

/** Quantos endereços cada cliente pode guardar. */
export const MAX_ADDRESSES = 10;

/** Campos de um endereço salvo (o mesmo formato que o pedido usa em deliveryAddress, mais apelido e padrão). */
export const addressInputSchema = z.object({
  label: z.preprocess(emptyToUndefined, z.string().trim().max(30, "Apelido muito longo").optional()),
  street: z.string().trim().min(2, "Informe a rua").max(120),
  number: z.string().trim().min(1, "Informe o número").max(20),
  complement: z.preprocess(emptyToUndefined, z.string().trim().max(60).optional()),
  neighborhood: z.string().trim().min(2, "Informe o bairro").max(80),
  city: z.string().trim().min(2, "Informe a cidade").max(80),
  state: ufSchema.transform((v) => v.toUpperCase()),
  zipCode: cepSchema,
  isDefault: z.boolean().optional(),
});

export type AddressInput = z.infer<typeof addressInputSchema>;

export interface SavedAddress {
  id: string;
  label: string | null;
  street: string;
  number: string;
  complement: string | null;
  neighborhood: string;
  city: string;
  state: string;
  zipCode: string;
  isDefault: boolean;
}

export const addressSelect = {
  id: true,
  label: true,
  street: true,
  number: true,
  complement: true,
  neighborhood: true,
  city: true,
  state: true,
  zipCode: true,
  isDefault: true,
} as const;

/** Uma linha legível: "Rua X, 10 - Centro, Curitiba/PR". */
export function formatAddress(a: Pick<SavedAddress, "street" | "number" | "complement" | "neighborhood" | "city" | "state">) {
  return `${a.street}, ${a.number}${a.complement ? ` (${a.complement})` : ""} - ${a.neighborhood}, ${a.city}/${a.state}`;
}

/** Mesma rua, número, complemento e CEP: considerado o mesmo endereço (evita duplicar ao salvar pelo carrinho). */
export function sameAddress(
  a: Pick<SavedAddress, "street" | "number" | "complement" | "zipCode">,
  b: Pick<SavedAddress, "street" | "number" | "complement" | "zipCode">
) {
  const n = (v: string | null | undefined) => (v ?? "").trim().toLowerCase();
  return n(a.street) === n(b.street) && n(a.number) === n(b.number) && n(a.complement) === n(b.complement) && n(a.zipCode) === n(b.zipCode);
}
