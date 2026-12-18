import type { MetadataRoute } from "next";

// Torna o site instalável no celular ("Adicionar à tela inicial"), com cara de aplicativo.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Location Marketplace",
    short_name: "Marketplace",
    description: "Encontre fornecedores e serviços perto de você.",
    start_url: "/marketplace",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#ffffff",
    theme_color: "#7c3aed",
    lang: "pt-BR",
    icons: [
      { src: "/pwa-icon/192", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/pwa-icon/512", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/pwa-icon/512", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
