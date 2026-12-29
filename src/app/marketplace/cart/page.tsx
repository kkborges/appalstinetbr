// src/app/marketplace/cart/page.tsx
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/ui/modal";
import { ClientHeader } from "@/components/client-header";
import { useToast } from "@/components/ui/use-toast";
import { useCartStore } from "@/lib/cart-store";
import { useSiteSettings } from "@/lib/use-site-settings";
import { api } from "@/lib/api-client";
import { brl, PAYMENT_METHOD_LABEL } from "@/lib/orders";
import { Minus, Plus, Trash2, Loader2, ShoppingCart, AlertTriangle } from "lucide-react";
import { AddressFields } from "@/components/account/address-fields";
import { formatAddress, type SavedAddress } from "@/lib/address";

interface PublicProduct {
  id: string;
  price: number;
  hasStock: boolean;
  stock: number | null;
}

const emptyAddress = { street: "", number: "", complement: "", neighborhood: "", city: "", state: "", zipCode: "" };

export default function CartPage() {
  const router = useRouter();
  const { data: session, status } = useSession();
  const { toast } = useToast();
  const items = useCartStore((s) => s.items);
  const updateQuantity = useCartStore((s) => s.updateQuantity);
  const removeItem = useCartStore((s) => s.removeItem);
  const clearCart = useCartStore((s) => s.clearCart);

  const site = useSiteSettings();
  const [mounted, setMounted] = useState(false);
  const [unavailable, setUnavailable] = useState<Record<string, string>>({});
  const [notices, setNotices] = useState<string[]>([]);
  const [checking, setChecking] = useState(false);
  const [address, setAddress] = useState(emptyAddress);
  const [payment, setPayment] = useState<keyof typeof PAYMENT_METHOD_LABEL>("CASH_ON_DELIVERY");
  const [notes, setNotes] = useState("");
  const [accepted, setAccepted] = useState<(keyof typeof PAYMENT_METHOD_LABEL)[] | null>(null);
  const [submitting, setSubmitting] = useState(false);
  // Endereços salvos em "Minha conta": o padrão já vem escolhido; "new" = digitar outro
  const [saved, setSaved] = useState<SavedAddress[]>([]);
  const [chosen, setChosen] = useState<string>("new");
  const [saveNew, setSaveNew] = useState(true);

  useEffect(() => setMounted(true), []);

  const isClient = session?.user?.role === "CLIENT";
  useEffect(() => {
    if (!isClient) return;
    let cancelled = false;
    api<{ addresses: SavedAddress[] }>("/api/account/addresses")
      .then(({ addresses }) => {
        if (cancelled) return;
        setSaved(addresses);
        const def = addresses.find((a) => a.isDefault) ?? addresses[0];
        if (def) choose(def.id, addresses);
      })
      .catch(() => {}); // sem endereços salvos, o cliente digita como antes
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isClient]);

  function choose(id: string, list: SavedAddress[] = saved) {
    setChosen(id);
    const a = list.find((x) => x.id === id);
    setAddress(
      a
        ? { street: a.street, number: a.number, complement: a.complement ?? "", neighborhood: a.neighborhood, city: a.city, state: a.state, zipCode: a.zipCode }
        : emptyAddress
    );
  }

  const providerId = items[0]?.providerId;

  // Reconcilia o carrinho com o banco: preço atual e disponibilidade (o servidor também revalida ao pedir)
  useEffect(() => {
    if (!mounted || !providerId) return;
    let cancelled = false;
    (async () => {
      setChecking(true);
      try {
        const { provider } = await api<{ provider: { products: PublicProduct[]; acceptedPayments?: (keyof typeof PAYMENT_METHOD_LABEL)[] } }>(`/api/providers/${providerId}`);
        if (cancelled) return;
        const acc = provider.acceptedPayments?.length ? provider.acceptedPayments : null;
        setAccepted(acc);
        if (acc) setPayment((cur) => (acc.includes(cur) ? cur : acc[0]));
        const byId = new Map(provider.products.map((p) => [p.id, p]));
        const msgs: string[] = [];
        const gone: Record<string, string> = {};
        for (const it of useCartStore.getState().items) {
          const fresh = byId.get(it.productId);
          if (!fresh) {
            gone[it.productId] = "Indisponível";
            continue;
          }
          if (fresh.hasStock && (fresh.stock ?? 0) < it.quantity) {
            if ((fresh.stock ?? 0) <= 0) gone[it.productId] = "Esgotado";
            else {
              updateQuantity(it.productId, fresh.stock ?? 1);
              msgs.push(`A quantidade de "${it.name}" foi ajustada para ${fresh.stock} (estoque disponível).`);
            }
          }
          if (Math.abs(fresh.price - it.price) > 0.001) {
            useCartStore.setState((st) => ({ items: st.items.map((i) => (i.productId === it.productId ? { ...i, price: fresh.price } : i)) }));
            msgs.push(`O preço de "${it.name}" mudou para ${brl(fresh.price)}.`);
          }
        }
        setUnavailable(gone);
        setNotices(msgs);
      } catch {
        if (!cancelled) setNotices(["Não foi possível conferir preços e disponibilidade agora. O valor final é sempre confirmado ao finalizar."]);
      } finally {
        if (!cancelled) setChecking(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [mounted, providerId, updateQuantity]);

  const total = items.reduce((s, i) => s + i.price * i.quantity, 0);
  const hasBlocked = items.some((i) => unavailable[i.productId]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (hasBlocked) {
      toast({ title: "Há itens indisponíveis", description: "Remova-os do carrinho para continuar.", variant: "destructive" });
      return;
    }
    setSubmitting(true);
    try {
      const { order } = await api<{ order: { id: string; orderNumber: string } }>("/api/orders", {
        method: "POST",
        body: {
          providerId,
          items: items.map((i) => ({ productId: i.productId, quantity: i.quantity })),
          paymentMethod: payment,
          deliveryAddress: { ...address, state: address.state.toUpperCase(), complement: address.complement || undefined },
          clientNotes: notes || undefined,
        },
      });
      clearCart();
      // Guarda o endereço digitado em "Minha conta" (não impede o pedido se falhar; o servidor não duplica endereço igual)
      if (chosen === "new" && saveNew) {
        await api("/api/account/addresses", { method: "POST", body: { ...address, label: "" } }).catch(() => {});
      }
      if (payment === "ONLINE") {
        try {
          const { url } = await api<{ url: string }>(`/api/orders/${order.id}/pay`, { method: "POST" });
          window.location.href = url; // página segura de pagamento do Stripe
          return;
        } catch (err) {
          toast({ title: "Pedido criado, mas o pagamento não abriu", description: `${(err as Error).message} Você pode pagar em "Meus pedidos".`, variant: "destructive" });
        }
      }
      router.push(`/marketplace/orders?novo=${encodeURIComponent(order.orderNumber)}`);
    } catch (err) {
      toast({ title: "Não foi possível finalizar o pedido", description: (err as Error).message, variant: "destructive" });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50">
      <ClientHeader />
      <main className="container mx-auto px-4 py-8">
        <h1 className="mb-6 text-3xl font-bold text-gray-900">Carrinho</h1>

        {!mounted ? (
          <div className="flex justify-center py-16 text-gray-500">
            <Loader2 className="h-6 w-6 animate-spin" />
          </div>
        ) : items.length === 0 ? (
          <Card>
            <CardContent className="py-16 text-center">
              <ShoppingCart className="mx-auto mb-3 h-12 w-12 text-gray-300" />
              <p className="mb-4 text-gray-600">Seu carrinho está vazio.</p>
              <Link href="/marketplace">
                <Button>Buscar fornecedores</Button>
              </Link>
            </CardContent>
          </Card>
        ) : (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <div className="space-y-4 lg:col-span-2">
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg">
                    Itens de{" "}
                    <Link href={`/marketplace/provider/${providerId}`} className="text-blue-600 hover:underline">
                      {items[0].providerName}
                    </Link>
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  {notices.map((n) => (
                    <div key={n} className="mb-3 flex items-start gap-2 rounded-md border border-yellow-200 bg-yellow-50 p-3 text-sm text-yellow-800">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                      {n}
                    </div>
                  ))}
                  <ul className="divide-y">
                    {items.map((i) => (
                      <li key={i.productId} className="flex items-center gap-4 py-4" data-testid="cart-item">
                        <div className="min-w-0 flex-1">
                          <p className="font-medium text-gray-900">{i.name}</p>
                          <p className="text-sm text-gray-500">{brl(i.price)} cada</p>
                          {unavailable[i.productId] && <p className="text-sm font-medium text-red-600">{unavailable[i.productId]} — remova para continuar</p>}
                        </div>
                        <div className="flex items-center rounded-md border">
                          <button className="p-2 hover:bg-gray-100 disabled:opacity-40" aria-label={`Diminuir ${i.name}`} disabled={i.quantity <= 1} onClick={() => updateQuantity(i.productId, i.quantity - 1)}>
                            <Minus className="h-4 w-4" />
                          </button>
                          <span className="w-8 text-center text-sm">{i.quantity}</span>
                          <button className="p-2 hover:bg-gray-100 disabled:opacity-40" aria-label={`Aumentar ${i.name}`} disabled={i.quantity >= 99} onClick={() => updateQuantity(i.productId, i.quantity + 1)}>
                            <Plus className="h-4 w-4" />
                          </button>
                        </div>
                        <div className="w-24 text-right font-semibold">{brl(i.price * i.quantity)}</div>
                        <button className="rounded p-2 text-red-600 hover:bg-red-50" aria-label={`Remover ${i.name}`} onClick={() => removeItem(i.productId)}>
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </li>
                    ))}
                  </ul>
                  <div className="mt-4 flex items-center justify-between border-t pt-4">
                    <button className="text-sm text-gray-500 hover:text-red-600" onClick={() => window.confirm("Esvaziar o carrinho?") && clearCart()}>
                      Esvaziar carrinho
                    </button>
                    <div className="text-xl font-bold" data-testid="cart-total">
                      Total: {brl(total)}
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>

            <div>
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg">Finalizar pedido</CardTitle>
                </CardHeader>
                <CardContent>
                  {status === "loading" ? (
                    <div className="flex justify-center py-6 text-gray-500">
                      <Loader2 className="h-5 w-5 animate-spin" />
                    </div>
                  ) : !session ? (
                    <div className="space-y-3 text-center">
                      <p className="text-sm text-gray-600">Entre na sua conta para finalizar. Seu carrinho será mantido.</p>
                      <Link href="/auth/login?redirect=/marketplace/cart">
                        <Button className="w-full">Entrar</Button>
                      </Link>
                      <Link href="/auth/register">
                        <Button variant="outline" className="w-full">
                          Criar conta
                        </Button>
                      </Link>
                    </div>
                  ) : session.user.role !== "CLIENT" ? (
                    <p className="text-sm text-gray-600">Somente contas de cliente podem fazer pedidos. Você está logado como {session.user.role === "PROVIDER" ? "fornecedor" : "administrador"}.</p>
                  ) : (
                    <form onSubmit={submit} className="space-y-3">
                      <p className="text-sm font-medium text-gray-700">Endereço de entrega</p>
                      {saved.length > 0 && (
                        <Field label="Entregar em">
                          <select value={chosen} onChange={(e) => choose(e.target.value)} className="w-full rounded-md border border-gray-300 px-3 py-2">
                            {saved.map((a) => (
                              <option key={a.id} value={a.id}>
                                {(a.label ? `${a.label}: ` : "") + formatAddress(a)}
                              </option>
                            ))}
                            <option value="new">Outro endereço</option>
                          </select>
                        </Field>
                      )}
                      {chosen === "new" ? (
                        <>
                          <AddressFields value={address} onChange={setAddress} />
                          <label className="flex items-center gap-2 text-sm text-gray-700">
                            <input type="checkbox" checked={saveNew} onChange={(e) => setSaveNew(e.target.checked)} />
                            Salvar este endereço na minha conta
                          </label>
                        </>
                      ) : (
                        <p className="text-xs text-gray-500">
                          CEP {address.zipCode}.{" "}
                          <Link href="/marketplace/account?aba=enderecos" className="text-blue-600 hover:underline">
                            Gerenciar endereços
                          </Link>
                        </p>
                      )}
                      <Field label="Forma de pagamento" hint="O pagamento é feito diretamente ao fornecedor, na entrega ou retirada.">
                        <select value={payment} onChange={(e) => setPayment(e.target.value as keyof typeof PAYMENT_METHOD_LABEL)} className="w-full rounded-md border border-gray-300 px-3 py-2">
                          {Object.entries(PAYMENT_METHOD_LABEL).filter(([k]) => (accepted ? (accepted as string[]).includes(k) : k !== "ONLINE")).map(([k, v]) => (
                            <option key={k} value={k}>
                              {v}
                            </option>
                          ))}
                        </select>
                      </Field>
                      <Field label="Observações (opcional)">
                        <Input maxLength={500} value={notes} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setNotes(e.target.value)} placeholder="Ex: sem cebola, portão azul" />
                      </Field>
                      <div className="flex items-center justify-between border-t pt-3 text-lg font-bold">
                        <span>Total</span>
                        <span>{brl(total)}</span>
                      </div>
                      {!site.ordersEnabled && (
                        <p role="alert" className="rounded-md border border-yellow-200 bg-yellow-50 p-3 text-sm text-yellow-800">
                          Novos pedidos estão temporariamente pausados. Seu carrinho fica salvo.
                        </p>
                      )}
                      <Button type="submit" className="w-full" disabled={submitting || checking || hasBlocked || !site.ordersEnabled}>
                        {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : "Confirmar pedido"}
                      </Button>
                    </form>
                  )}
                </CardContent>
              </Card>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
