"use client";

import { useCallback, useEffect, useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/use-toast";
import { api } from "@/lib/api-client";
import { brl, ORDER_STATUS_COLOR, ORDER_STATUS_LABEL, PAYMENT_METHOD_LABEL, PROVIDER_TRANSITIONS, type OrderStatus } from "@/lib/orders";
import { Loader2, Package, Phone } from "lucide-react";

interface Order {
  id: string;
  orderNumber: string;
  status: OrderStatus;
  totalAmount: string;
  platformFee?: string | null;
  paymentMethod: keyof typeof PAYMENT_METHOD_LABEL;
  paymentStatus: "PENDING" | "COMPLETED" | string;
  createdAt: string;
  clientNotes: string | null;
  deliveryAddress: { street: string; number: string; complement?: string; neighborhood: string; city: string; state: string; zipCode: string };
  client: { name: string; phone: string | null; email: string };
  items: { id: string; quantity: number; unitPrice: string; subtotal: string; product: { name: string } }[];
}

type Filter = "OPEN" | "ALL" | OrderStatus;
const OPEN: OrderStatus[] = ["PENDING", "CONFIRMED", "PREPARING", "READY_FOR_PICKUP", "IN_TRANSIT"];
const NEXT_LABEL: Partial<Record<OrderStatus, string>> = {
  CONFIRMED: "Confirmar pedido",
  PREPARING: "Iniciar preparo",
  READY_FOR_PICKUP: "Marcar pronto",
  IN_TRANSIT: "Saiu para entrega",
  DELIVERED: "Marcar entregue",
};

export default function ProviderOrdersPage() {
  const { toast } = useToast();
  const [orders, setOrders] = useState<Order[]>([]);
  const [canWrite, setCanWrite] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [filter, setFilter] = useState<Filter>("OPEN");
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [o, me] = await Promise.all([api<{ orders: Order[] }>("/api/orders"), api<{ memberRole: string }>("/api/provider/me")]);
      setOrders(o.orders);
      setCanWrite(me.memberRole !== "VIEWER");
      setLoadError("");
    } catch (e) {
      setLoadError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  const patch = async (o: Order, body: Record<string, unknown>, ok: string) => {
    setBusyId(o.id);
    try {
      await api(`/api/orders/${o.id}`, { method: "PATCH", body });
      toast({ title: ok });
    } catch (err) {
      toast({ title: "Não foi possível atualizar", description: (err as Error).message, variant: "destructive" });
    } finally {
      setBusyId(null);
      await load();
    }
  };

  const cancel = (o: Order) => window.confirm(`Cancelar o pedido ${o.orderNumber}? O estoque será devolvido.`) && patch(o, { status: "CANCELLED" }, "Pedido cancelado");

  const filtered = orders.filter((o) => (filter === "ALL" ? true : filter === "OPEN" ? OPEN.includes(o.status) : o.status === filter));
  const openCount = orders.filter((o) => OPEN.includes(o.status)).length;
  const revenue = orders.filter((o) => o.status === "DELIVERED").reduce((s, o) => s + Number(o.totalAmount), 0);

  return (
    <div className="p-8">
      <div className="mb-6">
        <h1 className="text-3xl font-bold text-gray-900">Pedidos</h1>
        <p className="mt-1 text-gray-600">
          {openCount} em andamento · {brl(revenue)} em pedidos entregues
        </p>
      </div>

      {!canWrite && !loading && (
        <div className="mb-4 rounded-md border border-yellow-200 bg-yellow-50 p-3 text-sm text-yellow-800">Seu perfil é somente leitura: você acompanha os pedidos, mas não altera o andamento.</div>
      )}

      <div className="mb-6 flex flex-wrap gap-2">
        {([["OPEN", "Em andamento"], ["ALL", "Todos"], ["DELIVERED", "Entregues"], ["CANCELLED", "Cancelados"]] as [Filter, string][]).map(([k, label]) => (
          <button key={k} onClick={() => setFilter(k)} className={`rounded-full px-4 py-1.5 text-sm font-medium ${filter === k ? "bg-blue-600 text-white" : "bg-white text-gray-700 hover:bg-gray-100"}`}>
            {label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="flex justify-center py-16 text-gray-500">
          <Loader2 className="h-6 w-6 animate-spin" />
        </div>
      ) : loadError ? (
        <Card>
          <CardContent className="py-10 text-center">
            <p className="mb-4 text-red-600">{loadError}</p>
            <Button variant="outline" onClick={load}>
              Tentar novamente
            </Button>
          </CardContent>
        </Card>
      ) : filtered.length === 0 ? (
        <Card>
          <CardContent className="py-16 text-center text-gray-500">
            <Package className="mx-auto mb-3 h-12 w-12 text-gray-300" />
            Nenhum pedido {filter === "OPEN" ? "em andamento" : "nesta categoria"}.
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {filtered.map((o) => {
            const next = PROVIDER_TRANSITIONS[o.status].filter((s) => s !== "CANCELLED");
            const canCancel = PROVIDER_TRANSITIONS[o.status].includes("CANCELLED");
            return (
              <Card key={o.id} data-testid="provider-order">
                <CardContent className="p-5">
                  <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold text-gray-900">{o.orderNumber}</p>
                      <p className="text-sm text-gray-500">{new Date(o.createdAt).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" })}</p>
                    </div>
                    <span className={`rounded-full px-3 py-1 text-xs font-medium ${ORDER_STATUS_COLOR[o.status]}`}>{ORDER_STATUS_LABEL[o.status]}</span>
                  </div>

                  <div className="mb-3 grid gap-4 md:grid-cols-2">
                    <div>
                      <p className="text-sm font-medium text-gray-700">Cliente</p>
                      <p className="text-sm text-gray-900">{o.client.name}</p>
                      {o.client.phone && (
                        <a href={`tel:${o.client.phone}`} className="inline-flex items-center gap-1 text-sm text-blue-600 hover:underline">
                          <Phone className="h-3 w-3" />
                          {o.client.phone}
                        </a>
                      )}
                      <p className="mt-2 text-xs text-gray-500">
                        {o.deliveryAddress.street}, {o.deliveryAddress.number}
                        {o.deliveryAddress.complement ? ` (${o.deliveryAddress.complement})` : ""} — {o.deliveryAddress.neighborhood}, {o.deliveryAddress.city}/{o.deliveryAddress.state} · CEP {o.deliveryAddress.zipCode}
                      </p>
                      {o.clientNotes && <p className="mt-2 rounded bg-yellow-50 p-2 text-sm text-yellow-900">Obs. do cliente: {o.clientNotes}</p>}
                    </div>
                    <ul className="space-y-1 text-sm">
                      {o.items.map((i) => (
                        <li key={i.id} className="flex justify-between">
                          <span>
                            {i.quantity}× {i.product.name}
                          </span>
                          <span className="text-gray-600">{brl(i.subtotal)}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="mb-3 flex items-center justify-between border-t pt-3">
                    <span className="text-sm text-gray-600">
                      {PAYMENT_METHOD_LABEL[o.paymentMethod]} ·{" "}
                      <span className={o.paymentStatus === "COMPLETED" ? "font-medium text-green-700" : ""}>{o.paymentStatus === "COMPLETED" ? "pago" : o.paymentStatus === "REFUNDED" ? "estornado" : o.paymentMethod === "ONLINE" ? "aguardando pagamento online" : "pagamento pendente"}</span>
                    </span>
                    <span className="text-lg font-bold">{brl(o.totalAmount)}</span>
                  </div>
                  {o.paymentMethod === "ONLINE" && o.platformFee != null && Number(o.platformFee) > 0 && (
                    <p className="mb-3 text-xs text-gray-500">
                      Comissão da plataforma: {brl(o.platformFee)} · Você recebe {brl(Number(o.totalAmount) - Number(o.platformFee))} (antes das taxas do Stripe)
                    </p>
                  )}

                  {canWrite && (
                    <div className="flex flex-wrap gap-2">
                      {next.map((s) => (
                        <Button key={s} size="sm" disabled={busyId === o.id} onClick={() => patch(o, { status: s }, ORDER_STATUS_LABEL[s])}>
                          {NEXT_LABEL[s] ?? ORDER_STATUS_LABEL[s]}
                        </Button>
                      ))}
                      {o.status !== "CANCELLED" && o.paymentStatus !== "COMPLETED" && o.paymentStatus !== "REFUNDED" && o.paymentMethod !== "ONLINE" && (
                        <Button size="sm" variant="outline" disabled={busyId === o.id} onClick={() => patch(o, { paymentStatus: "COMPLETED" }, "Pagamento registrado")}>
                          Registrar pagamento recebido
                        </Button>
                      )}
                      {canCancel && (
                        <Button size="sm" variant="outline" className="text-red-600" disabled={busyId === o.id} onClick={() => cancel(o)}>
                          Cancelar pedido
                        </Button>
                      )}
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
