import { test } from "node:test";
import assert from "node:assert/strict";
import { buildSyncEmail, syncEmailRecipients } from "../src/lib/syncEmail.ts";

const base = {
  concept: "Gasolina",
  date: "03/12/2026",
  amount: "45,20 €",
  fileName: "ticket.pdf",
  uploader: "cliente@example.com",
  link: "https://app.example/facturas?mes=2026-12",
};

test("buildSyncEmail: todo bien", () => {
  const m = buildSyncEmail({ ...base, holded: { state: "ok" }, dropbox: { state: "ok", detail: "/Facturas/x.pdf" } });
  assert.equal(m.subject, "Factura subida a Holded y Dropbox: Gasolina");
  assert.match(m.text, /Holded: subida correctamente/);
  assert.match(m.text, /Dropbox: subida correctamente \(\/Facturas\/x\.pdf\)/);
  assert.match(m.text, /Importe: 45,20 €/);
  assert.match(m.text, /Subida por: cliente@example.com/);
  assert.doesNotMatch(m.text, /Reintentar/);
});

test("buildSyncEmail: un fallo cambia el asunto y explica el error", () => {
  const m = buildSyncEmail({ ...base, holded: { state: "ya" }, dropbox: { state: "error", detail: "<401>" } });
  assert.match(m.subject, /^Problema al subir/);
  assert.match(m.text, /Holded: ya estaba subida/);
  assert.match(m.text, /Dropbox: ERROR, no se ha subido \(<401>\)/);
  assert.match(m.text, /Reintentar/);
  assert.match(m.html, /&lt;401&gt;/);
  assert.doesNotMatch(m.html, /<401>/);
});

test("syncEmailRecipients: por defecto y lista", () => {
  assert.deepEqual(syncEmailRecipients(undefined), ["admonlozalalejo@gmail.com"]);
  assert.deepEqual(syncEmailRecipients(" "), ["admonlozalalejo@gmail.com"]);
  assert.deepEqual(syncEmailRecipients("a@b.com, c@d.es;malo"), ["a@b.com", "c@d.es"]);
});
