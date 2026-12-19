import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { allDirectoryProviders, siteBase, slugify } from "@/lib/seo";
import { getSettings } from "@/lib/settings";
import { DirShell, ProviderList } from "@/components/directory";

export const dynamic = "force-dynamic";

async function load(cidade: string, bairro: string) {
  return (await allDirectoryProviders()).filter((p) => slugify(p.city) === cidade && slugify(p.neighborhood) === bairro);
}

export async function generateMetadata({ params }: { params: Promise<{ cidade: string; bairro: string }> }): Promise<Metadata> {
  const { cidade, bairro } = await params;
  const list = await load(cidade, bairro);
  if (list.length === 0) return { title: "Não encontrado", robots: { index: false } };
  const s = await getSettings();
  return {
    title: `Negócios no ${list[0].neighborhood}, ${list[0].city} | ${s.siteName}`,
    description: `${list.length} negócio(s) no bairro ${list[0].neighborhood}, em ${list[0].city}: endereço, telefone e produtos.`,
    alternates: { canonical: `${siteBase()}/negocios/${cidade}/bairro/${bairro}` },
  };
}

export default async function NeighborhoodPage({ params }: { params: Promise<{ cidade: string; bairro: string }> }) {
  const { cidade, bairro } = await params;
  const list = await load(cidade, bairro);
  if (list.length === 0) notFound();
  const { neighborhood, city } = list[0];
  return (
    <DirShell title={`Negócios no ${neighborhood}`} intro={`${list.length} negócio(s) no bairro ${neighborhood}, em ${city}.`} crumbs={[{ href: "/", label: "Início" }, { href: "/negocios", label: "Negócios" }, { href: `/negocios/${cidade}`, label: city }, { label: neighborhood }]}>
      <ProviderList list={list} />
    </DirShell>
  );
}
