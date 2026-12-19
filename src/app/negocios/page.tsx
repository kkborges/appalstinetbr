import type { Metadata } from "next";
import { allDirectoryProviders, groupCities, siteBase } from "@/lib/seo";
import { getSettings } from "@/lib/settings";
import { Chips, DirShell } from "@/components/directory";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const s = await getSettings();
  return {
    title: `Negócios e serviços perto de você | ${s.siteName}`,
    description: "Encontre comércios, serviços e prestadores da sua cidade, com telefone, endereço e produtos.",
    alternates: { canonical: `${siteBase()}/negocios` },
  };
}

export default async function DirectoryIndex() {
  const cities = groupCities(await allDirectoryProviders());
  return (
    <DirShell title="Negócios e serviços perto de você" intro="Escolha a sua cidade para ver comércios e prestadores de serviço cadastrados." crumbs={[{ href: "/", label: "Início" }, { label: "Negócios" }]}>
      {cities.length === 0 ? <p className="text-gray-600">Ainda não há negócios cadastrados.</p> : <Chips items={cities.map((c) => ({ href: `/negocios/${c.slug}`, label: `${c.name}/${c.state} (${c.count})` }))} />}
    </DirShell>
  );
}
