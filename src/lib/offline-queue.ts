"use client";

/**
 * Fila de vistorias feitas sem internet (IndexedDB). Guarda a foto, o GPS e o horário da captura;
 * o envio acontece quando a conexão volta (foto primeiro, depois a vistoria).
 */
export interface QueuedVerification {
  id: string;
  userId: string;
  providerId: string;
  providerName: string;
  latitude: number;
  longitude: number;
  isValid: boolean;
  notes?: string;
  photo: Blob;
  photoName: string;
  capturedAt: string; // ISO
  status: "pending" | "failed";
  error?: string;
}

const DB = "marketplace-offline";
const STORE = "verifications";

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore(STORE, { keyPath: "id" });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  return new Promise<T>((resolve, reject) => {
    const t = db.transaction(STORE, mode);
    const r = fn(t.objectStore(STORE));
    t.oncomplete = () => {
      db.close();
      resolve(r.result);
    };
    t.onerror = () => {
      db.close();
      reject(t.error);
    };
  });
}

export const queueAdd = (item: QueuedVerification) => tx("readwrite", (s) => s.put(item));
export const queueRemove = (id: string) => tx("readwrite", (s) => s.delete(id));
export async function queueList(userId: string): Promise<QueuedVerification[]> {
  const all = await tx<QueuedVerification[]>("readonly", (s) => s.getAll());
  return all.filter((i) => i.userId === userId).sort((a, b) => a.capturedAt.localeCompare(b.capturedAt));
}

export const newId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

/** Erro de rede (sem resposta do servidor) — diferente de uma recusa do servidor. */
const isNetworkError = (e: unknown) => e instanceof TypeError || (e as Error)?.name === "AbortError";

export interface SyncResult {
  sent: number;
  failed: number;
  remaining: number;
  offline: boolean;
}

let syncing = false;

/** Envia a fila. Para na primeira falha de rede; recusas do servidor marcam o item como "failed" com o motivo. */
export async function syncQueue(userId: string): Promise<SyncResult> {
  if (syncing) return { sent: 0, failed: 0, remaining: (await queueList(userId)).length, offline: false };
  syncing = true;
  let sent = 0;
  let failed = 0;
  let offline = false;
  try {
    for (const item of await queueList(userId)) {
      if (item.status === "failed") continue;
      try {
        const fd = new FormData();
        fd.append("file", new File([item.photo], item.photoName, { type: item.photo.type || "image/jpeg" }));
        const up = await fetch("/api/upload", { method: "POST", body: fd });
        const upJson = await up.json().catch(() => ({}));
        if (!up.ok) throw Object.assign(new Error(upJson.error || "Falha no envio da foto"), { server: up.status });
        const res = await fetch("/api/fiscal/verifications", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            providerId: item.providerId,
            photo: upJson.url,
            latitude: item.latitude,
            longitude: item.longitude,
            isValid: item.isValid,
            notes: item.notes,
            capturedAt: item.capturedAt,
          }),
        });
        const j = await res.json().catch(() => ({}));
        if (!res.ok) throw Object.assign(new Error(j.error || `Erro ${res.status}`), { server: res.status });
        await queueRemove(item.id);
        sent++;
      } catch (e) {
        const status = (e as { server?: number }).server;
        if (status === 401) {
          offline = true; // sessão expirada: tenta de novo depois de entrar
          break;
        }
        if (status && status >= 500) {
          offline = true;
          break;
        }
        if (status) {
          await queueAdd({ ...item, status: "failed", error: (e as Error).message });
          failed++;
        } else if (isNetworkError(e)) {
          offline = true;
          break;
        } else {
          offline = true;
          break;
        }
      }
    }
  } finally {
    syncing = false;
  }
  return { sent, failed, remaining: (await queueList(userId)).filter((i) => i.status === "pending").length, offline };
}

/** Quantas vistorias (de qualquer usuário) ainda não foram enviadas — usado para avisar antes de sair da conta. */
export async function queueCountPending(): Promise<number> {
  try {
    const all = await tx<QueuedVerification[]>("readonly", (s) => s.getAll());
    return all.filter((i) => i.status === "pending").length;
  } catch {
    return 0;
  }
}
