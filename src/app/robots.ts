import type { MetadataRoute } from "next";
import { siteBase } from "@/lib/seo";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/admin/", "/provider/", "/seller/", "/api/", "/auth/", "/marketplace/cart", "/marketplace/orders", "/r/"] }],
    sitemap: `${siteBase()}/sitemap.xml`,
  };
}
