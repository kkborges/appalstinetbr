import { z } from "zod";

export const productSchema = z.object({
  name: z.string().trim().min(3, "Nome deve ter no mínimo 3 caracteres").max(120),
  description: z.string().trim().min(10, "Descrição deve ter no mínimo 10 caracteres").max(2000),
  price: z.number().positive("Preço deve ser positivo").max(1_000_000, "Preço acima do permitido"),
  categoryId: z.string().min(1, "Selecione uma categoria"),
  subcategoryId: z.string().min(1).nullable().optional(),
  images: z
    .array(z.string().url("Imagem inválida").refine((u) => /^https?:\/\//i.test(u), "Imagem inválida"))
    .min(1, "Adicione pelo menos uma imagem")
    .max(10, "No máximo 10 imagens"),
  hasStock: z.boolean().default(false),
  stock: z.number().int("Estoque deve ser inteiro").min(0, "Estoque não pode ser negativo").nullable().optional(),
  isFeatured: z.boolean().default(false),
});

/** Atualização parcial: apenas estes campos podem ser alterados (nunca providerId, slug, id...). */
export const productUpdateSchema = productSchema
  .partial()
  .extend({ isActive: z.boolean().optional() });
