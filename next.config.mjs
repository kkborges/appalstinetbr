// Config em JavaScript puro (não .ts): em produção a imagem não inclui o TypeScript.
const isDev = process.env.NODE_ENV !== "production";

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // geolocalização só neste site (busca por proximidade e vistoria fiscal); sem microfone
  { key: "Permissions-Policy", value: "geolocation=(self), camera=(self), microphone=()" },
];

/** @type {import('next').NextConfig} */
const nextConfig = {
  // Desligado: o StrictMode duplica renders e quebra a inicialização do Leaflet
  reactStrictMode: false,
  poweredByHeader: false,
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "res.cloudinary.com" },
      { protocol: "https", hostname: "lh3.googleusercontent.com" },
    ],
  },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      // o service worker nunca pode ficar preso em cache, senão as atualizações do app não chegam
      { source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache, no-store, must-revalidate" }, { key: "Service-Worker-Allowed", value: "/" }] },
    ];
  },
  // Acesso pela rede local durante o desenvolvimento
  ...(isDev && { allowedDevOrigins: ["192.168.0.20"] }),
};

export default nextConfig;
