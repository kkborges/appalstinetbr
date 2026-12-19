import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

// Criptografia (AES-256-GCM) dos segredos guardados no banco. A chave deriva do NEXTAUTH_SECRET:
// trocar esse segredo invalida os segredos salvos (basta digitá-los de novo na tela de integrações).
function key(): Buffer {
  const s = process.env.NEXTAUTH_SECRET;
  if (!s) throw new Error("NEXTAUTH_SECRET ausente");
  return createHash("sha256").update(`integrations:${s}`).digest();
}

export function encryptJson(value: unknown): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key(), iv);
  const enc = Buffer.concat([c.update(JSON.stringify(value), "utf8"), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), enc]).toString("base64");
}

export function decryptJson<T = Record<string, string>>(blob: string | null | undefined): T | null {
  if (!blob) return null;
  try {
    const buf = Buffer.from(blob, "base64");
    const d = createDecipheriv("aes-256-gcm", key(), buf.subarray(0, 12));
    d.setAuthTag(buf.subarray(12, 28));
    return JSON.parse(Buffer.concat([d.update(buf.subarray(28)), d.final()]).toString("utf8")) as T;
  } catch {
    return null; // chave trocada ou dado corrompido
  }
}
