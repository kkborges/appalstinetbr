import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireProvider } from "@/lib/api-auth";
import { campaignSchema, serializeCampaign } from "@/lib/campaigns";

export async function GET() {
  const ctx = await requireProvider("read");
  if (ctx.error) return ctx.error;

  const campaigns = await prisma.campaign.findMany({
    where: { providerId: ctx.provider.id },
    orderBy: { createdAt: "desc" },
  });
  return NextResponse.json({
    campaigns: campaigns.map(serializeCampaign),
    canWrite: ctx.memberRole !== "VIEWER",
  });
}

export async function POST(request: Request) {
  const ctx = await requireProvider("write");
  if (ctx.error) return ctx.error;

  const parsed = campaignSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Dados inválidos" }, { status: 400 });
  }
  const d = parsed.data;
  const campaign = await prisma.campaign.create({
    data: {
      providerId: ctx.provider.id,
      name: d.name,
      description: d.description ?? null,
      startDate: new Date(d.startDate),
      endDate: new Date(d.endDate),
      budget: d.budget ?? null,
      targetRadius: d.targetRadius ?? 2,
      isActive: d.isActive ?? true,
    },
  });
  return NextResponse.json({ campaign: serializeCampaign(campaign) }, { status: 201 });
}
