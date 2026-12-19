"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Bell, Settings2 } from "lucide-react";
import { api } from "@/lib/api-client";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/use-toast";
import { NOTIFY_CATEGORIES, type NotifyPrefs } from "@/lib/notify-meta";

interface Item {
  id: string;
  title: string;
  body: string;
  isRead: boolean;
  createdAt: string;
  link: string | null;
}

const fmt = (iso: string) =>
  new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

function b64ToUint8(b64: string) {
  const pad = "=".repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

/** Liga/desliga os avisos push NESTE aparelho. */
function PushDevice() {
  const { toast } = useToast();
  const [state, setState] = useState<"checking" | "unsupported" | "denied" | "off" | "on">("checking");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    (async () => {
      if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) return setState("unsupported");
      if (Notification.permission === "denied") return setState("denied");
      const reg = await navigator.serviceWorker.getRegistration();
      const sub = await reg?.pushManager.getSubscription();
      setState(sub ? "on" : "off");
    })().catch(() => setState("unsupported"));
  }, []);

  const enable = async () => {
    setBusy(true);
    try {
      const perm = await Notification.requestPermission();
      if (perm !== "granted") return setState(perm === "denied" ? "denied" : "off");
      const reg = await navigator.serviceWorker.ready;
      const { publicKey } = await api<{ publicKey: string }>("/api/push/key");
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToUint8(publicKey) });
      await api("/api/push/subscribe", { method: "POST", body: sub.toJSON() });
      setState("on");
      toast({ title: "Avisos ativados neste aparelho" });
    } catch (e) {
      toast({ title: "Não foi possível ativar os avisos", description: (e as Error).message, variant: "destructive" });
    } finally {
      setBusy(false);
    }
  };
  const disable = async () => {
    setBusy(true);
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      const sub = await reg?.pushManager.getSubscription();
      if (sub) {
        await api("/api/push/subscribe", { method: "DELETE", body: { endpoint: sub.endpoint } }).catch(() => {});
        await sub.unsubscribe();
      }
      setState("off");
    } finally {
      setBusy(false);
    }
  };

  if (state === "checking") return null;
  return (
    <div className="border-t pt-3 text-sm">
      <p className="font-medium text-gray-900">Avisos no celular (push)</p>
      {state === "unsupported" && <p className="text-xs text-gray-500">Este navegador não oferece avisos push. No iPhone, instale o app na Tela de Início primeiro.</p>}
      {state === "denied" && <p className="text-xs text-gray-500">Os avisos estão bloqueados neste aparelho. Libere nas configurações do navegador.</p>}
      {state === "off" && (
        <Button size="sm" className="mt-1" disabled={busy} onClick={enable}>Ativar neste aparelho</Button>
      )}
      {state === "on" && (
        <div className="mt-1 flex items-center gap-3">
          <span className="text-xs text-green-700">Ativado neste aparelho</span>
          <Button size="sm" variant="outline" disabled={busy} onClick={disable}>Desativar</Button>
        </div>
      )}
    </div>
  );
}

/** Escolha de quais tipos de aviso receber (salva na hora). */
export function NotificationPrefsForm() {
  const { toast } = useToast();
  const [prefs, setPrefs] = useState<NotifyPrefs | null>(null);
  useEffect(() => {
    api<{ prefs: NotifyPrefs }>("/api/account/notification-prefs").then((d) => setPrefs(d.prefs)).catch(() => {});
  }, []);
  if (!prefs) return <p className="text-sm text-gray-500">Carregando…</p>;
  const toggle = async (key: keyof NotifyPrefs) => {
    const next = { ...prefs, [key]: !prefs[key] };
    setPrefs(next);
    try {
      await api("/api/account/notification-prefs", { method: "PUT", body: next });
    } catch (e) {
      setPrefs(prefs);
      toast({ title: "Não foi possível salvar", description: (e as Error).message, variant: "destructive" });
    }
  };
  return (
    <div className="space-y-3">
      {NOTIFY_CATEGORIES.map((c) => (
        <label key={c.key} className="flex items-start gap-3 text-sm">
          <input type="checkbox" className="mt-1 rounded" checked={prefs[c.key]} onChange={() => toggle(c.key)} />
          <span>
            <span className="font-medium text-gray-900">{c.label}</span>
            <span className="block text-xs text-gray-500">{c.hint}</span>
          </span>
        </label>
      ))}
      <PushDevice />
      <label className="flex items-start gap-3 border-t pt-3 text-sm">
        <input type="checkbox" className="mt-1 rounded" checked={prefs.email} onChange={() => toggle("email")} />
        <span>
          <span className="font-medium text-gray-900">Também por e-mail</span>
          <span className="block text-xs text-gray-500">Enviado só se o administrador configurou o e-mail do sistema</span>
        </span>
      </label>
    </div>
  );
}

/** Sino com contador de não lidos e lista dos últimos avisos (atualiza a cada 45 s). */
export function NotificationBell({ align = "right" }: { align?: "left" | "right" }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [showPrefs, setShowPrefs] = useState(false);
  const [items, setItems] = useState<Item[]>([]);
  const [unread, setUnread] = useState(0);
  const box = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    try {
      const d = await api<{ unread: number; notifications: Item[] }>("/api/notifications");
      setItems(d.notifications);
      setUnread(d.unread);
    } catch {
      /* sem sessão ou rede: ignora */
    }
  }, []);

  useEffect(() => {
    load();
    const t = setInterval(() => document.visibilityState === "visible" && load(), 45_000);
    return () => clearInterval(t);
  }, [load]);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => box.current && !box.current.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);

  const markAll = async () => {
    await api("/api/notifications", { method: "PATCH", body: { all: true } }).catch(() => {});
    load();
  };
  const openItem = async (n: Item) => {
    if (!n.isRead) await api("/api/notifications", { method: "PATCH", body: { ids: [n.id] } }).catch(() => {});
    setOpen(false);
    load();
    if (n.link) router.push(n.link);
  };

  return (
    <div className="relative" ref={box}>
      <Button variant="ghost" size="sm" aria-label={`Avisos${unread ? `, ${unread} não lidos` : ""}`} onClick={() => setOpen((o) => !o)} className="relative">
        <Bell className="h-5 w-5" />
        {unread > 0 && (
          <span data-testid="notif-count" className="absolute -right-1 -top-1 min-w-[18px] rounded-full bg-red-600 px-1 text-center text-[11px] font-semibold leading-[18px] text-white">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </Button>
      {open && (
        <div className={`absolute z-50 mt-2 w-80 max-w-[90vw] rounded-lg border bg-white shadow-xl ${align === "right" ? "right-0" : "left-0"}`}>
          <div className="flex items-center justify-between border-b px-3 py-2">
            <span className="text-sm font-semibold text-gray-900">{showPrefs ? "Quais avisos receber" : "Avisos"}</span>
            <div className="flex items-center gap-1">
              {!showPrefs && unread > 0 && (
                <button onClick={markAll} className="text-xs text-blue-600 hover:underline">
                  Marcar todos como lidos
                </button>
              )}
              <button aria-label="Preferências de avisos" onClick={() => setShowPrefs((s) => !s)} className="rounded p-1 text-gray-500 hover:bg-gray-100">
                <Settings2 className="h-4 w-4" />
              </button>
            </div>
          </div>
          {showPrefs ? (
            <div className="p-3">
              <NotificationPrefsForm />
            </div>
          ) : items.length === 0 ? (
            <p className="p-6 text-center text-sm text-gray-500">Nenhum aviso por enquanto.</p>
          ) : (
            <ul className="max-h-96 divide-y overflow-y-auto">
              {items.map((n) => (
                <li key={n.id}>
                  <button onClick={() => openItem(n)} className={`w-full px-3 py-3 text-left hover:bg-gray-50 ${n.isRead ? "" : "bg-blue-50/60"}`}>
                    <div className="flex items-start justify-between gap-2">
                      <span className={`text-sm ${n.isRead ? "text-gray-800" : "font-semibold text-gray-900"}`}>{n.title}</span>
                      <span className="shrink-0 text-[11px] text-gray-400">{fmt(n.createdAt)}</span>
                    </div>
                    <p className="mt-0.5 text-xs text-gray-600">{n.body}</p>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
