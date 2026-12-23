import { NextResponse } from "next/server";
import { getSettings } from "@/lib/settings";

// Configurações públicas: só o que o site precisa mostrar. Condições comerciais (comissões, plano do teste) NÃO saem daqui.
export async function GET() {
  const s = await getSettings();
  const settings = {
    siteName: s.siteName,
    supportEmail: s.supportEmail,
    supportPhone: s.supportPhone,
    launchCity: s.launchCity,
    launchNeighborhood: s.launchNeighborhood,
    allowRegistration: s.allowRegistration,
    ordersEnabled: s.ordersEnabled,
    defaultSearchRadiusKm: s.defaultSearchRadiusKm,
    trialDays: s.trialDays,
  };
  return NextResponse.json({ settings }, { headers: { "Cache-Control": "no-store" } });
}
