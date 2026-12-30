/**
 * CSV that opens cleanly in Excel: UTF-8 with BOM (so ৳, Bangla names etc. show correctly),
 * CRLF line endings, every field quoted, and formula-looking cells neutralised.
 */
export function toCsv(rows: (string | number | null | undefined)[][]): string {
  const cell = (v: string | number | null | undefined) => {
    let s = v === null || v === undefined ? "" : String(v);
    // Phone numbers (+880 1711-000000): ="…" makes Excel keep them as text (no 8.8E+12, no lost "+").
    if (/^\+?[\d\s\-().]{6,}$/.test(s) && /^(\+|0)/.test(s)) return `"=""${s}"""`;
    if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = `'${s}`; // block CSV formula injection
    return `"${s.replace(/"/g, '""')}"`;
  };
  return "﻿" + rows.map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";
}

/** Undoes the two marks toCsv adds (="…" and a leading '), so our own export imports unchanged. */
export const unwrap = (s: string) => s.replace(/^="(.*)"$/, "$1").replace(/^'(?=[=+\-@\t\r])/, "");

export function downloadText(filename: string, text: string, type = "text/csv;charset=utf-8") {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
