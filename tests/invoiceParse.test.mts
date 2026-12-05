import { test } from "node:test";
import assert from "node:assert/strict";
import { findDates, parseInvoiceText, parseMoney } from "../src/lib/invoiceParse.ts";

test("parseMoney entiende formato español e inglés", () => {
  assert.equal(parseMoney("1.234,56"), 1234.56);
  assert.equal(parseMoney("1234,56 €"), 1234.56);
  assert.equal(parseMoney("1,234.56"), 1234.56);
  assert.equal(parseMoney("45.30"), 45.3);
});

test("findDates reconoce varios formatos", () => {
  assert.deepEqual(findDates("Fecha: 05/12/2026"), ["2026-12-05"]);
  assert.deepEqual(findDates("emitida 2026-03-07"), ["2026-03-07"]);
  assert.deepEqual(findDates("Madrid, 5 de diciembre de 2026"), ["2026-12-05"]);
  assert.deepEqual(findDates("31/02/2026"), []);
});

test("factura típica: fecha de emisión y total, ignorando base e IVA", () => {
  const text = `FERRETERÍA LÓPEZ S.L.  CIF B12345678
Factura nº 2026/0456
Fecha factura: 03/11/2026
Fecha vencimiento: 03/12/2026
Tornillos 2 x 3,50 7,00
Base imponible 100,00
IVA 21% 21,00
TOTAL FACTURA 121,00 €`;
  assert.deepEqual(parseInvoiceText(text), { date: "2026-11-03", amount: 121 });
});

test("ticket con total en la línea siguiente y miles con punto", () => {
  const text = `GASOLINERA
05-12-26 10:32
Subtotal 1.000,00
Total a pagar
1.210,00`;
  assert.deepEqual(parseInvoiceText(text), { date: "2026-12-05", amount: 1210 });
});

test("sin palabra total: usa el mayor importe", () => {
  assert.deepEqual(parseInvoiceText("Consumo 12,40\nServicio 30,00"), { date: null, amount: 30 });
});
