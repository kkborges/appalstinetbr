// src/lib/local-storage.ts
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { randomBytes } from "node:crypto";

/** Diretório das imagens enviadas quando o Cloudinary não está configurado (use um volume persistente). */
export const UPLOAD_DIR = path.resolve(process.env.UPLOAD_DIR || "./uploads");

const NAME_RE = /^[a-f0-9]{32}\.(jpg|png|webp|gif)$/;

/** Detecta o tipo pelo CONTEÚDO (não confia no Content-Type do cliente). SVG é recusado de propósito. */
export function sniffImage(buf: Buffer): { ext: "jpg" | "png" | "webp" | "gif"; mime: string } | null {
  if (buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return { ext: "jpg", mime: "image/jpeg" };
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return { ext: "png", mime: "image/png" };
  if (buf.subarray(0, 4).toString("latin1") === "RIFF" && buf.subarray(8, 12).toString("latin1") === "WEBP") return { ext: "webp", mime: "image/webp" };
  const head = buf.subarray(0, 6).toString("latin1");
  if (head === "GIF87a" || head === "GIF89a") return { ext: "gif", mime: "image/gif" };
  return null;
}

export async function saveLocalImage(buf: Buffer): Promise<string | null> {
  const type = sniffImage(buf);
  if (!type) return null;
  await mkdir(UPLOAD_DIR, { recursive: true });
  const name = `${randomBytes(16).toString("hex")}.${type.ext}`;
  await writeFile(path.join(UPLOAD_DIR, name), buf, { flag: "wx" });
  return name;
}

export async function readLocalImage(name: string): Promise<{ data: Buffer; mime: string } | null> {
  if (!NAME_RE.test(name)) return null; // bloqueia path traversal
  try {
    const data = await readFile(path.join(UPLOAD_DIR, name));
    const type = sniffImage(data);
    return type ? { data, mime: type.mime } : null;
  } catch {
    return null;
  }
}

/** Nome do arquivo local a partir da URL pública (/api/uploads/<nome>), ou null se não for um upload local. */
export function localNameFromUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  const m = /^\/api\/uploads\/([^/?#]+)$/.exec(url);
  return m && NAME_RE.test(m[1]) ? m[1] : null;
}

/** Apaga um upload local (ignora se não existir). Usado ao trocar ou remover a foto de perfil. */
export async function deleteLocalImage(name: string): Promise<void> {
  if (!NAME_RE.test(name)) return; // bloqueia path traversal
  try {
    await unlink(path.join(UPLOAD_DIR, name));
  } catch {
    /* arquivo já removido */
  }
}
