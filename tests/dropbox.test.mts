import { test } from "node:test";
import assert from "node:assert/strict";
import { asciiJson, cleanSegment, dropboxPathFor } from "../src/lib/integrations/dropboxPath.ts";

test("dropboxPathFor: carpeta por mes y nombre con fecha y concepto", () => {
  assert.equal(dropboxPathFor("2026-12-03", "ticket.pdf", "Gasolina"), "/2026-12/2026-12-03 - Gasolina - ticket.pdf");
  assert.equal(dropboxPathFor("2026-01-15", "a.jpg", null), "/2026-01/2026-01-15 - a.jpg");
});

test("cleanSegment quita caracteres no válidos", () => {
  assert.equal(cleanSegment('Luz / agua: "enero"?'), "Luz agua enero");
  assert.equal(cleanSegment("nombre. "), "nombre");
});

test("asciiJson escapa acentos para el encabezado de Dropbox", () => {
  const out = asciiJson({ path: "/2026-12/Diseño" });
  assert.ok(/^[\x00-\x7f]*$/.test(out));
  assert.deepEqual(JSON.parse(out), { path: "/2026-12/Diseño" });
});
