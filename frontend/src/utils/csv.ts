type Cell = string | number | boolean | null | undefined;

function escapeCell(v: Cell): string {
  const s = v == null ? '' : String(v);
  if (/[",\n\r;]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

export function exportCSV(filename: string, headers: string[], rows: Cell[][]): void {
  const bom  = '﻿'; // UTF-8 BOM — nécessaire pour Excel
  const body = [
    headers.map(escapeCell).join(';'),
    ...rows.map(r => r.map(escapeCell).join(';')),
  ].join('\r\n');

  const blob = new Blob([bom + body], { type: 'text/csv;charset=utf-8;' });
  const url  = URL.createObjectURL(blob);
  const a    = Object.assign(document.createElement('a'), { href: url, download: filename });
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function csvFilename(prefix: string): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${prefix}_${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}.csv`;
}
