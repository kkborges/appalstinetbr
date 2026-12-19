import { prisma } from "@/lib/prisma";

/** Endereço público do site (sem barra final). */
export function siteBase(): string {
  return (process.env.NEXTAUTH_URL || "http://localhost:3000").replace(/\/$/, "");
}

export function slugify(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

const visible = { user: { isActive: true } } as const;

export interface DirProvider {
  id: string;
  name: string;
  description: string | null;
  neighborhood: string;
  city: string;
  state: string;
  isVerified: boolean;
  categories: { id: string; name: string; slug: string; icon: string | null }[];
}

const select = {
  id: true, tradeName: true, legalName: true, description: true, neighborhood: true, city: true, state: true, isVerified: true,
  categories: { select: { category: { select: { id: true, name: true, slug: true, icon: true } } } },
} as const;

function toDir(p: {
  id: string; tradeName: string | null; legalName: string; description: string | null; neighborhood: string; city: string; state: string; isVerified: boolean;
  categories: { category: { id: string; name: string; slug: string; icon: string | null } }[];
}): DirProvider {
  return { id: p.id, name: p.tradeName || p.legalName, description: p.description, neighborhood: p.neighborhood, city: p.city, state: p.state, isVerified: p.isVerified, categories: p.categories.map((c) => c.category) };
}

/** Todos os fornecedores ativos (diretório público). Verificados primeiro. */
export async function allDirectoryProviders(limit = 5000): Promise<DirProvider[]> {
  const rows = await prisma.provider.findMany({ where: visible, select, orderBy: [{ isVerified: "desc" }, { createdAt: "desc" }], take: limit });
  return rows.map(toDir);
}

export interface CityInfo { slug: string; name: string; state: string; count: number }

export function groupCities(list: DirProvider[]): CityInfo[] {
  const m = new Map<string, CityInfo>();
  for (const p of list) {
    const slug = slugify(p.city);
    if (!slug) continue;
    const cur = m.get(slug);
    if (cur) cur.count++;
    else m.set(slug, { slug, name: p.city, state: p.state, count: 1 });
  }
  return [...m.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}
