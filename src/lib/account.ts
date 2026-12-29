// src/lib/account.ts
import { z } from "zod";
import { emptyToUndefined, onlyDigits, phoneSchema } from "@/lib/br";
import { validateCPF } from "@/lib/utils";

/** Papéis que usam a página "Minha conta" do marketplace (/marketplace/account). */
export const ACCOUNT_ROLES = ["CLIENT"] as const;

/** Tamanho máximo da foto de perfil. */
export const AVATAR_MAX_BYTES = 2 * 1024 * 1024;

/**
 * Dados que o cliente pode alterar em "Meus dados".
 * - phone vazio => remove o telefone (null)
 * - document só é aceito quando a conta ainda não tem CPF (depois de salvo, só o suporte altera)
 */
export const profileUpdateSchema = z.object({
  name: z.string().trim().min(2, "Informe seu nome").max(100, "Nome muito longo"),
  phone: z.preprocess(emptyToUndefined, phoneSchema.optional()),
  document: z.preprocess(
    emptyToUndefined,
    z
      .string()
      .transform(onlyDigits)
      .refine((d) => d.length === 11 && validateCPF(d), "CPF inválido")
      .optional()
  ),
});

export type ProfileUpdate = z.infer<typeof profileUpdateSchema>;

/** Formato devolvido por GET /api/account/profile. */
export interface AccountProfile {
  name: string;
  email: string;
  phone: string | null;
  document: string | null; // CPF mascarado (000.000.000-00) ou null
  documentLocked: boolean; // true quando já existe CPF salvo
  image: string | null;
  createdAt: string;
}

/** Pedidos nesses estados impedem excluir a conta (o fornecedor ainda precisa entregar ou receber). */
export const OPEN_ORDER_STATUSES = ["PENDING", "CONFIRMED", "PREPARING", "READY_FOR_PICKUP", "IN_TRANSIT"] as const;

/** Texto que o cliente digita para confirmar a exclusão. */
export const DELETE_CONFIRM_WORD = "EXCLUIR";
