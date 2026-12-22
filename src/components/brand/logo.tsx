/* Logomarca SOServices Marketplace. Arquivos em /public/brand. */
type Variant = "horizontal" | "vertical" | "marca";
export function Logo({ variant = "horizontal", reverse = false, hq = false, className = "h-10 w-auto" }: { variant?: Variant; reverse?: boolean; hq?: boolean; className?: string }) {
  const tone = reverse ? "reverse" : "color";
  const dir = hq ? "/brand/hq" : "/brand"; // hq = vetor completo, para impressão
  const src = variant === "marca" ? `${dir}/soservices-marca-${tone}.svg` : `${dir}/marketplace-${variant}-${tone}.svg`;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt="SOServices Marketplace" className={className} />;
}
