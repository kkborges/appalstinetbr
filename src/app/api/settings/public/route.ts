import { NextResponse } from "next/server";
import { getSettings } from "@/lib/settings";

// Configurações públicas (nenhuma é sensível): nome, contato, cadastros, pedidos e raio padrão
export async function GET() {
  return NextResponse.json({ settings: await getSettings() }, { headers: { "Cache-Control": "no-store" } });
}
