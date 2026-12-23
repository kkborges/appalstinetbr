"use client";

import { useCallback, useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Modal, Field } from "@/components/ui/modal";
import { useToast } from "@/components/ui/use-toast";
import { api } from "@/lib/api-client";
import { haversineMeters } from "@/lib/geo";
import { brl } from "@/lib/orders";
import { FileCheck, CheckCircle, XCircle, MapPin, Camera, Loader2, ExternalLink, DollarSign, ClipboardCheck, WifiOff, CloudUpload, Trash2 } from "lucide-react";
import { newId, queueAdd, queueList, queueRemove, syncQueue, type QueuedVerification } from "@/lib/offline-queue";

interface ProviderRow {
  id: string;
  tradeName: string | null;
  legalName: string;
  street: string;
  number: string;
  neighborhood: string;
  city: string;
  state: string;
  latitude: number;
  longitude: number;
  isVerified: boolean;
  verifications: { isValid: boolean; createdAt: string }[];
}
interface Verification {
  id: string;
  photo: string;
  isValid: boolean;
  distance: number | null;
  notes: string | null;
  amount: number | null;
  paidAt: string | null;
  createdAt: string;
  provider: { id: string; tradeName: string | null; legalName: string; city: string; state: string; isVerified: boolean };
  fiscal: { id: string; name: string };
}

const nameOf = (p: { tradeName: string | null; legalName: string }) => p.tradeName || p.legalName;
const when = (iso: string) => new Date(iso).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" });

export default function FiscalPage() {
  const { data: session } = useSession();
  const { toast } = useToast();
  const isFiscal = session?.user?.role === "FISCAL";
  const isAdmin = session?.user?.role === "ADMIN";

  const [providers, setProviders] = useState<ProviderRow[]>([]);
  const [verifications, setVerifications] = useState<Verification[]>([]);
  const [maxDistance, setMaxDistance] = useState(200);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [filter, setFilter] = useState<"pending" | "all">("pending");

  // vistoria
  const [target, setTarget] = useState<ProviderRow | null>(null);
  const [coords, setCoords] = useState<{ lat: number; lon: number; accuracy: number } | null>(null);
  const [geoError, setGeoError] = useState("");
  const [locating, setLocating] = useState(false);
  const [photo, setPhoto] = useState("");
  const [uploading, setUploading] = useState(false);
  const [result, setResult] = useState<"approve" | "reject">("approve");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [photoFile, setPhotoFile] = useState<File | null>(null);

  // modo offline
  const userId = session?.user?.id;
  const [online, setOnline] = useState(true);
  const [stale, setStale] = useState(false);
  const [queue, setQueue] = useState<QueuedVerification[]>([]);
  const [syncing, setSyncing] = useState(false);

  // pagamento
  const [paying, setPaying] = useState<Verification | null>(null);
  const [amount, setAmount] = useState("");

  const cacheKey = userId ? `offline:fiscal:${userId}` : "";
  const load = useCallback(async () => {
    try {
      const [v, p] = await Promise.all([
        api<{ verifications: Verification[]; maxDistanceM: number }>("/api/fiscal/verifications"),
        api<{ providers: ProviderRow[] }>("/api/fiscal/providers"),
      ]);
      setVerifications(v.verifications);
      setMaxDistance(v.maxDistanceM);
      setProviders(p.providers);
      setLoadError("");
      setStale(false);
      if (cacheKey) {
        try {
          localStorage.setItem(cacheKey, JSON.stringify({ v: v.verifications, m: v.maxDistanceM, p: p.providers, at: Date.now() }));
        } catch {}
      }
    } catch (e) {
      // Sem internet: usa a última lista salva neste aparelho
      let cached: any = null;
      try {
        cached = cacheKey ? JSON.parse(localStorage.getItem(cacheKey) || "null") : null;
      } catch {}
      if (cached) {
        setVerifications(cached.v);
        setMaxDistance(cached.m);
        setProviders(cached.p);
        setStale(true);
        setLoadError("");
      } else {
        setLoadError((e as Error).message);
      }
    } finally {
      setLoading(false);
    }
  }, [cacheKey]);
  useEffect(() => {
    if (userId !== undefined || session === null) load();
  }, [load, userId, session]);

  const refreshQueue = useCallback(async () => {
    if (userId) setQueue(await queueList(userId).catch(() => []));
  }, [userId]);
  const runSync = useCallback(async () => {
    if (!userId || !navigator.onLine) return;
    setSyncing(true);
    try {
      const r = await syncQueue(userId);
      await refreshQueue();
      if (r.sent > 0) {
        toast({ title: `${r.sent} vistoria(s) enviada(s)`, description: "Registradas com o horário e o local em que foram feitas." });
        await load();
      }
      if (r.failed > 0) toast({ title: `${r.failed} vistoria(s) recusada(s) pelo servidor`, description: "Veja o motivo na lista de pendentes.", variant: "destructive" });
    } finally {
      setSyncing(false);
    }
  }, [userId, refreshQueue, load, toast]);
  useEffect(() => {
    if (!isFiscal) return;
    setOnline(navigator.onLine);
    const on = () => {
      setOnline(true);
      runSync();
    };
    const off = () => setOnline(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    refreshQueue().then(runSync);
    const t = setInterval(runSync, 30_000);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
      clearInterval(t);
    };
  }, [isFiscal, runSync, refreshQueue]);

  const openVistoria = (p: ProviderRow) => {
    setTarget(p);
    setCoords(null);
    setGeoError("");
    setPhoto("");
    setPhotoFile(null);
    setResult("approve");
    setNotes("");
  };

  const locate = () => {
    setGeoError("");
    if (!navigator.geolocation) {
      setGeoError("Seu navegador não oferece geolocalização.");
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({ lat: pos.coords.latitude, lon: pos.coords.longitude, accuracy: pos.coords.accuracy });
        setLocating(false);
      },
      (err) => {
        setGeoError(err.code === err.PERMISSION_DENIED ? "Permissão de localização negada. Libere o acesso à localização no navegador." : "Não foi possível obter sua localização. Tente novamente.");
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 15000 }
    );
  };

  const upload = async (file: File) => {
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/upload", { method: "POST", body: fd });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Falha no envio da foto");
      setPhoto(data.url);
    } catch (err) {
      toast({ title: "Não foi possível enviar a foto", description: `${(err as Error).message} Você pode colar o link de uma foto já hospedada.`, variant: "destructive" });
    } finally {
      setUploading(false);
    }
  };

  const distance = target && coords ? Math.round(haversineMeters(coords.lat, coords.lon, target.latitude, target.longitude)) : null;
  const tooFar = distance !== null && distance > maxDistance;
  const canSubmit = !!coords && (!!photo || !!photoFile) && !saving && !(result === "approve" && tooFar) && (result === "approve" || notes.trim().length >= 5);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!target || !coords) return;
    setSaving(true);
    const capturedAt = new Date().toISOString();
    const saveOffline = async () => {
      if (!photoFile || !userId) {
        toast({ title: "Sem internet", description: "Para registrar sem conexão, tire a foto pelo botão da câmera (não dá para usar link).", variant: "destructive" });
        return;
      }
      await queueAdd({
        id: newId(), userId, providerId: target.id, providerName: nameOf(target), latitude: coords.lat, longitude: coords.lon,
        isValid: result === "approve", notes: notes.trim() || undefined, photo: photoFile, photoName: photoFile.name || "foto.jpg",
        capturedAt, status: "pending",
      });
      await refreshQueue();
      toast({ title: "Vistoria guardada neste aparelho", description: "Será enviada automaticamente quando a internet voltar." });
      setTarget(null);
    };
    try {
      if (!navigator.onLine) return await saveOffline();
      let url = photo;
      if (photoFile) {
        const fd = new FormData();
        fd.append("file", photoFile);
        const res = await fetch("/api/upload", { method: "POST", body: fd });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw Object.assign(new Error(data.error || "Falha no envio da foto"), { server: true });
        url = data.url;
      }
      await api("/api/fiscal/verifications", {
        method: "POST",
        body: { providerId: target.id, photo: url, latitude: coords.lat, longitude: coords.lon, isValid: result === "approve", notes: notes.trim() || undefined },
      });
      toast({ title: result === "approve" ? "Vistoria aprovada — fornecedor verificado" : "Vistoria reprovada registrada" });
      setTarget(null);
      await load();
    } catch (err) {
      if (err instanceof TypeError) {
        await saveOffline(); // a conexão caiu durante o envio
      } else {
        toast({ title: "Não foi possível registrar", description: (err as Error).message, variant: "destructive" });
      }
    } finally {
      setSaving(false);
    }
  };

  const pay = async (v: Verification, paid: boolean, value?: number) => {
    try {
      await api(`/api/admin/verifications/${v.id}`, { method: "PATCH", body: { paid, ...(value !== undefined && { amount: value }) } });
      toast({ title: paid ? "Pagamento registrado" : "Pagamento desfeito" });
      setPaying(null);
      await load();
    } catch (err) {
      toast({ title: "Não foi possível atualizar", description: (err as Error).message, variant: "destructive" });
    }
  };

  const approved = verifications.filter((v) => v.isValid).length;
  const unpaid = verifications.filter((v) => !v.paidAt).length;
  const totalPaid = verifications.filter((v) => v.paidAt).reduce((s, v) => s + (v.amount ?? 0), 0);
  const listed = providers.filter((p) => (filter === "all" ? true : !p.isVerified));

  return (
    <div className="p-8">
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-gray-900">Verificação Fiscal</h1>
        <p className="mt-1 text-gray-600">
          {isFiscal
            ? `Vá até o endereço do fornecedor, capture sua localização e registre a foto. A aprovação exige estar a até ${maxDistance} m do endereço cadastrado.`
            : "Vistorias em campo realizadas por agentes fiscais. Aprovações verificam o fornecedor; reprovações revogam a verificação."}
        </p>
      </div>

      {isFiscal && (!online || stale) && (
        <div role="status" className="mb-6 flex items-start gap-2 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
          <WifiOff className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{!online ? "Sem conexão. " : ""}Você está vendo a última lista salva neste aparelho. Pode registrar vistorias normalmente: elas são guardadas e enviadas quando a internet voltar.</span>
        </div>
      )}
      {isFiscal && queue.length > 0 && (
        <Card className="mb-6 border-blue-200">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <CloudUpload className="h-5 w-5 text-blue-600" />
              Vistorias aguardando envio ({queue.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {queue.map((q) => (
              <div key={q.id} data-testid="queued-item" className="flex flex-wrap items-center justify-between gap-2 rounded border p-3 text-sm">
                <div>
                  <p className="font-medium">{q.providerName} — {q.isValid ? "aprovada" : "reprovada"}</p>
                  <p className="text-xs text-gray-500">Feita em {when(q.capturedAt)}{q.status === "failed" ? "" : " · aguardando internet"}</p>
                  {q.status === "failed" && <p className="text-xs text-red-600">Recusada: {q.error}</p>}
                </div>
                {q.status === "failed" && (
                  <Button size="sm" variant="outline" onClick={async () => { await queueRemove(q.id); await refreshQueue(); }}>
                    <Trash2 className="mr-1 h-4 w-4" /> Descartar
                  </Button>
                )}
              </div>
            ))}
            <Button size="sm" disabled={!online || syncing} onClick={runSync}>
              {syncing && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Enviar agora
            </Button>
          </CardContent>
        </Card>
      )}

      <div className="mb-8 grid grid-cols-1 gap-6 md:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Vistorias</CardTitle>
            <FileCheck className="h-4 w-4" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{verifications.length}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Aprovadas</CardTitle>
            <CheckCircle className="h-4 w-4 text-green-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-green-600">{approved}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Reprovadas</CardTitle>
            <XCircle className="h-4 w-4 text-red-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-red-600">{verifications.length - approved}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">{isAdmin ? "A pagar" : "Pagamento"}</CardTitle>
            <DollarSign className="h-4 w-4 text-yellow-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{unpaid} pendente(s)</div>
            <p className="text-xs text-muted-foreground">{brl(totalPaid)} já pagos</p>
          </CardContent>
        </Card>
      </div>

      {loading ? (
        <div className="flex justify-center py-16 text-gray-500">
          <Loader2 className="h-6 w-6 animate-spin" />
        </div>
      ) : loadError ? (
        <div>
          <p className="mb-4 text-red-600">{loadError}</p>
          <Button variant="outline" onClick={load}>
            Tentar novamente
          </Button>
        </div>
      ) : (
        <div className="space-y-8">
          {isFiscal && (
            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle>Fornecedores para vistoria</CardTitle>
                <div className="flex gap-2">
                  {([["pending", "Não verificados"], ["all", "Todos"]] as const).map(([k, l]) => (
                    <button key={k} onClick={() => setFilter(k)} className={`rounded-full px-3 py-1 text-sm ${filter === k ? "bg-blue-600 text-white" : "bg-gray-100 text-gray-700"}`}>
                      {l}
                    </button>
                  ))}
                </div>
              </CardHeader>
              <CardContent>
                {listed.length === 0 ? (
                  <p className="py-8 text-center text-gray-500">Nenhum fornecedor {filter === "pending" ? "aguardando vistoria" : "cadastrado"}.</p>
                ) : (
                  <ul className="divide-y">
                    {listed.map((p) => (
                      <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 py-4" data-testid="vistoria-provider">
                        <div>
                          <p className="font-medium text-gray-900">{nameOf(p)}</p>
                          <p className="flex items-center gap-1 text-sm text-gray-500">
                            <MapPin className="h-3 w-3" />
                            {p.street}, {p.number} — {p.neighborhood}, {p.city}/{p.state}
                          </p>
                          <p className="mt-1 text-xs">
                            {p.isVerified ? <span className="rounded-full bg-green-100 px-2 py-0.5 text-green-800">Verificado</span> : <span className="rounded-full bg-yellow-100 px-2 py-0.5 text-yellow-800">Não verificado</span>}
                            {p.verifications[0] && <span className="ml-2 text-gray-500">última vistoria: {when(p.verifications[0].createdAt)}</span>}
                          </p>
                        </div>
                        <Button onClick={() => openVistoria(p)}>
                          <ClipboardCheck className="mr-2 h-4 w-4" />
                          Registrar vistoria
                        </Button>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader>
              <CardTitle>{isAdmin ? "Todas as vistorias" : "Minhas vistorias"}</CardTitle>
            </CardHeader>
            <CardContent>
              {verifications.length === 0 ? (
                <p className="py-8 text-center text-gray-500">Nenhuma vistoria registrada ainda.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead>
                      <tr className="border-b text-left text-sm font-medium text-gray-700">
                        <th className="px-4 py-3">Fornecedor</th>
                        {isAdmin && <th className="px-4 py-3">Fiscal</th>}
                        <th className="px-4 py-3">Data</th>
                        <th className="px-4 py-3">Distância</th>
                        <th className="px-4 py-3">Resultado</th>
                        <th className="px-4 py-3">Pagamento</th>
                        <th className="px-4 py-3 text-right">Ações</th>
                      </tr>
                    </thead>
                    <tbody>
                      {verifications.map((v) => (
                        <tr key={v.id} className="border-b hover:bg-gray-50" data-testid="vistoria-row">
                          <td className="px-4 py-4">
                            <div className="font-medium text-gray-900">{nameOf(v.provider)}</div>
                            <div className="text-xs text-gray-500">{v.provider.city}/{v.provider.state}</div>
                            {v.notes && <div className="mt-1 max-w-xs text-xs text-gray-600">“{v.notes}”</div>}
                          </td>
                          {isAdmin && <td className="px-4 py-4 text-sm text-gray-700">{v.fiscal.name}</td>}
                          <td className="px-4 py-4 text-sm text-gray-700">{when(v.createdAt)}</td>
                          <td className="px-4 py-4 text-sm text-gray-700">{v.distance != null ? `${v.distance} m` : "—"}</td>
                          <td className="px-4 py-4">
                            <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${v.isValid ? "bg-green-100 text-green-800" : "bg-red-100 text-red-800"}`}>{v.isValid ? "Aprovada" : "Reprovada"}</span>
                          </td>
                          <td className="px-4 py-4 text-sm">
                            {v.paidAt ? <span className="text-green-700">Pago {v.amount != null && brl(v.amount)}</span> : <span className="text-gray-500">Pendente</span>}
                          </td>
                          <td className="px-4 py-4">
                            <div className="flex justify-end gap-1">
                              <a href={v.photo} target="_blank" rel="noopener noreferrer">
                                <Button variant="ghost" size="sm" aria-label="Abrir foto">
                                  <ExternalLink className="h-4 w-4" />
                                </Button>
                              </a>
                              {isAdmin &&
                                (v.paidAt ? (
                                  <Button variant="ghost" size="sm" onClick={() => pay(v, false)}>
                                    Desfazer pagamento
                                  </Button>
                                ) : (
                                  <Button variant="ghost" size="sm" onClick={() => { setPaying(v); setAmount(v.amount != null ? String(v.amount) : ""); }}>
                                    Registrar pagamento
                                  </Button>
                                ))}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      <Modal open={!!target} onClose={() => !saving && setTarget(null)} title={target ? `Vistoria — ${nameOf(target)}` : ""} maxWidth="max-w-xl">
        {target && (
          <form onSubmit={submit} className="space-y-4">
            <p className="text-sm text-gray-600">
              {target.street}, {target.number} — {target.neighborhood}, {target.city}/{target.state}
            </p>

            <div className="rounded-md border p-3">
              <Button type="button" variant="outline" onClick={locate} disabled={locating}>
                {locating ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <MapPin className="mr-2 h-4 w-4" />}
                {coords ? "Atualizar minha localização" : "Capturar minha localização"}
              </Button>
              {geoError && <p className="mt-2 text-sm text-red-600">{geoError}</p>}
              {coords && distance !== null && (
                <p data-testid="distance" className={`mt-2 text-sm font-medium ${tooFar ? "text-red-600" : "text-green-700"}`}>
                  Você está a {distance} m do endereço cadastrado{tooFar ? ` — acima do limite de ${maxDistance} m` : " — dentro do limite"} (precisão do GPS: ±{Math.round(coords.accuracy)} m)
                </p>
              )}
            </div>

            <Field label="Foto do estabelecimento">
              <div className="space-y-2">
                <label className="flex cursor-pointer items-center gap-2 rounded-md border border-dashed p-3 text-sm text-gray-600 hover:bg-gray-50">
                  {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Camera className="h-4 w-4" />}
                  {photoFile ? `Foto pronta: ${photoFile.name || "foto"} (toque para trocar)` : "Tirar/enviar foto"}
                  <input type="file" accept="image/*" capture="environment" className="sr-only" aria-label="Enviar foto" onChange={(e) => { const f = e.target.files?.[0]; if (f) { setPhotoFile(f); setPhoto(""); } }} />
                </label>
                <Input type="url" placeholder="ou cole o link (https://...) de uma foto já hospedada" value={photo} onChange={(e: React.ChangeEvent<HTMLInputElement>) => { setPhoto(e.target.value); if (e.target.value) setPhotoFile(null); }} aria-label="Link da foto" />
              </div>
            </Field>

            <fieldset className="space-y-2">
              <legend className="mb-1 text-sm font-medium text-gray-700">Resultado</legend>
              <label className="flex items-center gap-2 text-sm">
                <input type="radio" name="result" checked={result === "approve"} onChange={() => setResult("approve")} /> Aprovar — o estabelecimento existe e confere com o cadastro
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input type="radio" name="result" checked={result === "reject"} onChange={() => setResult("reject")} /> Reprovar — não confere / não encontrado
              </label>
            </fieldset>

            <Field label={result === "reject" ? "Motivo da reprovação (obrigatório)" : "Observações (opcional)"}>
              <textarea value={notes} maxLength={1000} onChange={(e) => setNotes(e.target.value)} className="min-h-[70px] w-full rounded-md border border-gray-300 px-3 py-2" />
            </Field>

            <div className="flex gap-3">
              <Button type="button" variant="outline" className="flex-1" disabled={saving} onClick={() => setTarget(null)}>
                Cancelar
              </Button>
              <Button type="submit" className="flex-1" disabled={!canSubmit}>
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : result === "approve" ? "Aprovar vistoria" : "Registrar reprovação"}
              </Button>
            </div>
          </form>
        )}
      </Modal>

      <Modal open={!!paying} onClose={() => setPaying(null)} title="Registrar pagamento da vistoria">
        {paying && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              pay(paying, true, amount ? Number(amount) : undefined);
            }}
            className="space-y-4"
          >
            <p className="text-sm text-gray-600">
              {paying.fiscal.name} — {nameOf(paying.provider)}
            </p>
            <Field label="Valor pago (R$)">
              <Input required type="number" min="0.01" step="0.01" value={amount} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setAmount(e.target.value)} />
            </Field>
            <div className="flex gap-3">
              <Button type="button" variant="outline" className="flex-1" onClick={() => setPaying(null)}>
                Cancelar
              </Button>
              <Button type="submit" className="flex-1">
                Confirmar pagamento
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
