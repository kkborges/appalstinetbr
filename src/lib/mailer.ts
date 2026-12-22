import nodemailer from "nodemailer";
import { getSmtp, type SmtpSettings } from "@/lib/integrations";

function transport(s: SmtpSettings) {
  return nodemailer.createTransport({
    host: s.host,
    port: s.port,
    secure: s.secure,
    auth: s.user ? { user: s.user, pass: s.password } : undefined,
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 15_000,
  });
}

const esc = (t: string) => t.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));

export async function emailEnabled() {
  return !!(await getSmtp());
}

/** Envia um e-mail. Retorna false (sem lançar) quando o SMTP não está configurado ou falha. */
export async function sendMail(to: string, subject: string, text: string, link?: { url: string; label: string }): Promise<boolean> {
  const s = await getSmtp();
  if (!s) return false;
  try {
    const html = `<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto"><p>${esc(text).replace(/\n/g, "<br>")}</p>${
      link ? `<p><a href="${esc(link.url)}" style="background:#222B3D;color:#fff;padding:10px 16px;border-radius:6px;text-decoration:none">${esc(link.label)}</a></p><p style="color:#666;font-size:12px">Se o botão não funcionar, copie este endereço: ${esc(link.url)}</p>` : ""
    }</div>`;
    await transport(s).sendMail({
      from: s.fromName ? `"${s.fromName.replace(/"/g, "")}" <${s.fromEmail}>` : s.fromEmail,
      to,
      subject,
      text: link ? `${text}\n\n${link.label}: ${link.url}` : text,
      html,
    });
    return true;
  } catch (e) {
    console.error("sendMail error:", (e as Error).message);
    return false;
  }
}

/** Testa a conexão e a autenticação SMTP sem enviar nada. */
export async function verifySmtp(s: SmtpSettings): Promise<void> {
  await transport(s).verify();
}
