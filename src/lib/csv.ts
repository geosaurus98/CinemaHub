/** Minimal RFC-4180 CSV parser/serialiser (handles BOM, CRLF, quoted fields, embedded newlines and quotes). */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;
  const src = text.replace(/^﻿/, '');
  for (let i = 0; i < src.length; i++) {
    const ch = src[i]!;
    if (inQuotes) {
      if (ch === '"') {
        if (src[i + 1] === '"') { field += '"'; i++; } else inQuotes = false;
      } else field += ch;
    } else if (ch === '"') inQuotes = true;
    else if (ch === ',') { row.push(field); field = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++;
      row.push(field); field = '';
      if (row.some((c) => c !== '') || row.length > 1) rows.push(row);
      row = [];
    } else field += ch;
  }
  row.push(field);
  if (row.some((c) => c !== '') || row.length > 1) rows.push(row);
  return rows;
}

export interface CsvTable { headers: string[]; rows: Record<string, string>[] }

export function parseCsvTable(text: string): CsvTable {
  const [head, ...rest] = parseCsv(text);
  const headers = (head ?? []).map((h) => h.trim());
  return {
    headers,
    rows: rest.map((r) => Object.fromEntries(headers.map((h, i) => [h, (r[i] ?? '').trim()]))),
  };
}

const needsQuote = /[",\r\n]/;
export function csvField(v: unknown): string {
  const s = v == null ? '' : String(v);
  // Neutralise spreadsheet formula injection for text that starts with a formula character.
  const safe = /^[=+\-@]/.test(s) && Number.isNaN(Number(s)) ? `'${s}` : s;
  return needsQuote.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export function toCsv(headers: string[], rows: unknown[][]): string {
  return [headers.map(csvField).join(','), ...rows.map((r) => r.map(csvField).join(','))].join('\r\n') + '\r\n';
}
