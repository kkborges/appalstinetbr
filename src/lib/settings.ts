import { prisma } from "@/lib/prisma";
import { DEFAULT_SETTINGS, settingsSchema, type Settings } from "@/lib/settings-defaults";

export { DEFAULT_SETTINGS, settingsSchema };
export type { Settings };

/** Todas as configurações são lidas e OBEDECIDAS pelo sistema (nada decorativo). */
export async function getSettings(): Promise<Settings> {
  const rows = await prisma.systemSetting.findMany();
  const stored = Object.fromEntries(rows.map((r) => [r.key, r.value]));
  const merged = { ...DEFAULT_SETTINGS, ...stored };
  // Valor inválido gravado por engano nunca derruba o sistema: volta ao padrão daquela chave
  const out = { ...DEFAULT_SETTINGS };
  for (const key of Object.keys(DEFAULT_SETTINGS) as (keyof Settings)[]) {
    const field = settingsSchema.shape[key].safeParse(merged[key]);
    if (field.success) (out as Record<string, unknown>)[key] = field.data;
  }
  return out;
}
