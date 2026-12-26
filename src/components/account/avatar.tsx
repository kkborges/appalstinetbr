// src/components/account/avatar.tsx
/* eslint-disable @next/next/no-img-element */
import { cn } from "@/lib/utils";

/** Foto de perfil redonda; sem foto, mostra as iniciais do nome. */
export function UserAvatar({ name, image, className }: { name?: string | null; image?: string | null; className?: string }) {
  const initials = (name ?? "")
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");
  return image ? (
    <img src={image} alt="" referrerPolicy="no-referrer" className={cn("h-8 w-8 rounded-full object-cover", className)} />
  ) : (
    <span
      aria-hidden
      className={cn("flex h-8 w-8 items-center justify-center rounded-full bg-blue-100 text-xs font-semibold text-blue-700", className)}
    >
      {initials || "?"}
    </span>
  );
}
