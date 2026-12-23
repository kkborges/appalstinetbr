"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Modal, Field } from "@/components/ui/modal";
import { ClientHeader } from "@/components/client-header";
import { useToast } from "@/components/ui/use-toast";
import { api } from "@/lib/api-client";
import { brl, CLIENT_CANCELLABLE, ORDER_STATUS_COLOR, ORDER_STATUS_LABEL, PAYMENT_METHOD_LABEL, type OrderStatus } from "@/lib/orders";
import { Loader2, Package, Star, CheckCircle } from "lucide-react";

interface Order {
  id: string;
  orderNumber: string;
  status: OrderStatus;
  totalAmount: string;
  paymentMethod: keyof typeof PAYMENT_METHOD_LABEL;
  paymentStatus: string;
  createdAt: string;
  trackingCode: string | null;
  providerNotes: string | null;
  deliveryAddress: { street: string; number: string; complement?: string; neighborhood: string; city: string; state: string; zipCode: string };
  provider: { id: string; tradeName: string | null; legalName: string; phone: string; whatsapp: string | null; pixKey?: string | null };
  items: { id: string; quantity: number; unitPrice: string; subtotal: string; product: { name: string } }[];
  review: { id: string; rating: number } | null;
}

function OrdersContent() {
  const { toast } = useToast();
  const sp = useSearchParams();
  const novo = sp.get("novo");
  const paidParam = sp.get("paid");
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [reviewing, setReviewing] = useState<Order | null>(null);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      setOrders((await api<{ orders: Order[] }>("/api/orders")).orders);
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

  // Voltou do Stripe: confere o pagamento (o webhook costuma chegar primeiro; isto é o plano B)
  useEffect(() => {
    if (!paidParam) return;
    (async () => {
      const list = (await api<{ orders: Order[] }>("/api/orders").catch(() => ({ orders: [] as Order[] }))).orders;
      const o = list.find((x) => x.orderNumber === paidParam && x.paymentMethod === "ONLINE");
      if (o && o.paymentStatus !== "COMPLETED") await api(`/api/orders/${o.id}/pay/sync`, { method: "POST" }).catch(() => {});
      await load();
    })();
  }, [paidParam, load]);

  const payNow = async (o: Order) => {
    setBusyId(o.id);
    try {
      const { url } = await api<{ url: string }>(`/api/orders/${o.id}/pay`, { method: "POST" });
      window.location.href = url;
    } catch (err) {
      toast({ title: "Não foi possível abrir o pagamento", description: (err as Error).message, variant: "destructive" });
      setBusyId(null);
    }
  };

  const cancel = async (o: Order) => {
    if (!window.confirm(`Cancelar o pedido ${o.orderNumber}?`)) return;
    setBusyId(o.id);
    try {
      await api(`/api/orders/${o.id}`, { method: "PATCH", body: { status: "CANCELLED" } });
      toast({ title: "Pedido cancelado" });
      await load();
    } catch (err) {
      toast({ title: "Não foi possível cancelar", description: (err as Error).message, variant: "destructive" });
      await load();
    } finally {
      setBusyId(null);
    }
  };

  const sendReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewing) return;
    setSaving(true);
    try {
      await api("/api/reviews", { method: "POST", body: { orderId: reviewing.id, rating, comment: comment || undefined } });
      toast({ title: "Obrigado pela avaliação!" });
      setReviewing(null);
      setComment("");
      setRating(5);
      await load();
    } catch (err) {
      toast({ title: "Não foi possível avaliar", description: (err as Error).message, variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50">
      <ClientHeader />
      <main className="container mx-auto max-w-4xl px-4 py-8">
        <h1 className="mb-6 text-3xl font-bold text-gray-900">Meus pedidos</h1>

        {novo && (
          <div role="status" className="mb-6 flex items-start gap-3 rounded-md border border-green-200 bg-green-50 p-4 text-green-800">
            <CheckCircle className="mt-0.5 h-5 w-5 shrink-0" />
            <div>
              <p className="font-semibold">Pedido {novo} enviado!</p>
              <p className="text-sm">O fornecedor vai confirmar em breve. Você acompanha o andamento por aqui.</p>
            </div>
          </div>
        )}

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
        ) : orders.length === 0 ? (
          <Card>
            <CardContent className="py-16 text-center">
              <Package className="mx-auto mb-3 h-12 w-12 text-gray-300" />
              <p className="mb-4 text-gray-600">Você ainda não fez nenhum pedido.</p>
              <Link href="/marketplace">
                <Button>Buscar fornecedores</Button>
              </Link>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-4">
            {orders.map((o) => (
              <Card key={o.id} data-testid="order-card">
                <CardContent className="p-5">
                  <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold text-gray-900">{o.orderNumber}</p>
                      <p className="text-sm text-gray-500">
                        {new Date(o.createdAt).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" })} ·{" "}
                        <Link href={`/marketplace/provider/${o.provider.id}`} className="text-blue-600 hover:underline">
                          {o.provider.tradeName || o.provider.legalName}
                        </Link>
                      </p>
                    </div>
                    <span className={`rounded-full px-3 py-1 text-xs font-medium ${ORDER_STATUS_COLOR[o.status]}`}>{ORDER_STATUS_LABEL[o.status]}</span>
                  </div>

                  <ul className="mb-3 space-y-1 text-sm">
                    {o.items.map((i) => (
                      <li key={i.id} className="flex justify-between">
                        <span>
                          {i.quantity}× {i.product.name}
                        </span>
                        <span className="text-gray-600">{brl(i.subtotal)}</span>
                      </li>
                    ))}
                  </ul>

                  <div className="mb-3 flex items-center justify-between border-t pt-3">
                    <span className="text-sm text-gray-600">
                      {PAYMENT_METHOD_LABEL[o.paymentMethod]} · {o.paymentStatus === "COMPLETED" ? "pago" : o.paymentStatus === "REFUNDED" ? "estornado" : "pagamento pendente"}
                    </span>
                    <span className="text-lg font-bold">{brl(o.totalAmount)}</span>
                  </div>
                  {o.paymentMethod === "PIX" && o.provider.pixKey && o.paymentStatus !== "COMPLETED" && o.status !== "CANCELLED" && (
                    <p className="mb-3 rounded bg-green-50 p-2 text-sm text-green-900">
                      Chave PIX do fornecedor: <strong className="select-all break-all">{o.provider.pixKey}</strong>
                    </p>
                  )}
                  <p className="mb-3 text-xs text-gray-500">
                    Entrega: {o.deliveryAddress.street}, {o.deliveryAddress.number} — {o.deliveryAddress.neighborhood}, {o.deliveryAddress.city}/{o.deliveryAddress.state}
                    {o.trackingCode && <> · Rastreio: {o.trackingCode}</>}
                  </p>
                  {o.providerNotes && <p className="mb-3 rounded bg-gray-50 p-2 text-sm text-gray-700">Recado do fornecedor: {o.providerNotes}</p>}

                  <div className="flex flex-wrap items-center gap-2">
                    {o.paymentMethod === "ONLINE" && ["PENDING", "PROCESSING", "FAILED"].includes(o.paymentStatus) && o.status !== "CANCELLED" && (
                      <Button size="sm" disabled={busyId === o.id} onClick={() => payNow(o)}>
                        Pagar agora
                      </Button>
                    )}
                    {CLIENT_CANCELLABLE.includes(o.status) && (
                      <Button variant="outline" size="sm" className="text-red-600" disabled={busyId === o.id} onClick={() => cancel(o)}>
                        Cancelar pedido
                      </Button>
                    )}
                    {o.status === "DELIVERED" &&
                      (o.review ? (
                        <span className="inline-flex items-center gap-1 text-sm text-gray-600">
                          Sua avaliação:
                          {Array.from({ length: o.review.rating }).map((_, i) => (
                            <Star key={i} className="h-4 w-4 fill-yellow-400 text-yellow-400" />
                          ))}
                        </span>
                      ) : (
                        <Button size="sm" onClick={() => setReviewing(o)}>
                          <Star className="mr-2 h-4 w-4" />
                          Avaliar pedido
                        </Button>
                      ))}
                    {o.provider.whatsapp && (
                      <a href={`https://wa.me/${o.provider.whatsapp.replace(/\D/g, "")}`} target="_blank" rel="noopener noreferrer">
                        <Button variant="ghost" size="sm">
                          Falar com o fornecedor
                        </Button>
                      </a>
                    )}
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </main>

      <Modal open={!!reviewing} onClose={() => !saving && setReviewing(null)} title={`Avaliar ${reviewing?.provider.tradeName || reviewing?.provider.legalName || ""}`}>
        <form onSubmit={sendReview} className="space-y-4">
          <div role="radiogroup" aria-label="Nota" className="flex gap-1">
            {[1, 2, 3, 4, 5].map((n) => (
              <button key={n} type="button" role="radio" aria-checked={rating === n} aria-label={`${n} estrela${n > 1 ? "s" : ""}`} onClick={() => setRating(n)} className="p-1">
                <Star className={`h-8 w-8 ${n <= rating ? "fill-yellow-400 text-yellow-400" : "text-gray-300"}`} />
              </button>
            ))}
          </div>
          <Field label="Comentário (opcional)">
            <textarea
              maxLength={1000}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              className="min-h-[90px] w-full rounded-md border border-gray-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
              placeholder="Como foi sua experiência?"
            />
          </Field>
          <div className="flex gap-3">
            <Button type="button" variant="outline" className="flex-1" disabled={saving} onClick={() => setReviewing(null)}>
              Cancelar
            </Button>
            <Button type="submit" className="flex-1" disabled={saving}>
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : "Enviar avaliação"}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

export default function OrdersPage() {
  return (
    <Suspense fallback={null}>
      <OrdersContent />
    </Suspense>
  );
}
