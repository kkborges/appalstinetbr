import webpush from "web-push";
import { prisma } from "@/lib/prisma";
import { decryptJson, encryptJson } from "@/lib/secret-box";

/** Chaves VAPID: geradas uma vez, guardadas no banco (a privada, criptografada). Sem nenhuma credencial externa. */
async function getVapid(): Promise<{ publicKey: string; privateKey: string }> {
  const row = await prisma.integrationConfig.findUnique({ where: { key: "push" } });
  const secrets = decryptJson<{ privateKey?: string }>(row?.secrets);
  const publicKey = (row?.config as { publicKey?: string } | null)?.publicKey;
  if (publicKey && secrets?.privateKey) return { publicKey, privateKey: secrets.privateKey };
  const keys = webpush.generateVAPIDKeys();
  // upsert com create-only na disputa: se duas requisições gerarem ao mesmo tempo, vale a que gravou primeiro
  await prisma.integrationConfig.upsert({
    where: { key: "push" },
    create: { key: "push", config: { publicKey: keys.publicKey }, secrets: encryptJson({ privateKey: keys.privateKey }) },
    update: { config: { publicKey: keys.publicKey }, secrets: encryptJson({ privateKey: keys.privateKey }) },
  });
  return { publicKey: keys.publicKey, privateKey: keys.privateKey };
}

export async function getVapidPublicKey(): Promise<string> {
  return (await getVapid()).publicKey;
}

function subject(): string {
  const u = process.env.NEXTAUTH_URL || "";
  return /^https:\/\//.test(u) ? u : "mailto:admin@example.com";
}

export interface PushPayload {
  title: string;
  body: string;
  url?: string;
}

/** Envia push para todos os aparelhos dos usuários. Remove inscrições mortas (404/410). Nunca lança. */
export async function sendPushToUsers(userIds: string[], payload: PushPayload): Promise<number> {
  try {
    if (userIds.length === 0) return 0;
    const subs = await prisma.pushSubscription.findMany({ where: { userId: { in: userIds } } });
    if (subs.length === 0) return 0;
    const { publicKey, privateKey } = await getVapid();
    const body = JSON.stringify(payload);
    let sent = 0;
    await Promise.all(
      subs.map(async (s) => {
        try {
          await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, body, {
            vapidDetails: { subject: subject(), publicKey, privateKey },
            TTL: 60 * 60 * 24,
            timeout: 10_000,
          });
          sent++;
        } catch (e) {
          const status = (e as { statusCode?: number }).statusCode;
          if (status === 404 || status === 410) await prisma.pushSubscription.delete({ where: { id: s.id } }).catch(() => {});
          else console.error("push error:", status ?? (e as Error).message);
        }
      })
    );
    return sent;
  } catch (e) {
    console.error("sendPushToUsers error:", (e as Error).message);
    return 0;
  }
}
