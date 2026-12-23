"use client";

import { use, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ClientHeader } from "@/components/client-header";
import { useToast } from "@/components/ui/use-toast";
import { useCartStore } from "@/lib/cart-store";
import { api } from "@/lib/api-client";
import { brl } from "@/lib/orders";
import { Star, MapPin, Phone, MessageCircle, BadgeCheck, Loader2, Minus, Plus, ShoppingCart, ImageOff } from "lucide-react";

interface Product {
  id: string;
  name: string;
  description: string;
  price: number;
  images: string[];
  hasStock: boolean;
  stock: number | null;
  isFeatured: boolean;
  category: { id: string; name: string } | null;
}
interface ProviderPublic {
  id: string;
  tradeName: string | null;
  legalName: string;
  description: string | null;
  street: string;
  number: string;
  neighborhood: string;
  city: string;
  state: string;
  phone: string;
  whatsapp: string | null;
  website: string | null;
  isVerified: boolean;
  canOrder?: boolean;
  avgRating: number;
  reviewsCount: number;
  categories: { category: { id: string; name: string; icon: string | null } }[];
  products: Product[];
}
interface Review {
  id: string;
  rating: number;
  comment: string | null;
  createdAt: string;
  client: { name: string };
}

function Stars({ value }: { value: number }) {
  return (
    <span className="inline-flex" aria-label={`${value} de 5 estrelas`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star key={n} className={`h-4 w-4 ${n <= Math.round(value) ? "fill-yellow-400 text-yellow-400" : "text-gray-300"}`} />
      ))}
    </span>
  );
}

export default function ProviderPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { toast } = useToast();
  const items = useCartStore((s) => s.items);
  const addItem = useCartStore((s) => s.addItem);
  const clearCart = useCartStore((s) => s.clearCart);

  const [provider, setProvider] = useState<ProviderPublic | null>(null);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [qty, setQty] = useState<Record<string, number>>({});
  const [mounted, setMounted] = useState(false);

  useEffect(() => setMounted(true), []);

  const load = useCallback(async () => {
    try {
      const [p, r] = await Promise.all([
        api<{ provider: ProviderPublic }>(`/api/providers/${id}`),
        api<{ reviews: Review[] }>(`/api/reviews?providerId=${id}`),
      ]);
      setProvider(p.provider);
      setReviews(r.reviews);
      setError("");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [id]);
  useEffect(() => {
    load();
  }, [load]);

  // Registra a visualização (1× por sessão do navegador) e cliques de contato
  const track = useCallback(
    (type: "VIEW" | "CALL" | "WHATSAPP") => {
      fetch(`/api/providers/${id}/interactions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type }),
        keepalive: true,
      }).catch(() => {});
    },
    [id]
  );
  useEffect(() => {
    try {
      const key = `viewed:${id}`;
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, "1");
    } catch {
      /* sem sessionStorage: registra mesmo assim */
    }
    track("VIEW");
  }, [id, track]);

  const add = (product: Product) => {
    if (!provider) return;
    const quantity = qty[product.id] ?? 1;
    // O carrinho é de um único fornecedor
    if (items.length > 0 && items[0].providerId !== provider.id) {
      if (!window.confirm("Seu carrinho tem itens de outro fornecedor. Esvaziar o carrinho e começar um novo com este fornecedor?")) return;
      clearCart();
    }
    addItem({
      productId: product.id,
      name: product.name,
      price: product.price,
      quantity,
      image: product.images?.[0],
      providerId: provider.id,
      providerName: provider.tradeName || provider.legalName,
    });
    toast({ title: "Adicionado ao carrinho", description: `${quantity}× ${product.name}` });
    setQty((q) => ({ ...q, [product.id]: 1 }));
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50">
        <ClientHeader />
        <div className="flex justify-center py-24 text-gray-500">
          <Loader2 className="h-8 w-8 animate-spin" />
        </div>
      </div>
    );
  }
  if (error || !provider) {
    return (
      <div className="min-h-screen bg-gray-50">
        <ClientHeader />
        <div className="container mx-auto px-4 py-16 text-center">
          <p className="mb-4 text-lg text-gray-700">{error || "Fornecedor não encontrado"}</p>
          <Link href="/marketplace">
            <Button>Voltar à busca</Button>
          </Link>
        </div>
      </div>
    );
  }

  const name = provider.tradeName || provider.legalName;
  const cartHere = mounted ? items.filter((i) => i.providerId === provider.id).reduce((n, i) => n + i.quantity, 0) : 0;

  return (
    <div className="min-h-screen bg-gray-50">
      <ClientHeader />
      <main className="container mx-auto px-4 py-8">
        <Link href="/marketplace" className="mb-4 inline-block text-sm text-blue-600 hover:underline">
          ← Voltar à busca
        </Link>

        <Card className="mb-8">
          <CardContent className="p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <h1 className="flex items-center gap-2 text-3xl font-bold text-gray-900">
                  {name}
                  {provider.isVerified && (
                    <span title="Fornecedor verificado" className="inline-flex items-center gap-1 rounded-full bg-green-100 px-2 py-0.5 text-xs font-medium text-green-800">
                      <BadgeCheck className="h-3 w-3" /> Verificado
                    </span>
                  )}
                </h1>
                <div className="mt-2 flex items-center gap-2 text-sm text-gray-600">
                  <Stars value={provider.avgRating} />
                  <span>
                    {provider.reviewsCount > 0 ? `${provider.avgRating.toFixed(1)} · ${provider.reviewsCount} avaliação(ões)` : "Ainda sem avaliações"}
                  </span>
                </div>
                {provider.description && <p className="mt-3 max-w-2xl text-gray-700">{provider.description}</p>}
                <p className="mt-3 flex items-center gap-1 text-sm text-gray-600">
                  <MapPin className="h-4 w-4" />
                  {provider.street}, {provider.number} — {provider.neighborhood}, {provider.city}/{provider.state}
                </p>
                {provider.categories.length > 0 && (
                  <p className="mt-2 text-sm text-gray-500">
                    {provider.categories.map((c) => `${c.category.icon ?? ""} ${c.category.name}`).join(" · ")}
                  </p>
                )}
              </div>
              <div className="flex flex-col gap-2">
                <a href={`tel:${provider.phone}`} onClick={() => track("CALL")}>
                  <Button variant="outline" size="sm" className="w-full">
                    <Phone className="mr-2 h-4 w-4" />
                    Ligar
                  </Button>
                </a>
                {provider.whatsapp && (
                  <a href={`https://wa.me/${provider.whatsapp.replace(/\D/g, "")}`} target="_blank" rel="noopener noreferrer" onClick={() => track("WHATSAPP")}>
                    <Button size="sm" className="w-full bg-green-600 hover:bg-green-700">
                      <MessageCircle className="mr-2 h-4 w-4" />
                      WhatsApp
                    </Button>
                  </a>
                )}
              </div>
            </div>
          </CardContent>
        </Card>

        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-2xl font-bold text-gray-900">Produtos</h2>
          {cartHere > 0 && (
            <Link href="/marketplace/cart">
              <Button>
                <ShoppingCart className="mr-2 h-4 w-4" />
                Ver carrinho ({cartHere})
              </Button>
            </Link>
          )}
        </div>

        {provider.products.length === 0 ? (
          <Card>
            <CardContent className="py-12 text-center text-gray-500">Este fornecedor ainda não cadastrou produtos.</CardContent>
          </Card>
        ) : (
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
            {provider.products.map((product) => {
              const soldOut = product.hasStock && (product.stock ?? 0) <= 0;
              const max = product.hasStock ? Math.min(product.stock ?? 0, 99) : 99;
              const q = Math.min(qty[product.id] ?? 1, Math.max(max, 1));
              return (
                <Card key={product.id} data-testid="product-card" className={soldOut ? "opacity-60" : ""}>
                  <div className="flex h-44 items-center justify-center overflow-hidden rounded-t-lg bg-gray-100">
                    {product.images?.[0] ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={product.images[0]}
                        alt={product.name}
                        className="h-full w-full object-cover"
                        onError={(e) => ((e.currentTarget.style.display = "none"))}
                      />
                    ) : (
                      <ImageOff className="h-10 w-10 text-gray-300" />
                    )}
                  </div>
                  <CardContent className="p-4">
                    <div className="mb-1 flex items-start justify-between gap-2">
                      <h3 className="font-semibold text-gray-900">{product.name}</h3>
                      <span className="whitespace-nowrap font-bold text-blue-700">{brl(product.price)}</span>
                    </div>
                    <p className="mb-3 line-clamp-2 text-sm text-gray-600">{product.description}</p>
                    {soldOut ? (
                      <span className="inline-block rounded bg-gray-200 px-2 py-1 text-xs font-medium text-gray-700">Esgotado</span>
                    ) : provider.canOrder === false ? (
                      <p className="text-xs text-gray-500">Peça direto com o fornecedor pelo telefone ou WhatsApp.</p>
                    ) : (
                      <div className="flex items-center gap-2">
                        <div className="flex items-center rounded-md border">
                          <button
                            className="p-2 hover:bg-gray-100 disabled:opacity-40"
                            aria-label={`Diminuir quantidade de ${product.name}`}
                            disabled={q <= 1}
                            onClick={() => setQty({ ...qty, [product.id]: q - 1 })}
                          >
                            <Minus className="h-4 w-4" />
                          </button>
                          <span className="w-8 text-center text-sm" aria-label={`Quantidade de ${product.name}`}>
                            {q}
                          </span>
                          <button
                            className="p-2 hover:bg-gray-100 disabled:opacity-40"
                            aria-label={`Aumentar quantidade de ${product.name}`}
                            disabled={q >= max}
                            onClick={() => setQty({ ...qty, [product.id]: q + 1 })}
                          >
                            <Plus className="h-4 w-4" />
                          </button>
                        </div>
                        <Button className="flex-1" size="sm" onClick={() => add(product)}>
                          Adicionar
                        </Button>
                      </div>
                    )}
                    {product.hasStock && !soldOut && (product.stock ?? 0) <= 5 && (
                      <p className="mt-2 text-xs text-orange-600">Restam apenas {product.stock}</p>
                    )}
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}

        <h2 className="mb-4 mt-12 text-2xl font-bold text-gray-900">Avaliações</h2>
        {reviews.length === 0 ? (
          <p className="text-gray-500">Ainda não há avaliações. Elas aparecem depois que clientes recebem seus pedidos.</p>
        ) : (
          <div className="space-y-3">
            {reviews.map((r) => (
              <Card key={r.id}>
                <CardContent className="p-4">
                  <div className="mb-1 flex items-center gap-2">
                    <Stars value={r.rating} />
                    <span className="text-sm font-medium text-gray-800">{r.client.name.split(" ")[0]}</span>
                    <span className="text-xs text-gray-400">{new Date(r.createdAt).toLocaleDateString("pt-BR", { timeZone: "UTC" })}</span>
                  </div>
                  {r.comment && <p className="text-sm text-gray-700">{r.comment}</p>}
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
