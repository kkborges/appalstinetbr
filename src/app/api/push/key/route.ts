import { NextResponse } from "next/server";
import { requireRole } from "@/lib/api-auth";
import { getVapidPublicKey } from "@/lib/push";

export async function GET() {
  const guard = await requireRole("CLIENT", "PROVIDER", "ADMIN", "FISCAL", "SELLER");
  if (guard.error) return guard.error;
  return NextResponse.json({ publicKey: await getVapidPublicKey() }, { headers: { "Cache-Control": "no-store" } });
}
