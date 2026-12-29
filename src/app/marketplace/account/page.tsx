// src/app/marketplace/account/page.tsx
"use client";

import { Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Bell, Lock, MapPin, ShieldCheck, UserRound } from "lucide-react";
import { ClientHeader } from "@/components/client-header";
import { ProfileSection } from "@/components/account/profile-section";
import { AddressesSection } from "@/components/account/addresses-section";
import { SecuritySection } from "@/components/account/security-section";
import { NotificationsSection } from "@/components/account/notifications-section";
import { PrivacySection } from "@/components/account/privacy-section";
import { cn } from "@/lib/utils";

/** Abas da "Minha conta" do cliente. Cada módulo novo entra aqui. */
const TABS = [
  { key: "dados", label: "Meus dados", icon: UserRound, Section: ProfileSection },
  { key: "enderecos", label: "Endereços", icon: MapPin, Section: AddressesSection },
  { key: "seguranca", label: "Segurança", icon: ShieldCheck, Section: SecuritySection },
  { key: "avisos", label: "Avisos", icon: Bell, Section: NotificationsSection },
  { key: "privacidade", label: "Privacidade", icon: Lock, Section: PrivacySection },
] as const;

type TabKey = (typeof TABS)[number]["key"];

function AccountContent() {
  const sp = useSearchParams();
  const requested = sp.get("aba") as TabKey | null;
  const active = TABS.find((t) => t.key === requested) ?? TABS[0];
  const Section = active.Section;

  return (
    <div className="min-h-screen bg-gray-50">
      <ClientHeader />
      <main className="container mx-auto max-w-4xl px-4 py-8">
        <h1 className="mb-6 text-3xl font-bold text-gray-900">Minha conta</h1>
        <div className="flex flex-col gap-6 md:flex-row">
          <nav aria-label="Seções da conta" className="flex gap-2 overflow-x-auto md:w-52 md:shrink-0 md:flex-col">
            {TABS.map((t) => (
              <Link
                key={t.key}
                href={`/marketplace/account?aba=${t.key}`}
                aria-current={t.key === active.key ? "page" : undefined}
                className={cn(
                  "flex items-center gap-2 whitespace-nowrap rounded-md px-3 py-2 text-sm font-medium",
                  t.key === active.key ? "bg-blue-600 text-white" : "text-gray-700 hover:bg-gray-100"
                )}
              >
                <t.icon className="h-4 w-4" />
                {t.label}
              </Link>
            ))}
          </nav>
          <section className="min-w-0 flex-1">
            <Section />
          </section>
        </div>
      </main>
    </div>
  );
}

export default function AccountPage() {
  return (
    <Suspense fallback={null}>
      <AccountContent />
    </Suspense>
  );
}
