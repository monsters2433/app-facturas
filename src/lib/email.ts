import "server-only";
import nodemailer from "nodemailer";

/**
 * Mejora 6: envío de avisos con Gmail (contraseña de aplicación).
 * Variables en Vercel: GMAIL_USER (tu dirección de Gmail) y GMAIL_APP_PASSWORD.
 * Si no están, no se envía nada (la subida funciona igual).
 */
export function emailConfigured(): boolean {
  return Boolean(process.env.GMAIL_USER && process.env.GMAIL_APP_PASSWORD);
}

export async function sendMail(to: string[], subject: string, text: string, html: string): Promise<void> {
  const user = process.env.GMAIL_USER!;
  const transporter = nodemailer.createTransport({
    service: "gmail",
    auth: { user, pass: process.env.GMAIL_APP_PASSWORD!.replace(/\s+/g, "") },
  });
  await transporter.sendMail({ from: `Facturas <${user}>`, to, subject, text, html });
}

export function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}
