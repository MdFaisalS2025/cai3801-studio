// One CSV reader and writer for every file that goes to or comes from Canvas. Pure functions.

/** Which character splits the columns. Canvas writes semicolons for people whose number format needs it. */
function separator(text) {
  const n = { ',': 0, ';': 0, '\t': 0 };
  let quoted = false;
  for (const c of text) {
    if (c === '"') quoted = !quoted;
    else if (quoted) continue;
    else if (c === '\n' || c === '\r') { if (n[','] || n[';'] || n['\t']) break; }
    else if (c in n) n[c] += 1;
  }
  return n[';'] > n[','] ? ';' : n['\t'] > n[','] ? '\t' : ',';
}

/** Rows of cells. Handles a byte order mark, quoted cells, doubled quotes, line breaks inside quotes and any line ending. Empty lines are dropped. */
export function parseCsv(text) {
  const t = String(text ?? '').replace(/^\uFEFF/, ''), sep = separator(t);
  const rows = [];
  let row = [], cell = '', quoted = false;
  const endRow = () => { row.push(cell); cell = ''; if (row.some((x) => x.trim())) rows.push(row); row = []; };
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (quoted) { if (c !== '"') cell += c; else if (t[i + 1] === '"') { cell += '"'; i++; } else quoted = false; }
    else if (c === '"' && cell === '') quoted = true;
    else if (c === sep) { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && t[i + 1] === '\n') i++; endRow(); }
    else cell += c;
  }
  if (cell || row.length) endRow();
  return rows;
}

/** CSV text exactly as given: cells are quoted when they need it and never changed. Use safeCell for text a person typed. */
export function toCsv(rows) {
  const cell = (v) => { const s = String(v ?? ''); return /[",;\t\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  return rows.map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n';
}

/** Text a spreadsheet would run as a formula gets a leading apostrophe. Everything else stays as it is. */
export function safeCell(v) { const s = String(v ?? ''); return /^\s*[=+\-@\t\r]/.test(s) ? `'${s}` : s; }
