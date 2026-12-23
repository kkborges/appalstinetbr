import type { MetadataRoute } from "next";
import { allDirectoryProviders, groupCities, siteBase, slugify } from "@/lib/seo";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = siteBase();
  const list = await allDirectoryProviders();
  const urls = new Set<string>(["/", "/para-fornecedores", "/negocios", "/marketplace"]);
  for (const c of groupCities(list)) urls.add(`/negocios/${c.slug}`);
  for (const p of list) {
    const city = slugify(p.city);
    urls.add(`/negocios/${city}/bairro/${slugify(p.neighborhood)}`);
    for (const c of p.categories) urls.add(`/negocios/${city}/${c.slug}`);
    urls.add(`/marketplace/provider/${p.id}`);
  }
  return [...urls].map((u) => ({ url: `${base}${u}`, changeFrequency: u.startsWith("/marketplace/provider") ? "weekly" : "daily", priority: u === "/" || u === "/para-fornecedores" ? 1 : u.startsWith("/negocios") ? 0.7 : 0.6 }));
}
