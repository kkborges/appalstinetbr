import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/api-auth";

// Fornecedores para vistoria (FISCAL e ADMIN)
export async function GET() {
  const guard = await requireRole("FISCAL", "ADMIN");
  if (guard.error) return guard.error;

  const providers = await prisma.provider.findMany({
    where: { user: { isActive: true } },
    orderBy: [{ isVerified: "asc" }, { createdAt: "desc" }],
    select: {
      id: true, tradeName: true, legalName: true, document: true,
      street: true, number: true, neighborhood: true, city: true, state: true, zipCode: true,
      latitude: true, longitude: true, isVerified: true, verificationDate: true,
      verifications: { orderBy: { createdAt: "desc" }, take: 1, select: { isValid: true, createdAt: true } },
    },
  });
  return NextResponse.json({ providers });
}
