import { prisma } from "@/lib/prisma";
import { sendMail } from "@/lib/mailer";
import { sendPushToUsers } from "@/lib/push";

import { NOTIFY_CATEGORIES as _C, DEFAULT_PREFS, type NotifyCategory, type NotifyPrefs } from "@/lib/notify-meta";
export { _C as NOTIFY_CATEGORIES, DEFAULT_PREFS };
export type { NotifyCategory, NotifyPrefs };

export function normalizePrefs(v: unknown): NotifyPrefs {
  const o = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  return {
    orders: o.orders !== false,
    reviews: o.reviews !== false,
    system: o.system !== false,
    email: o.email !== false,
    push: o.push !== false,
  };
}

const TYPE_BY_CATEGORY = { orders: "ORDER_UPDATE", reviews: "REVIEW_REQUEST", system: "SYSTEM" } as const;

/** IDs dos usuários de um fornecedor: dono + equipe ativa. */
export async function providerUserIds(providerId: string): Promise<string[]> {
  const p = await prisma.provider.findUnique({
    where: { id: providerId },
    select: { userId: true, user: { select: { isActive: true } }, users: { select: { user: { select: { id: true, isActive: true } } } } },
  });
  if (!p) return [];
  const ids = new Set<string>();
  if (p.user.isActive) ids.add(p.userId);
  for (const m of p.users) if (m.user.isActive) ids.add(m.user.id);
  return [...ids];
}

/** Cria avisos respeitando a preferência de cada destinatário. Nunca lança: aviso não pode quebrar a operação principal. */
export async function notify(
  userIds: string[],
  category: NotifyCategory,
  title: string,
  body: string,
  link?: string
): Promise<void> {
  try {
    const ids = [...new Set(userIds)];
    if (ids.length === 0) return;
    const users = await prisma.user.findMany({ where: { id: { in: ids }, isActive: true }, select: { id: true, email: true, notificationPrefs: true } });
    const targets = users.filter((u) => normalizePrefs(u.notificationPrefs)[category]);
    if (targets.length === 0) return;
    await prisma.notification.createMany({
      data: targets.map((u) => ({ userId: u.id, type: TYPE_BY_CATEGORY[category], title, body, data: link ? { link } : undefined })),
    });
    // Push nos aparelhos inscritos (sempre que a categoria está ligada)
    void sendPushToUsers(targets.filter((u) => normalizePrefs(u.notificationPrefs).push).map((u) => u.id), { title, body, url: link });
    // E-mail só quando o SMTP está configurado e o usuário não desligou "avisos por e-mail"
    const base = (process.env.NEXTAUTH_URL || "").replace(/\/$/, "");
    for (const u of targets) {
      if (!normalizePrefs(u.notificationPrefs).email) continue;
      void sendMail(u.email, title, body, link && base ? { url: base + link, label: "Abrir no marketplace" } : undefined);
    }
  } catch (e) {
    console.error("notify error:", e);
  }
}
