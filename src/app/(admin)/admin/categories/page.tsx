"use client";

import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Modal, Field } from "@/components/ui/modal";
import { useToast } from "@/components/ui/use-toast";
import { api, slugify } from "@/lib/api-client";
import { Plus, Search, FolderTree, Edit, Trash2, Package, Store, Loader2 } from "lucide-react";

interface Subcategory {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  order: number;
  _count: { products: number };
}
interface Category {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  icon: string | null;
  order: number;
  subcategories: Subcategory[];
  _count: { products: number; providers: number; subcategories: number };
}

type ModalState =
  | { kind: "category"; category: Category | null }
  | { kind: "subcategory"; parent: Category; sub: Subcategory | null }
  | null;

export default function CategoriesPage() {
  const { toast } = useToast();
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [modal, setModal] = useState<ModalState>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ name: "", slug: "", description: "", icon: "", order: "0" });
  const [slugTouched, setSlugTouched] = useState(false);

  const load = useCallback(async () => {
    try {
      const data = await api<{ categories: Category[] }>("/api/admin/categories");
      setCategories(data.categories);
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

  const openCategory = (category: Category | null) => {
    setForm({
      name: category?.name ?? "",
      slug: category?.slug ?? "",
      description: category?.description ?? "",
      icon: category?.icon ?? "",
      order: String(category?.order ?? 0),
    });
    setSlugTouched(!!category);
    setModal({ kind: "category", category });
  };

  const openSub = (parent: Category, sub: Subcategory | null) => {
    setForm({
      name: sub?.name ?? "",
      slug: sub?.slug ?? "",
      description: sub?.description ?? "",
      icon: "",
      order: String(sub?.order ?? 0),
    });
    setSlugTouched(!!sub);
    setModal({ kind: "subcategory", parent, sub });
  };

  const onNameChange = (name: string) =>
    setForm((f) => ({ ...f, name, slug: slugTouched ? f.slug : slugify(name) }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!modal) return;
    setSaving(true);
    try {
      const order = Number.parseInt(form.order, 10) || 0;
      if (modal.kind === "category") {
        const body = {
          name: form.name,
          slug: form.slug,
          description: form.description || null,
          icon: form.icon || null,
          order,
        };
        if (modal.category) {
          await api(`/api/categories/${modal.category.id}`, { method: "PATCH", body });
        } else {
          await api("/api/categories", { method: "POST", body });
        }
        toast({ title: modal.category ? "Categoria atualizada" : "Categoria criada" });
      } else {
        const body = { name: form.name, slug: form.slug, description: form.description || null, order };
        if (modal.sub) {
          await api(`/api/subcategories/${modal.sub.id}`, { method: "PATCH", body });
        } else {
          await api(`/api/categories/${modal.parent.id}/subcategories`, { method: "POST", body });
        }
        toast({ title: modal.sub ? "Subcategoria atualizada" : "Subcategoria criada" });
      }
      setModal(null);
      await load();
    } catch (err) {
      toast({ title: "Não foi possível salvar", description: (err as Error).message, variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const remove = async (kind: "category" | "sub", id: string, name: string) => {
    if (!window.confirm(`Excluir "${name}"? Esta ação não pode ser desfeita.`)) return;
    try {
      await api(kind === "category" ? `/api/categories/${id}` : `/api/subcategories/${id}`, { method: "DELETE" });
      toast({ title: "Removido com sucesso" });
      await load();
    } catch (err) {
      toast({ title: "Não foi possível excluir", description: (err as Error).message, variant: "destructive" });
    }
  };

  const filtered = categories.filter((c) => {
    const q = searchQuery.toLowerCase();
    return (
      c.name.toLowerCase().includes(q) ||
      (c.description ?? "").toLowerCase().includes(q) ||
      c.subcategories.some((s) => s.name.toLowerCase().includes(q))
    );
  });

  const totalProviders = categories.reduce((sum, c) => sum + c._count.providers, 0);
  const totalProducts = categories.reduce((sum, c) => sum + c._count.products, 0);
  const totalSubs = categories.reduce((sum, c) => sum + c._count.subcategories, 0);

  return (
    <div className="p-8">
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-gray-900">Gerenciamento de Categorias</h1>
        <p className="mt-1 text-gray-600">Somente administradores criam, editam e excluem categorias e subcategorias</p>
      </div>

      <div className="mb-6 flex gap-4">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-gray-400" />
          <Input
            placeholder="Buscar categorias ou subcategorias..."
            value={searchQuery}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) => setSearchQuery(e.target.value)}
            className="pl-10"
          />
        </div>
        <Button onClick={() => openCategory(null)}>
          <Plus className="mr-2 h-4 w-4" />
          Nova Categoria
        </Button>
      </div>

      <div className="mb-8 grid grid-cols-1 gap-6 md:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Categorias</CardTitle>
            <FolderTree className="h-4 w-4" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{categories.length}</div>
            <p className="text-xs text-muted-foreground">{totalSubs} subcategorias</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Fornecedores</CardTitle>
            <Store className="h-4 w-4 text-blue-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-blue-600">{totalProviders}</div>
            <p className="text-xs text-muted-foreground">Vínculos com categorias</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Produtos</CardTitle>
            <Package className="h-4 w-4 text-green-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-green-600">{totalProducts.toLocaleString("pt-BR")}</div>
            <p className="text-xs text-muted-foreground">Em todas as categorias</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Média</CardTitle>
            <Package className="h-4 w-4 text-purple-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-purple-600">
              {categories.length ? Math.round(totalProducts / categories.length) : 0}
            </div>
            <p className="text-xs text-muted-foreground">Produtos por categoria</p>
          </CardContent>
        </Card>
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
          <CardContent className="py-12 text-center text-gray-500">
            {categories.length === 0 ? "Nenhuma categoria cadastrada ainda." : "Nenhuma categoria encontrada para a busca."}
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {filtered.map((category) => (
            <Card key={category.id} data-testid="category-card">
              <CardHeader>
                <div className="flex items-start gap-3">
                  <div className="text-4xl">{category.icon || "📁"}</div>
                  <div className="min-w-0">
                    <CardTitle className="text-lg">{category.name}</CardTitle>
                    <p className="mt-1 text-sm text-gray-500">{category.description || "Sem descrição"}</p>
                    <p className="mt-1 text-xs text-gray-400">/{category.slug}</p>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                <div className="mb-4 space-y-1 text-sm">
                  <div className="flex justify-between">
                    <span className="text-gray-600">Fornecedores:</span>
                    <span className="font-medium">{category._count.providers}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-600">Produtos:</span>
                    <span className="font-medium">{category._count.products.toLocaleString("pt-BR")}</span>
                  </div>
                </div>

                <div className="mb-4 border-t pt-3">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-sm font-medium text-gray-700">Subcategorias ({category.subcategories.length})</span>
                    <Button variant="ghost" size="sm" onClick={() => openSub(category, null)}>
                      <Plus className="mr-1 h-3 w-3" />
                      Adicionar
                    </Button>
                  </div>
                  {category.subcategories.length === 0 ? (
                    <p className="text-xs text-gray-400">Nenhuma subcategoria</p>
                  ) : (
                    <ul className="space-y-1">
                      {category.subcategories.map((sub) => (
                        <li key={sub.id} className="flex items-center justify-between rounded bg-gray-50 px-2 py-1 text-sm">
                          <span>
                            {sub.name} <span className="text-xs text-gray-400">({sub._count.products})</span>
                          </span>
                          <span className="flex gap-1">
                            <button
                              className="rounded p-1 text-gray-500 hover:bg-gray-200"
                              aria-label={`Editar ${sub.name}`}
                              onClick={() => openSub(category, sub)}
                            >
                              <Edit className="h-3 w-3" />
                            </button>
                            <button
                              className="rounded p-1 text-red-600 hover:bg-red-50"
                              aria-label={`Excluir ${sub.name}`}
                              onClick={() => remove("sub", sub.id, sub.name)}
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="flex gap-2">
                  <Button variant="outline" size="sm" className="flex-1" onClick={() => openCategory(category)}>
                    <Edit className="mr-1 h-3 w-3" />
                    Editar
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    className="text-red-600 hover:text-red-700"
                    aria-label={`Excluir ${category.name}`}
                    onClick={() => remove("category", category.id, category.name)}
                  >
                    <Trash2 className="h-3 w-3" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Modal
        open={!!modal}
        onClose={() => !saving && setModal(null)}
        title={
          modal?.kind === "category"
            ? modal.category
              ? "Editar categoria"
              : "Nova categoria"
            : modal?.kind === "subcategory"
              ? `${modal.sub ? "Editar" : "Nova"} subcategoria em ${modal.parent.name}`
              : ""
        }
      >
        <form onSubmit={submit} className="space-y-4">
          <Field label="Nome">
            <Input
              required
              minLength={2}
              value={form.name}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => onNameChange(e.target.value)}
              placeholder="Ex: Tecnologia"
            />
          </Field>
          <Field label="Slug (URL)" hint="Somente minúsculas, números e hífens">
            <Input
              required
              pattern="[a-z0-9]+(-[a-z0-9]+)*"
              value={form.slug}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
                setSlugTouched(true);
                setForm({ ...form, slug: e.target.value });
              }}
              placeholder="tecnologia"
            />
          </Field>
          <Field label="Descrição">
            <Input
              value={form.description}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, description: e.target.value })}
              placeholder="Descrição curta"
            />
          </Field>
          <div className="grid grid-cols-2 gap-4">
            {modal?.kind === "category" && (
              <Field label="Ícone (emoji)">
                <Input
                  value={form.icon}
                  maxLength={8}
                  onChange={(e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, icon: e.target.value })}
                  placeholder="💻"
                />
              </Field>
            )}
            <Field label="Ordem">
              <Input
                type="number"
                value={form.order}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, order: e.target.value })}
              />
            </Field>
          </div>
          <div className="flex gap-3 pt-2">
            <Button type="button" variant="outline" className="flex-1" disabled={saving} onClick={() => setModal(null)}>
              Cancelar
            </Button>
            <Button type="submit" className="flex-1" disabled={saving}>
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : "Salvar"}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
