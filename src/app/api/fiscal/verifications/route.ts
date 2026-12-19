import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/api-auth";
import { haversineMeters, MAX_VERIFICATION_DISTANCE_M } from "@/lib/geo";
import { notify, providerUserIds } from "@/lib/notify";

const select = {
  id: true, photo: true, latitude: true, longitude: true, isValid: true, distance: true, notes: true,
  amount: true, paidAt: true, createdAt: true,
  provider: { select: { id: true, tradeName: true, legalName: true, city: true, state: true, isVerified: true } },
  fiscal: { select: { id: true, name: true } },
} as const;

const serialize = <T extends { amount: unknown }>(v: T) => ({ ...v, amount: v.amount == null ? null : Number(v.amount) });

// FISCAL vê as próprias vistorias; ADMIN vê todas
export async function GET() {
  const guard = await requireRole("FISCAL", "ADMIN");
  if (guard.error) return guard.error;
  const { session } = guard;

  const verifications = await prisma.verification.findMany({
    where: session.user.role === "FISCAL" ? { fiscalId: session.user.id } : {},
    orderBy: { createdAt: "desc" },
    select,
  });
  return NextResponse.json({ verifications: verifications.map(serialize), maxDistanceM: MAX_VERIFICATION_DISTANCE_M });
}

const schema = z
  .object({
    providerId: z.string().min(1),
    photo: z.string().url("Foto inválida").refine((u) => /^https?:\/\//i.test(u), "Foto inválida"),
    latitude: z.number().min(-90).max(90),
    longitude: z.number().min(-180).max(180),
    isValid: z.boolean(),
    notes: z.string().trim().max(1000).optional(),
  })
  .refine((v) => v.isValid || (v.notes && v.notes.length >= 5), {
    message: "Informe o motivo da reprovação (mínimo 5 caracteres)",
    path: ["notes"],
  });

// Registrar vistoria em campo (somente FISCAL). A distância é calculada no servidor.
export async function POST(request: Request) {
  const guard = await requireRole("FISCAL");
  if (guard.error) return guard.error;
  const { session } = guard;

  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Dados inválidos" }, { status: 400 });
  }
  const d = parsed.data;

  const provider = await prisma.provider.findFirst({
    where: { id: d.providerId, user: { isActive: true } },
    select: { id: true, latitude: true, longitude: true },
  });
  if (!provider) return NextResponse.json({ error: "Fornecedor não encontrado" }, { status: 404 });

  const distance = Math.round(haversineMeters(d.latitude, d.longitude, provider.latitude, provider.longitude));
  if (d.isValid && distance > MAX_VERIFICATION_DISTANCE_M) {
    return NextResponse.json(
      { error: `Você está a ${distance} m do endereço cadastrado (máximo ${MAX_VERIFICATION_DISTANCE_M} m). Vá até o local para aprovar, ou registre como reprovada.` },
      { status: 400 }
    );
  }

  const verification = await prisma.$transaction(async (tx) => {
    const v = await tx.verification.create({
      data: {
        providerId: provider.id, fiscalId: session.user.id, photo: d.photo,
        latitude: d.latitude, longitude: d.longitude, isValid: d.isValid, distance, notes: d.notes || null,
      },
      select,
    });
    // Aprovada verifica; reprovada revoga uma verificação anterior
    await tx.provider.update({
      where: { id: provider.id },
      data: { isVerified: d.isValid, verificationDate: d.isValid ? new Date() : null },
    });
    return v;
  });
  void notify(
    await providerUserIds(provider.id),
    "system",
    d.isValid ? "Seu negócio foi verificado" : "Verificação do endereço reprovada",
    d.isValid ? "Um agente fiscal confirmou o seu endereço. Seu negócio agora exibe o selo Verificado." : `O fiscal não conseguiu confirmar o endereço.${d.notes ? " Observação: " + d.notes : ""}`,
    "/provider/settings"
  );
  return NextResponse.json({ verification: serialize(verification) }, { status: 201 });
}
