import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { allDirectoryProviders, siteBase, slugify } from "@/lib/seo";
import { getSettings } from "@/lib/settings";
import { DirShell, ProviderList } from "@/components/directory";

export const dynamic = "force-dynamic";

async function load(cidade: string, categoria: string) {
  const list = (await allDirectoryProviders()).filter((p) => slugify(p.city) === cidade && p.categories.some((c) => c.slug === categoria));
  const cat = list[0]?.categories.find((c) => c.slug === categoria);
  return { list, cat };
}

export async function generateMetadata({ params }: { params: Promise<{ cidade: string; categoria: string }> }): Promise<Metadata> {
  const { cidade, categoria } = await params;
  const { list, cat } = await load(cidade, categoria);
  if (!cat) return { title: "Não encontrado", robots: { index: false } };
  const s = await getSettings();
  return {
    title: `${cat.name} em ${list[0].city}/${list[0].state} | ${s.siteName}`,
    description: `${list.length} opção(ões) de ${cat.name.toLowerCase()} em ${list[0].city}, com endereço, telefone e produtos.`,
    alternates: { canonical: `${siteBase()}/negocios/${cidade}/${categoria}` },
  };
}

export default async function CityCategoryPage({ params }: { params: Promise<{ cidade: string; categoria: string }> }) {
  const { cidade, categoria } = await params;
  const { list, cat } = await load(cidade, categoria);
  if (!cat) notFound();
  const city = list[0].city;
  return (
    <DirShell title={`${cat.icon ?? ""} ${cat.name} em ${city}`.trim()} intro={`${list.length} negócio(s) em ${city}.`} crumbs={[{ href: "/", label: "Início" }, { href: "/negocios", label: "Negócios" }, { href: `/negocios/${cidade}`, label: city }, { label: cat.name }]}>
      <ProviderList list={list} />
    </DirShell>
  );
}
