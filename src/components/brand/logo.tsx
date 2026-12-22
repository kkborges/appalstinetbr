/* Logomarca SOServices Marketplace. Arquivos em /public/brand. */
type Variant = "horizontal" | "vertical" | "marca";
export function Logo({ variant = "horizontal", reverse = false, className = "h-10 w-auto" }: { variant?: Variant; reverse?: boolean; className?: string }) {
  const tone = reverse ? "reverse" : "color";
  const dir = "/brand";
  const src = variant === "marca" ? `${dir}/soservices-marca-${tone}.svg` : `${dir}/marketplace-${variant}-${tone}.svg`;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt="SOServices Marketplace" className={className} />;
}
