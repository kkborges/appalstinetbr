// Metadados dos avisos (seguro para importar no navegador)
export type NotifyCategory = "orders" | "reviews" | "system";
/** Preferências: as 3 categorias + canal de e-mail */
export const NOTIFY_CATEGORIES: { key: NotifyCategory; label: string; hint: string }[] = [
  { key: "orders", label: "Pedidos", hint: "Novos pedidos, mudanças de status e cancelamentos" },
  { key: "reviews", label: "Avaliações", hint: "Quando um cliente avalia o seu negócio" },
  { key: "system", label: "Avisos do sistema", hint: "Verificação do endereço e outros avisos da plataforma" },
];

export type NotifyPrefs = Record<NotifyCategory | "email" | "push", boolean>;
export const DEFAULT_PREFS: NotifyPrefs = { orders: true, reviews: true, system: true, email: true, push: true };

