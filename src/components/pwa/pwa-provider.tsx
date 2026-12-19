"use client";

import { useEffect, useState } from "react";
import { signOut } from "next-auth/react";
import { queueCountPending } from "@/lib/offline-queue";

/** Registra o service worker (só em produção) e mostra o convite para instalar o app. */
export function PwaProvider() {
  const [installEvt, setInstallEvt] = useState<any>(null);
  const [showIos, setShowIos] = useState(false);
  const [hidden, setHidden] = useState(true);

  useEffect(() => {
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {});
    }
    let dismissed = false;
    try {
      dismissed = localStorage.getItem("pwa-install-dismissed") === "1";
    } catch {}
    const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as any).standalone === true;
    if (standalone || dismissed) return;
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setInstallEvt(e);
      setHidden(false);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    const ua = navigator.userAgent;
    const isIos = /iPhone|iPad|iPod/.test(ua) && !(window as any).MSStream;
    if (isIos) {
      setShowIos(true);
      setHidden(false);
    }
    return () => window.removeEventListener("beforeinstallprompt", onPrompt);
  }, []);

  const close = () => {
    try {
      localStorage.setItem("pwa-install-dismissed", "1");
    } catch {}
    setHidden(true);
  };

  if (hidden || (!installEvt && !showIos)) return null;
  return (
    <div role="dialog" aria-label="Instalar aplicativo" className="fixed inset-x-3 bottom-3 z-[60] mx-auto max-w-md rounded-xl border bg-white p-4 shadow-2xl">
      <p className="text-sm font-semibold text-gray-900">Instale o app no seu celular</p>
      {installEvt ? (
        <p className="mt-1 text-xs text-gray-600">Abre direto da tela inicial, em tela cheia, e funciona mesmo com internet ruim.</p>
      ) : (
        <p className="mt-1 text-xs text-gray-600">No Safari, toque em Compartilhar e depois em “Adicionar à Tela de Início”. É preciso instalar para receber avisos no iPhone.</p>
      )}
      <div className="mt-3 flex justify-end gap-2">
        <button onClick={close} className="rounded-md px-3 py-1.5 text-sm text-gray-600 hover:bg-gray-100">Agora não</button>
        {installEvt && (
          <button
            onClick={async () => {
              installEvt.prompt();
              await installEvt.userChoice.catch(() => {});
              setInstallEvt(null);
              setHidden(true);
            }}
            className="rounded-md bg-violet-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-violet-700"
          >
            Instalar
          </button>
        )}
      </div>
    </div>
  );
}

/** Pede ao service worker para apagar páginas e dados do usuário (chamar ao sair da conta). */
export async function clearPrivateCaches() {
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    reg?.active?.postMessage({ type: "CLEAR_PRIVATE" });
    for (const k of Object.keys(localStorage)) if (k.startsWith("offline:")) localStorage.removeItem(k);
  } catch {}
}

/** Sair da conta: apaga o que é privado no aparelho e avisa se há vistorias não enviadas. */
export async function appSignOut(callbackUrl: string) {
  const pendingCount = await queueCountPending();
  if (pendingCount > 0 && !window.confirm(`Há ${pendingCount} vistoria(s) ainda não enviada(s). Elas continuam guardadas neste aparelho e serão enviadas quando você entrar de novo. Sair mesmo assim?`)) return;
  await clearPrivateCaches();
  await signOut({ callbackUrl });
}
