// src/app/api/account/avatar/route.ts
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/api-auth";
import { rateLimit, tooManyRequests } from "@/lib/rate-limit";
import { deleteLocalImage, localNameFromUrl, saveLocalImage, sniffImage } from "@/lib/local-storage";
import { getCloudinary } from "@/lib/integrations";
import { ACCOUNT_ROLES, AVATAR_MAX_BYTES } from "@/lib/account";

/** Remove do disco a foto antiga, se ela era um upload local. (No Cloudinary, a imagem antiga fica lá.) */
async function discardOld(url: string | null) {
  const name = localNameFromUrl(url);
  if (name) await deleteLocalImage(name);
}

/** Envia a foto de perfil do cliente (multipart, campo "file"). Grava direto em User.image. */
export async function POST(request: Request) {
  const guard = await requireRole(...ACCOUNT_ROLES);
  if (guard.error) return guard.error;
  const userId = guard.session.user.id;

  const rl = rateLimit(`avatar:${userId}`, 10, 60 * 60_000);
  if (!rl.ok) return tooManyRequests(rl.retryAfter);

  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) return NextResponse.json({ error: "Nenhuma imagem enviada" }, { status: 400 });
  if (file.size > AVATAR_MAX_BYTES) return NextResponse.json({ error: "Imagem muito grande. Máximo: 2 MB" }, { status: 400 });

  const buf = Buffer.from(await file.arrayBuffer());
  // Confere o tipo pelo conteúdo do arquivo, não pelo que o navegador declara
  if (!sniffImage(buf)) return NextResponse.json({ error: "Formato inválido. Use JPG, PNG, WEBP ou GIF." }, { status: 400 });

  let url: string;
  const cloud = await getCloudinary();
  try {
    if (cloud) {
      const fd = new FormData();
      fd.append("file", new Blob([new Uint8Array(buf)], { type: file.type || "application/octet-stream" }));
      fd.append("upload_preset", cloud.uploadPreset);
      fd.append("folder", "marketplace/avatars");
      const res = await fetch(`https://api.cloudinary.com/v1_1/${cloud.cloudName}/image/upload`, { method: "POST", body: fd });
      if (!res.ok) throw new Error(`Cloudinary ${res.status}`);
      url = (await res.json()).secure_url as string;
    } else {
      const name = await saveLocalImage(buf);
      if (!name) return NextResponse.json({ error: "Formato inválido. Use JPG, PNG, WEBP ou GIF." }, { status: 400 });
      url = `/api/uploads/${name}`;
    }
  } catch (error) {
    console.error("avatar upload error:", error);
    return NextResponse.json({ error: "Não foi possível enviar a foto" }, { status: 500 });
  }

  const before = await prisma.user.findUnique({ where: { id: userId }, select: { image: true } });
  await prisma.user.update({ where: { id: userId }, data: { image: url } });
  await discardOld(before?.image ?? null);
  return NextResponse.json({ image: url });
}

/** Remove a foto de perfil. */
export async function DELETE() {
  const guard = await requireRole(...ACCOUNT_ROLES);
  if (guard.error) return guard.error;
  const userId = guard.session.user.id;
  const before = await prisma.user.findUnique({ where: { id: userId }, select: { image: true } });
  await prisma.user.update({ where: { id: userId }, data: { image: null } });
  await discardOld(before?.image ?? null);
  return NextResponse.json({ image: null });
}
