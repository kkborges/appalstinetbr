import { z } from "zod";

export const campaignSchema = z
  .object({
    name: z.string().trim().min(3, "Nome deve ter no mínimo 3 caracteres"),
    description: z.string().nullable().optional(),
    startDate: z.string().refine((v) => !Number.isNaN(Date.parse(v)), "Data de início inválida"),
    endDate: z.string().refine((v) => !Number.isNaN(Date.parse(v)), "Data de término inválida"),
    budget: z.number().nonnegative("Orçamento não pode ser negativo").nullable().optional(),
    targetRadius: z.number().int().min(1).max(50).optional(),
    isActive: z.boolean().optional(),
  })
  .refine((v) => Date.parse(v.endDate) >= Date.parse(v.startDate), {
    message: "A data de término deve ser igual ou posterior à data de início",
    path: ["endDate"],
  });

export function serializeCampaign(c: {
  budget: unknown; spent: unknown; [k: string]: unknown;
}) {
  return { ...c, budget: c.budget == null ? null : Number(c.budget), spent: Number(c.spent) };
}
