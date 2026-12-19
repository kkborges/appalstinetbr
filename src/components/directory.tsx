import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { BadgeCheck, MapPin, Store } from "lucide-react";
import { slugify, type DirProvider } from "@/lib/seo";

export function DirShell({ title, intro, crumbs, children }: { title: string; intro?: string; crumbs: { href?: string; label: string }[]; children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-gray-50">
      <header className="border-b bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3">
          <Link href="/" className="flex items-center gap-2 font-bold"><Logo className="h-8 w-auto" /><span className="sr-only">Início</span></Link>
          <div className="flex gap-3 text-sm">
            <Link href="/marketplace" className="text-gray-700 hover:underline">Buscar perto de mim</Link>
            <Link href="/para-fornecedores" className="font-medium text-purple-700 hover:underline">Cadastrar meu negócio</Link>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-8">
        <nav aria-label="Você está em" className="mb-3 text-sm text-gray-500">
          {crumbs.map((c, i) => (
            <span key={i}>{i > 0 && " › "}{c.href ? <Link href={c.href} className="hover:underline">{c.label}</Link> : <span>{c.label}</span>}</span>
          ))}
        </nav>
        <h1 className="text-3xl font-bold text-gray-900">{title}</h1>
        {intro && <p className="mt-2 max-w-3xl text-gray-600">{intro}</p>}
        <div className="mt-6">{children}</div>
      </main>
    </div>
  );
}

export function ProviderList({ list }: { list: DirProvider[] }) {
  return (
    <ul className="grid gap-4 md:grid-cols-2">
      {list.map((p) => (
        <li key={p.id} className="rounded-xl border bg-white p-4 shadow-sm">
          <Link href={`/marketplace/provider/${p.id}`} className="block">
            <div className="flex items-start justify-between gap-2">
              <h2 className="font-semibold text-gray-900">{p.name}</h2>
              {p.isVerified && <span className="inline-flex items-center gap-1 rounded-full bg-green-100 px-2 py-0.5 text-xs text-green-800"><BadgeCheck className="h-3 w-3" />Verificado</span>}
            </div>
            <p className="mt-1 flex items-center gap-1 text-sm text-gray-500"><MapPin className="h-3 w-3" />{p.neighborhood}, {p.city}/{p.state}</p>
            {p.description && <p className="mt-2 line-clamp-2 text-sm text-gray-600">{p.description}</p>}
            <p className="mt-2 text-xs text-gray-500">{p.categories.map((c) => `${c.icon ?? ""} ${c.name}`.trim()).join(" · ")}</p>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function Chips({ items }: { items: { href: string; label: string }[] }) {
  return (
    <div className="flex flex-wrap gap-2">
      {items.map((i) => (
        <Link key={i.href} href={i.href} className="rounded-full border bg-white px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-100">{i.label}</Link>
      ))}
    </div>
  );
}

export { slugify };
