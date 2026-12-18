export interface Column {
  key: string;
  label: string;
}

const cell = (value: unknown): string => {
  if (value === null || value === undefined) return '';
  let text = String(value);
  // Stop spreadsheet programs from running user-entered text as a formula.
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

export const toCsv = (columns: Column[], rows: Record<string, unknown>[]): string => {
  const lines = [columns.map((c) => cell(c.label)), ...rows.map((row) => columns.map((c) => cell(row[c.key])))];
  // The byte-order mark lets Excel recognise UTF-8.
  return `\uFEFF${lines.map((line) => line.join(',')).join('\r\n')}\r\n`;
};
