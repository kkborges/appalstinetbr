import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { allDirectoryProviders, siteBase, slugify } from "@/lib/seo";
import { getSettings } from "@/lib/settings";
import { Chips, DirShell, ProviderList } from "@/components/directory";

export const dynamic = "force-dynamic";

async function load(cidade: string) {
  const list = (await allDirectoryProviders()).filter((p) => slugify(p.city) === cidade);
  return list;
}

export async function generateMetadata({ params }: { params: Promise<{ cidade: string }> }): Promise<Metadata> {
  const { cidade } = await params;
  const list = await load(cidade);
  if (list.length === 0) return { title: "Não encontrado", robots: { index: false } };
  const s = await getSettings();
  const name = list[0].city;
  return {
    title: `Negócios e serviços em ${name}/${list[0].state} | ${s.siteName}`,
    description: `${list.length} negócio(s) em ${name}: veja endereço, telefone e produtos de comércios e prestadores perto de você.`,
    alternates: { canonical: `${siteBase()}/negocios/${cidade}` },
  };
}

export default async function CityPage({ params }: { params: Promise<{ cidade: string }> }) {
  const { cidade } = await params;
  const list = await load(cidade);
  if (list.length === 0) notFound();
  const city = list[0].city;
  const cats = new Map<string, { slug: string; name: string; icon: string | null; n: number }>();
  const hoods = new Map<string, { name: string; n: number }>();
  for (const p of list) {
    for (const c of p.categories) {
      const cur = cats.get(c.slug);
      if (cur) cur.n++;
      else cats.set(c.slug, { slug: c.slug, name: c.name, icon: c.icon, n: 1 });
    }
    const hs = slugify(p.neighborhood);
    const h = hoods.get(hs);
    if (h) h.n++;
    else hoods.set(hs, { name: p.neighborhood, n: 1 });
  }
  return (
    <DirShell title={`Negócios e serviços em ${city}`} intro={`${list.length} negócio(s) cadastrado(s) em ${city}. Filtre por categoria ou bairro.`} crumbs={[{ href: "/", label: "Início" }, { href: "/negocios", label: "Negócios" }, { label: city }]}>
      <h2 className="mb-2 text-sm font-semibold uppercase text-gray-500">Categorias</h2>
      <Chips items={[...cats.values()].map((c) => ({ href: `/negocios/${cidade}/${c.slug}`, label: `${c.icon ?? ""} ${c.name} (${c.n})`.trim() }))} />
      <h2 className="mb-2 mt-5 text-sm font-semibold uppercase text-gray-500">Bairros</h2>
      <Chips items={[...hoods.entries()].map(([slug, h]) => ({ href: `/negocios/${cidade}/bairro/${slug}`, label: `${h.name} (${h.n})` }))} />
      <h2 className="mb-3 mt-8 text-xl font-bold text-gray-900">Todos os negócios</h2>
      <ProviderList list={list} />
    </DirShell>
  );
}
