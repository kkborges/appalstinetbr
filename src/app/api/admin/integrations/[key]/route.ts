import { NextResponse } from "next/server";
import { z } from "zod";
import { requireRole } from "@/lib/api-auth";
import { saveIntegration } from "@/lib/integrations";
import { INTEGRATION_KEYS, SECRET_NAMES, type IntegrationKey } from "@/lib/integrations-meta";

const bodySchema = z.object({
  config: z.record(z.string(), z.unknown()).default({}),
  // texto novo = troca; "" = mantém; null = apaga
  secrets: z.record(z.string(), z.union([z.string().max(2000), z.null()])).default({}),
});

export async function PUT(request: Request, { params }: { params: Promise<{ key: string }> }) {
  const guard = await requireRole("ADMIN");
  if (guard.error) return guard.error;
  const { key } = await params;
  if (!(INTEGRATION_KEYS as readonly string[]).includes(key)) return NextResponse.json({ error: "Serviço desconhecido" }, { status: 404 });
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Dados inválidos" }, { status: 400 });
  const unknown = Object.keys(parsed.data.secrets).filter((n) => !SECRET_NAMES[key as IntegrationKey].includes(n));
  if (unknown.length) return NextResponse.json({ error: `Campo secreto desconhecido: ${unknown[0]}` }, { status: 400 });
  try {
    await saveIntegration(key as IntegrationKey, parsed.data.config, parsed.data.secrets, guard.session.user.id);
  } catch (e) {
    if (e instanceof z.ZodError) return NextResponse.json({ error: e.issues[0]?.message ?? "Dados inválidos" }, { status: 400 });
    throw e;
  }
  return NextResponse.json({ ok: true });
}
