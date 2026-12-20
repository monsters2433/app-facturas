import { test } from "node:test";
import assert from "node:assert/strict";
import { amountToInput, isValidIsoDate, monthRange, parseAmount, sanitizeFileName } from "../src/lib/format.ts";
import { csvCell, invoicesToCsv } from "../src/lib/csv.ts";
import { applyHomography, detectDocumentInPixels, homography, jpegToPdf, jpegsToPdf, type Quad } from "../src/lib/scan.ts";

test("format: importes, fechas y nombres", () => {
  assert.equal(parseAmount("1.234,56"), 1234.56);
  assert.equal(parseAmount(""), null);
  assert.ok(Number.isNaN(parseAmount("abc")));
  assert.equal(isValidIsoDate("2026-02-30"), false);
  assert.equal(isValidIsoDate("2024-02-29"), true);
  assert.equal(amountToInput("12.5"), "12,50");
  assert.deepEqual(monthRange("2026-12"), { from: "2026-12-01", to: "2027-01-01" });
  assert.equal(sanitizeFileName("Fáctura 1/2.PDF"), "Factura-1-2.pdf");
});

test("csv: separador ;, BOM y sin fórmulas", () => {
  assert.equal(csvCell("=HYPERLINK()"), "'=HYPERLINK()");
  assert.equal(csvCell('a;"b"'), '"a;""b"""');
  const csv = invoicesToCsv([
    { invoice_date: "2026-12-01", concept: "Gasolina", amount: "45.3", status: "pendiente", file_name: "f.pdf", created_at: "2026-12-01T10:00:00Z" },
  ]);
  assert.ok(csv.startsWith("﻿Fecha;Concepto;"));
  assert.ok(csv.includes("2026-12-01;Gasolina;45,30;Pendiente;f.pdf;2026-12-01"));
});

test("scan: la homografía lleva cada esquina a su sitio", () => {
  const from: Quad = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 200 }, { x: 0, y: 200 }];
  const to: Quad = [{ x: 10, y: 20 }, { x: 120, y: 5 }, { x: 130, y: 210 }, { x: 0, y: 190 }];
  const H = homography(from, to);
  from.forEach((p, i) => {
    const q = applyHomography(H, p);
    assert.ok(Math.abs(q.x - to[i].x) < 1e-6 && Math.abs(q.y - to[i].y) < 1e-6);
  });
});

test("scan: detecta un folio claro sobre fondo oscuro", () => {
  const w = 100, h = 120;
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const inside = x >= 20 && x < 80 && y >= 15 && y < 105;
    const v = inside ? 240 : 50;
    const i = (y * w + x) * 4;
    data[i] = data[i + 1] = data[i + 2] = v;
    data[i + 3] = 255;
  }
  const q = detectDocumentInPixels(data, w, h);
  assert.ok(q);
  assert.ok(Math.abs(q[0].x - 20) < 2 && Math.abs(q[0].y - 15) < 2);
  assert.ok(Math.abs(q[2].x - 79) < 2 && Math.abs(q[2].y - 104) < 2);
});

test("scan: el PDF tiene cabecera, imagen y xref coherente", () => {
  const pdf = jpegToPdf(new Uint8Array([0xff, 0xd8, 0xff, 0xd9]), 10, 20);
  const text = new TextDecoder("latin1").decode(pdf);
  assert.ok(text.startsWith("%PDF-1.4"));
  assert.ok(text.includes("/Subtype /Image /Width 10 /Height 20"));
  const xref = Number(/startxref\n(\d+)/.exec(text)![1]);
  assert.ok(text.slice(xref).startsWith("xref"));
});

test("scan: PDF de varias páginas con xref coherente", () => {
  const jpg = new Uint8Array([0xff, 0xd8, 0xff, 0xd9]);
  const pdf = jpegsToPdf([
    { jpeg: jpg, width: 10, height: 20 },
    { jpeg: jpg, width: 30, height: 40 },
    { jpeg: jpg, width: 50, height: 60 },
  ]);
  const text = new TextDecoder("latin1").decode(pdf);
  assert.ok(text.includes("/Count 3"));
  assert.ok(text.includes("/Kids [3 0 R 6 0 R 9 0 R]"));
  assert.ok(text.includes("/Width 50 /Height 60"));
  const xref = Number(/startxref\n(\d+)/.exec(text)![1]);
  const table = text.slice(xref);
  assert.ok(table.startsWith("xref\n0 12\n"));
  // Cada entrada del xref apunta al "N 0 obj" correspondiente.
  const entries = table.split("\n").slice(3, 12);
  entries.forEach((line, i) => {
    const off = Number(line.slice(0, 10));
    assert.ok(text.slice(off).startsWith(`${i + 1} 0 obj`), `objeto ${i + 1}`);
  });
});
