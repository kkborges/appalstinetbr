import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/api-auth";
import { notify } from "@/lib/notify";
import type { CommissionStatus, Prisma } from "@prisma/client";

const STATUSES = ["PENDING", "APPROVED", "PAID", "CANCELLED"] as const;
const csv = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;

// Lista comissões (filtros: status, sellerId). ?format=csv baixa uma planilha para pagamento.
export async function GET(request: Request) {
  const guard = await requireRole("ADMIN");
  if (guard.error) return guard.error;
  const url = new URL(request.url);
  const status = url.searchParams.get("status");
  const sellerId = url.searchParams.get("sellerId");
  const where: Prisma.CommissionWhereInput = {
    ...(status && (STATUSES as readonly string[]).includes(status) ? { status: status as CommissionStatus } : {}),
    ...(sellerId ? { sellerId } : {}),
  };
  const rows = await prisma.commission.findMany({
    where,
    orderBy: { createdAt: "desc" },
    take: 1000,
    include: {
      seller: { select: { name: true, sellerProfile: { select: { code: true, pixKey: true } } } },
      provider: { select: { id: true, tradeName: true, legalName: true } },
    },
  });
  const list = rows.map((c) => ({
    id: c.id, type: c.type, status: c.status, amount: Number(c.amount), baseAmount: c.baseAmount == null ? null : Number(c.baseAmount),
    percent: c.percent == null ? null : Number(c.percent), note: c.note, createdAt: c.createdAt, approvedAt: c.approvedAt, paidAt: c.paidAt,
    seller: { id: c.sellerId, name: c.seller.name, code: c.seller.sellerProfile?.code ?? "", pixKey: c.seller.sellerProfile?.pixKey ?? null },
    provider: { id: c.provider.id, name: c.provider.tradeName || c.provider.legalName },
  }));
  if (url.searchParams.get("format") === "csv") {
    const head = ["Data", "Vendedor", "Código", "PIX", "Fornecedor", "Tipo", "Base (R$)", "%", "Comissão (R$)", "Situação", "Observação"];
    const lines = list.map((c) => [
      new Date(c.createdAt).toLocaleDateString("pt-BR"), c.seller.name, c.seller.code, c.seller.pixKey ?? "", c.provider.name,
      c.type === "ACTIVATION" ? "Ativação" : "Mensalidade", c.baseAmount?.toFixed(2).replace(".", ",") ?? "", c.percent ?? "",
      c.amount.toFixed(2).replace(".", ","), c.status, c.note ?? "",
    ].map(csv).join(";"));
    return new NextResponse("\uFEFF" + [head.map(csv).join(";"), ...lines].join("\r\n"), {
      headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="comissoes.csv"' },
    });
  }
  return NextResponse.json({ commissions: list }, { headers: { "Cache-Control": "no-store" } });
}

const patchSchema = z.object({ ids: z.array(z.string()).min(1).max(200), status: z.enum(["APPROVED", "PAID", "CANCELLED"]), note: z.string().trim().max(300).optional() });
const FROM: Record<string, CommissionStatus[]> = { APPROVED: ["PENDING"], PAID: ["APPROVED"], CANCELLED: ["PENDING", "APPROVED"] };

// Conferir (APPROVED), pagar (PAID) ou cancelar comissões em lote — só as transições válidas
export async function PATCH(request: Request) {
  const guard = await requireRole("ADMIN");
  if (guard.error) return guard.error;
  const parsed = patchSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Dados inválidos" }, { status: 400 });
  const { ids, status, note } = parsed.data;
  const now = new Date();
  const rows = await prisma.commission.findMany({ where: { id: { in: ids }, status: { in: FROM[status] } }, select: { id: true, sellerId: true, amount: true } });
  if (rows.length === 0) return NextResponse.json({ error: "Nenhuma comissão está na situação certa para esta ação." }, { status: 409 });
  await prisma.commission.updateMany({
    where: { id: { in: rows.map((r) => r.id) }, status: { in: FROM[status] } },
    data: { status, ...(status === "APPROVED" && { approvedAt: now }), ...(status === "PAID" && { paidAt: now }), ...(note && { note }) },
  });
  if (status === "PAID") {
    const bySeller = new Map<string, number>();
    for (const r of rows) bySeller.set(r.sellerId, (bySeller.get(r.sellerId) ?? 0) + Number(r.amount));
    for (const [sid, total] of bySeller) void notify([sid], "system", "Comissão paga", `Pagamos R$ ${total.toFixed(2).replace(".", ",")} das suas comissões.`, "/seller/dashboard");
  }
  return NextResponse.json({ updated: rows.length, skipped: ids.length - rows.length });
}
