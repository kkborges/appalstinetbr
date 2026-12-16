"use client";

import { useEffect, useState } from "react";
import { DEFAULT_SETTINGS, type Settings } from "@/lib/settings-defaults";

let cache: Settings | null = null;
let inflight: Promise<Settings> | null = null;

function fetchSettings(): Promise<Settings> {
  inflight ??= fetch("/api/settings/public")
    .then((r) => r.json())
    .then((d) => (cache = { ...DEFAULT_SETTINGS, ...d.settings }))
    .catch(() => DEFAULT_SETTINGS)
    .finally(() => (inflight = null));
  return inflight;
}

/** Configurações públicas do site (nome, contato...). Mostra o padrão até carregar. */
export function useSiteSettings(): Settings {
  const [settings, setSettings] = useState<Settings>(cache ?? DEFAULT_SETTINGS);
  useEffect(() => {
    let alive = true;
    fetchSettings().then((s) => alive && setSettings(s));
    return () => {
      alive = false;
    };
  }, []);
  return settings;
}
