import type { Metadata } from "next";
import { prisma } from "@/lib/prisma";
import { siteBase } from "@/lib/seo";

async function loadProvider(id: string) {
  return prisma.provider.findFirst({
    where: { id, user: { isActive: true } },
    select: {
      id: true, tradeName: true, legalName: true, description: true, street: true, number: true, neighborhood: true, city: true, state: true, zipCode: true,
      phone: true, latitude: true, longitude: true, website: true, isVerified: true,
      categories: { select: { category: { select: { name: true } } } },
    },
  }).catch(() => null);
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const p = await loadProvider(id);
  if (!p) return {};
  const name = p.tradeName || p.legalName;
  const cats = p.categories.map((c) => c.category.name).join(", ");
  const title = `${name} — ${p.neighborhood}, ${p.city}/${p.state}`;
  const description = (p.description?.slice(0, 150) || `${name}${cats ? ` (${cats})` : ""} em ${p.neighborhood}, ${p.city}. Veja endereço, telefone e produtos.`).trim();
  const url = `${siteBase()}/marketplace/provider/${p.id}`;
  return { title, description, alternates: { canonical: url }, openGraph: { title, description, url, type: "website", locale: "pt_BR" } };
}

export default async function ProviderLayout({ children, params }: { children: React.ReactNode; params: Promise<{ id: string }> }) {
  const { id } = await params;
  const p = await loadProvider(id);
  // Dados estruturados (schema.org) para o Google mostrar endereço e telefone
  const jsonLd = p && {
    "@context": "https://schema.org",
    "@type": "LocalBusiness",
    name: p.tradeName || p.legalName,
    description: p.description || undefined,
    url: `${siteBase()}/marketplace/provider/${p.id}`,
    telephone: p.phone,
    address: { "@type": "PostalAddress", streetAddress: `${p.street}, ${p.number}`, addressLocality: p.city, addressRegion: p.state, postalCode: p.zipCode, addressCountry: "BR" },
    geo: { "@type": "GeoCoordinates", latitude: p.latitude, longitude: p.longitude },
  };
  return (
    <>
      {jsonLd && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />}
      {children}
    </>
  );
}
