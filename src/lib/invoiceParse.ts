/**
 * Mejora 8: saca la fecha y el importe total del texto de una factura española.
 * Funciones puras (se prueban en tests/invoiceParse.test.mts).
 */

const MONTHS: Record<string, number> = {
  enero: 1, febrero: 2, marzo: 3, abril: 4, mayo: 5, junio: 6, julio: 7,
  agosto: 8, septiembre: 9, setiembre: 9, octubre: 10, noviembre: 11, diciembre: 12,
  ene: 1, feb: 2, mar: 3, abr: 4, may: 5, jun: 6, jul: 7, ago: 8, sep: 9, sept: 9, oct: 10, nov: 11, dic: 12,
};

function iso(y: number, m: number, d: number): string | null {
  if (y < 100) y += 2000;
  if (y < 2000 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return null;
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCMonth() !== m - 1) return null;
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

/** Todas las fechas que aparecen en una línea, en formato YYYY-MM-DD. */
export function findDates(line: string): string[] {
  const out: string[] = [];
  const l = line.toLowerCase();
  for (const m of l.matchAll(/\b(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{2}|\d{4})\b/g)) {
    const d = iso(Number(m[3]), Number(m[2]), Number(m[1]));
    if (d) out.push(d);
  }
  for (const m of l.matchAll(/\b(\d{4})[/.\-](\d{1,2})[/.\-](\d{1,2})\b/g)) {
    const d = iso(Number(m[1]), Number(m[2]), Number(m[3]));
    if (d) out.push(d);
  }
  for (const m of l.matchAll(/\b(\d{1,2})\s*(?:de\s+)?([a-záéíóú]{3,10})\.?\s*(?:de\s+|del\s+)?(\d{4})\b/g)) {
    const month = MONTHS[m[2].normalize("NFD").replace(/[̀-ͯ]/g, "")];
    if (month) {
      const d = iso(Number(m[3]), month, Number(m[1]));
      if (d) out.push(d);
    }
  }
  return out;
}

/** "1.234,56" / "1234,56" / "1,234.56" / "45.30" -> número. */
export function parseMoney(raw: string): number | null {
  let s = raw.replace(/[€\s]/g, "");
  const lastComma = s.lastIndexOf(",");
  const lastDot = s.lastIndexOf(".");
  if (lastComma > lastDot) s = s.replace(/\./g, "").replace(",", ".");
  else s = s.replace(/,/g, "");
  const n = Number(s);
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : null;
}

/** Importes con dos decimales que aparecen en una línea. */
export function findAmounts(line: string): number[] {
  const out: number[] = [];
  for (const m of line.matchAll(/-?\d{1,3}(?:[.\s]\d{3})*,\d{2}(?!\d)|-?\d{1,3}(?:,\d{3})*\.\d{2}(?!\d)|-?\d+[.,]\d{2}(?!\d)/g)) {
    const n = parseMoney(m[0]);
    if (n !== null && n > 0 && n < 1e8) out.push(n);
  }
  return out;
}

export type InvoiceGuess = { date: string | null; amount: number | null };

export function parseInvoiceText(text: string): InvoiceGuess {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.replace(/\s+/g, " ").trim())
    .filter(Boolean);

  // Fecha: primero la que va junto a "fecha" (sin "vencimiento"), si no la primera que aparezca.
  let date: string | null = null;
  for (let i = 0; i < lines.length && !date; i++) {
    const l = lines[i].toLowerCase();
    if (/fecha|date|emisi[oó]n|expedici[oó]n/.test(l) && !/venc|caduc|entrega|pago/.test(l)) {
      date = findDates(lines[i])[0] ?? findDates(lines[i + 1] ?? "")[0] ?? null;
    }
  }
  if (!date) {
    for (const l of lines) {
      const d = findDates(l)[0];
      if (d) {
        date = d;
        break;
      }
    }
  }

  // Importe: la línea de "total" más fiable; si no, el mayor importe del documento.
  const scored: { amount: number; score: number; index: number }[] = [];
  lines.forEach((line, index) => {
    const l = line.toLowerCase();
    if (!/total|importe|a pagar|amount/.test(l)) return;
    if (/sub\s?total|base imponible|total iva|total cuota|unidades|art[ií]culos/.test(l)) return;
    let amounts = findAmounts(line);
    if (amounts.length === 0) amounts = findAmounts(lines[index + 1] ?? "");
    if (amounts.length === 0) return;
    let score = 1;
    if (/total\s*(factura|a pagar|eur|€|importe|\(|:|$)|importe total|total a pagar|total factura/.test(l)) score = 3;
    else if (/total/.test(l)) score = 2;
    scored.push({ amount: amounts[amounts.length - 1], score, index });
  });
  let amount: number | null = null;
  if (scored.length > 0) {
    scored.sort((a, b) => b.score - a.score || b.amount - a.amount || b.index - a.index);
    amount = scored[0].amount;
  } else {
    const all = lines.flatMap(findAmounts);
    amount = all.length ? Math.max(...all) : null;
  }

  return { date, amount };
}
