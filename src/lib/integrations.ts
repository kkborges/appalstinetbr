import { prisma } from "@/lib/prisma";
import { decryptJson, encryptJson } from "@/lib/secret-box";
import { CONFIG_SCHEMAS, SECRET_NAMES, type IntegrationKey } from "@/lib/integrations-meta";

export interface IntegrationData {
  config: Record<string, unknown>;
  secrets: Record<string, string>;
  updatedAt: Date | null;
}

export async function getIntegration(key: IntegrationKey): Promise<IntegrationData> {
  const row = await prisma.integrationConfig.findUnique({ where: { key } });
  return {
    config: (row?.config as Record<string, unknown>) ?? {},
    secrets: decryptJson<Record<string, string>>(row?.secrets) ?? {},
    updatedAt: row?.updatedAt ?? null,
  };
}

/** Salva campos públicos e aplica o patch de segredos: texto novo substitui, "" mantém, null apaga. */
export async function saveIntegration(
  key: IntegrationKey,
  config: Record<string, unknown>,
  secretsPatch: Record<string, string | null | undefined>,
  userId: string
) {
  const current = await getIntegration(key);
  const secrets = { ...current.secrets };
  for (const name of SECRET_NAMES[key]) {
    const v = secretsPatch[name];
    if (v === null) delete secrets[name];
    else if (typeof v === "string" && v.trim() !== "") secrets[name] = v.trim();
  }
  const parsed = CONFIG_SCHEMAS[key].parse(config);
  const hasSecrets = Object.keys(secrets).length > 0;
  await prisma.integrationConfig.upsert({
    where: { key },
    create: { key, config: parsed as object, secrets: hasSecrets ? encryptJson(secrets) : null, updatedById: userId },
    update: { config: parsed as object, secrets: hasSecrets ? encryptJson(secrets) : null, updatedById: userId },
  });
}

// ---------- Valores efetivos (banco primeiro; variáveis de ambiente como reserva) ----------
export interface SmtpSettings {
  host: string; port: number; secure: boolean; user: string; password: string; fromName: string; fromEmail: string;
}

export async function getSmtp(): Promise<SmtpSettings | null> {
  const d = await getIntegration("smtp");
  const c = d.config as Record<string, any>;
  const host = (c.host as string) || process.env.SMTP_HOST || "";
  if (!host) return null;
  const port = Number(c.port || process.env.SMTP_PORT || 587);
  const user = (c.user as string) || process.env.SMTP_USER || "";
  return {
    host,
    port,
    secure: c.host ? !!c.secure : process.env.SMTP_SECURE === "true" || port === 465,
    user,
    password: d.secrets.password || process.env.SMTP_PASSWORD || "",
    fromName: (c.fromName as string) || process.env.SMTP_FROM_NAME || "",
    fromEmail: (c.fromEmail as string) || process.env.SMTP_FROM || user,
  };
}

export async function getCloudinary(): Promise<{ cloudName: string; uploadPreset: string } | null> {
  const d = await getIntegration("storage");
  const cloudName = ((d.config.cloudName as string) || process.env.CLOUDINARY_CLOUD_NAME || "").trim();
  if (!cloudName) return null;
  return { cloudName, uploadPreset: ((d.config.uploadPreset as string) || process.env.NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET || "marketplace").trim() };
}
