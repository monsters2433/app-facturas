import { test } from "node:test";
import assert from "node:assert/strict";
import { asciiJson, cleanSegment, DEFAULT_DROPBOX_FOLDER, dropboxPathFor, memberIdFromInfo, pathRootHeaderFor, pathRootNamespaceFor } from "../src/lib/integrations/dropboxPath.ts";

test("dropboxPathFor: carpeta por defecto, nombre con fecha y concepto", () => {
  assert.equal(
    dropboxPathFor("2026-12-03", "ticket.pdf", "Gasolina"),
    "/GESTION DE PROYECTOS/2_Facturas/Recibidas/ALEIX_FACTURAS/2026-12-03 - Gasolina - ticket.pdf",
  );
  assert.equal(dropboxPathFor("2026-01-15", "a.jpg", null, DEFAULT_DROPBOX_FOLDER), `${DEFAULT_DROPBOX_FOLDER}/2026-01-15 - a.jpg`);
});

test("dropboxPathFor: admite otra carpeta con o sin barras", () => {
  assert.equal(dropboxPathFor("2026-02-01", "f.pdf", null, "Facturas/2026/"), "/Facturas/2026/2026-02-01 - f.pdf");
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

test("memberIdFromInfo lee el id de miembro en las dos formas de respuesta", () => {
  assert.equal(memberIdFromInfo([{ ".tag": "member_info", profile: { team_member_id: "dbmid:AAA" } }]), "dbmid:AAA");
  assert.equal(
    memberIdFromInfo({ members_info: [{ ".tag": "member_info", member_info: { profile: { team_member_id: "dbmid:BBB" } } }] }),
    "dbmid:BBB",
  );
  assert.equal(memberIdFromInfo([{ ".tag": "id_not_found" }]), null);
});

test("pathRootHeaderFor envía la raíz del equipo, también si coincide con el espacio personal", () => {
  assert.equal(pathRootHeaderFor("123"), '{".tag":"root","root":"123"}');
  assert.equal(pathRootHeaderFor(undefined), null);
  assert.equal(pathRootHeaderFor(""), null);
});

test("pathRootNamespaceFor apunta a la carpeta de equipo", () => {
  assert.equal(pathRootNamespaceFor("13581024673"), '{".tag":"namespace_id","namespace_id":"13581024673"}');
});
