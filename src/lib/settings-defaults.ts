import { z } from "zod";

/** Schema e padrões das configurações (sem dependência de servidor: usado também no cliente). */
export const settingsSchema = z.object({
  siteName: z.string().trim().min(2, "Nome do site deve ter no mínimo 2 caracteres").max(60),
  supportEmail: z.union([z.string().email("Email de suporte inválido"), z.literal("")]),
  supportPhone: z.string().trim().max(30),
  launchCity: z.string().trim().max(60),
  launchNeighborhood: z.string().trim().max(60),
  allowRegistration: z.boolean(),
  ordersEnabled: z.boolean(),
  sellerCommissionPercent: z.number().min(0, "Mínimo 0%").max(50, "Máximo 50%"),
  sellerCommissionMonths: z.number().int("Use meses inteiros").min(0).max(36, "Máximo 36 meses"),
  sellerActivationBounty: z.number().min(0, "Não pode ser negativo").max(10000),
  sellerActivationProducts: z.number().int("Use um número inteiro").min(1, "Mínimo 1").max(50),
  trialDays: z.number().int("Informe um número inteiro de dias").min(0, "Mínimo: 0 (sem teste)").max(365, "Máximo: 365 dias"),
  trialPlanSlug: z.string().trim().min(1).max(40),
  trialCommissionFreeDays: z.number().int("Use dias inteiros").min(0, "Mínimo 0").max(365),
  trialCommissionPercent: z.number().min(0, "Mínimo 0%").max(50, "Máximo 50%"),
  defaultSearchRadiusKm: z.number().int("O raio deve ser um número inteiro").min(1, "Raio mínimo: 1 km").max(50, "Raio máximo: 50 km"),
});

export type Settings = z.infer<typeof settingsSchema>;

export const DEFAULT_SETTINGS: Settings = {
  siteName: "SOServices Marketplace",
  supportEmail: "",
  supportPhone: "",
  launchCity: "Curitiba",
  launchNeighborhood: "Pinheirinho",
  allowRegistration: true,
  ordersEnabled: true,
  sellerCommissionPercent: 15,
  sellerCommissionMonths: 6,
  sellerActivationBounty: 30,
  sellerActivationProducts: 3,
  trialDays: 60,
  trialPlanSlug: "professional",
  trialCommissionFreeDays: 30,
  trialCommissionPercent: 2.5,
  defaultSearchRadiusKm: 2,
};
