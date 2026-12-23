import { prisma } from "@/lib/prisma";
import { notify, providerUserIds } from "@/lib/notify";

/** Confirma o pagamento online de um pedido (idempotente). Confere valor e moeda antes de aceitar. */
export async function markOrderPaid(
  orderId: string,
  session: { id: string; amount_total: number | null; currency: string | null }
): Promise<"paid" | "already" | "mismatch" | "notfound" | "cancelled"> {
  const order = await prisma.order.findUnique({ where: { id: orderId } });
  if (!order || order.paymentMethod !== "ONLINE") return "notfound";
  if (order.paymentStatus === "COMPLETED" || order.paymentStatus === "REFUNDED") return "already";
  if (order.paymentId !== session.id) return "mismatch";
  if (order.status === "CANCELLED") return "cancelled"; // pago depois de cancelado: o chamador estorna
  const expected = Math.round(Number(order.totalAmount) * 100);
  if (session.amount_total !== expected || (session.currency ?? "").toLowerCase() !== "brl") return "mismatch";
  const r = await prisma.order.updateMany({
    where: { id: order.id, paymentStatus: { in: ["PENDING", "PROCESSING", "FAILED"] } },
    data: { paymentStatus: "COMPLETED" },
  });
  if (r.count === 0) return "already";
  void notify(await providerUserIds(order.providerId), "orders", "Pagamento online confirmado", `O pedido ${order.orderNumber} foi pago.`, "/provider/orders");
  void notify([order.clientId], "orders", "Pagamento confirmado", `Recebemos o pagamento do pedido ${order.orderNumber}.`, "/marketplace/orders");
  return "paid";
}
