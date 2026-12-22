/**
 * Texto del correo que avisa de cómo ha ido la copia de una factura
 * en Holded y en Dropbox. Sin dependencias, para poder probarlo.
 */

export type SyncPart = {
  /** "ok" = subida ahora, "ya" = ya estaba subida de antes, "error", "off" = no configurado. */
  state: "ok" | "ya" | "error" | "off";
  detail?: string | null;
};

export type SyncEmailInput = {
  concept: string;
  date: string;
  amount: string | null;
  fileName: string;
  uploader: string | null;
  holded: SyncPart;
  dropbox: SyncPart;
  link: string | null;
};

const LABEL: Record<SyncPart["state"], string> = {
  ok: "subida correctamente",
  ya: "ya estaba subida",
  error: "ERROR, no se ha subido",
  off: "no configurado",
};

function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

function partLine(name: string, p: SyncPart): string {
  return `${name}: ${LABEL[p.state]}${p.detail ? ` (${p.detail})` : ""}`;
}

export function buildSyncEmail(i: SyncEmailInput): { subject: string; text: string; html: string } {
  const failed = i.holded.state === "error" || i.dropbox.state === "error";
  const subject = (
    failed
      ? `Problema al subir la factura a Holded/Dropbox: ${i.concept}`
      : `Factura subida a Holded y Dropbox: ${i.concept}`
  ).slice(0, 150);

  const intro = failed
    ? "La factura se ha guardado en la app, pero no se ha podido copiar en todos los sitios."
    : "La factura se ha copiado en Holded y en Dropbox.";

  const facts: [string, string][] = [
    ["Concepto", i.concept],
    ["Fecha", i.date],
    ...(i.amount ? ([["Importe", i.amount]] as [string, string][]) : []),
    ["Archivo", i.fileName],
    ...(i.uploader ? ([["Subida por", i.uploader]] as [string, string][]) : []),
  ];

  const retry = failed ? "Puedes reintentarlo desde la lista de facturas con el botón «Reintentar»." : null;

  const text = [
    intro,
    "",
    ...facts.map(([k, v]) => `${k}: ${v}`),
    "",
    partLine("Holded", i.holded),
    partLine("Dropbox", i.dropbox),
    ...(retry ? ["", retry] : []),
    ...(i.link ? ["", `Ver en la app: ${i.link}`] : []),
  ].join("\n");

  const color = (p: SyncPart) => (p.state === "error" ? "#b91c1c" : p.state === "off" ? "#6b7280" : "#15803d");
  const partHtml = (name: string, p: SyncPart) =>
    `<li><b>${name}:</b> <span style="color:${color(p)}">${esc(LABEL[p.state])}</span>${
      p.detail ? ` <small>(${esc(p.detail)})</small>` : ""
    }</li>`;

  const html = [
    `<p>${esc(intro)}</p>`,
    `<ul>${facts.map(([k, v]) => `<li><b>${k}:</b> ${esc(v)}</li>`).join("")}</ul>`,
    `<ul>${partHtml("Holded", i.holded)}${partHtml("Dropbox", i.dropbox)}</ul>`,
    retry ? `<p>${esc(retry)}</p>` : "",
    i.link ? `<p><a href="${esc(i.link)}">Ver las facturas del mes</a></p>` : "",
  ].join("");

  return { subject, text, html };
}

/** Destinatario del aviso: AVISO_EMAIL (varias separadas por comas) o la dirección de administración. */
export function syncEmailRecipients(env: string | undefined): string[] {
  const raw = env?.trim() ? env : "admonlozalalejo@gmail.com";
  return raw
    .split(/[,;\s]+/)
    .map((s) => s.trim())
    .filter((s) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(s));
}
