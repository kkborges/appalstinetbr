import { z } from "zod";

/** Definição dos serviços configuráveis (usada no servidor e na tela do admin). `secret: true` = nunca volta ao navegador. */
export type FieldDef = {
  name: string;
  label: string;
  type: "text" | "number" | "boolean" | "select" | "password";
  secret?: boolean;
  placeholder?: string;
  hint?: string;
  options?: { value: string; label: string }[];
};
export type ServiceDef = { key: IntegrationKey; title: string; description: string; fields: FieldDef[] };

export const INTEGRATION_KEYS = ["smtp", "payment", "storage", "oauth"] as const;
export type IntegrationKey = (typeof INTEGRATION_KEYS)[number];

export const SERVICES: ServiceDef[] = [
  {
    key: "smtp",
    title: "E-mail (SMTP)",
    description: "Usado na recuperação de senha e nos avisos por e-mail. Use o servidor de e-mail do seu domínio.",
    fields: [
      { name: "host", label: "Servidor SMTP", type: "text", placeholder: "smtp.seudominio.com.br" },
      { name: "port", label: "Porta", type: "number", placeholder: "587", hint: "587 (STARTTLS) ou 465 (SSL)" },
      { name: "secure", label: "Conexão segura direta (SSL, porta 465)", type: "boolean" },
      { name: "user", label: "Usuário", type: "text", placeholder: "contato@seudominio.com.br" },
      { name: "password", label: "Senha", type: "password", secret: true },
      { name: "fromName", label: "Nome do remetente", type: "text", placeholder: "Meu Marketplace" },
      { name: "fromEmail", label: "E-mail do remetente", type: "text", placeholder: "contato@seudominio.com.br" },
    ],
  },
  {
    key: "payment",
    title: "Gateway de pagamento",
    description: "Pagamento online com o Stripe (cartão e PIX, conforme habilitado na sua conta). Com a chave secreta salva, a opção \"Pagar online\" fica disponível para os fornecedores que a ativarem.",
    fields: [
      {
        name: "provider",
        label: "Provedor",
        type: "select",
        options: [
          { value: "none", label: "Nenhum (pagamento direto com o fornecedor)" },
          { value: "stripe", label: "Stripe" },
        ],
      },
      {
        name: "mode",
        label: "Ambiente",
        type: "select",
        options: [
          { value: "sandbox", label: "Teste (sandbox)" },
          { value: "production", label: "Produção" },
        ],
      },
      { name: "feePercent", label: "Comissão da plataforma (%)", type: "number", placeholder: "0", hint: "Percentual retido de cada pagamento online (0 a 50). Os fornecedores veem este valor." },
      { name: "publicKey", label: "Chave publicável (pk_…)", type: "text", placeholder: "pk_test_… ou pk_live_…" },
      { name: "accessToken", label: "Chave secreta (sk_… ou rk_…)", type: "password", secret: true, hint: "Stripe › Desenvolvedores › Chaves de API" },
      { name: "webhookSecret", label: "Segredo de assinatura do webhook (whsec_…)", type: "password", secret: true, hint: "Obrigatório para confirmar pagamentos automaticamente" },
    ],
  },
  {
    key: "oauth",
    title: "Login social (Google e Facebook)",
    description: "Permite entrar com a conta Google ou Facebook. Só clientes e fiscais podem usar; administradores e fornecedores entram com e-mail e senha. O Instagram não oferece login para este tipo de app.",
    fields: [
      { name: "googleClientId", label: "Google — ID do cliente", type: "text", placeholder: "…apps.googleusercontent.com" },
      { name: "googleClientSecret", label: "Google — segredo do cliente", type: "password", secret: true },
      { name: "facebookClientId", label: "Facebook — ID do app", type: "text", placeholder: "1234567890" },
      { name: "facebookClientSecret", label: "Facebook — chave secreta do app", type: "password", secret: true },
    ],
  },
  {
    key: "storage",
    title: "Armazenamento de imagens (Cloudinary)",
    description: "Opcional. Sem isto, as imagens ficam no disco do servidor. Com isto, vão para o Cloudinary.",
    fields: [
      { name: "cloudName", label: "Cloud name", type: "text", placeholder: "meu-cloud" },
      { name: "uploadPreset", label: "Upload preset (unsigned)", type: "text", placeholder: "marketplace" },
      { name: "apiKey", label: "API key (opcional)", type: "text" },
      { name: "apiSecret", label: "API secret (opcional)", type: "password", secret: true },
    ],
  },
];

const str = (max = 200) => z.string().trim().max(max);
const optStr = (max = 200) => z.preprocess((v) => (v === null || v === undefined ? "" : v), str(max));

export const CONFIG_SCHEMAS = {
  smtp: z.object({
    host: optStr(255).refine((v) => v === "" || /^[a-zA-Z0-9.-]+$/.test(v), "Servidor inválido"),
    port: z.preprocess((v) => (v === "" || v == null ? undefined : Number(v)), z.number().int().min(1).max(65535).optional()),
    secure: z.preprocess((v) => v === true || v === "true", z.boolean()),
    user: optStr(255),
    fromName: optStr(100),
    fromEmail: optStr(255).refine((v) => v === "" || z.string().email().safeParse(v).success, "E-mail do remetente inválido"),
  }),
  payment: z.object({
    provider: z.enum(["none", "stripe"]).default("none"),
    mode: z.enum(["sandbox", "production"]).default("sandbox"),
    publicKey: optStr(300),
    feePercent: z.preprocess((v) => (v === "" || v == null ? 0 : Number(v)), z.number().min(0, "Comissão não pode ser negativa").max(50, "Comissão máxima: 50%")),
  }),
  oauth: z.object({
    googleClientId: optStr(200),
    facebookClientId: optStr(100).refine((v) => v === "" || /^\d+$/.test(v), "O ID do app do Facebook é só números"),
  }),
  storage: z.object({
    cloudName: optStr(100).refine((v) => v === "" || /^[a-zA-Z0-9_-]+$/.test(v), "Cloud name inválido"),
    uploadPreset: optStr(100),
    apiKey: optStr(100),
  }),
} as const;

export const SECRET_NAMES: Record<IntegrationKey, string[]> = {
  smtp: ["password"],
  payment: ["accessToken", "webhookSecret"],
  storage: ["apiSecret"],
  oauth: ["googleClientSecret", "facebookClientSecret"],
};
