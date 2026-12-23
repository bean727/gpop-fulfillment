export function csvText(rows: unknown[][]) {
  const cell = (value: unknown) => {
    let text = String(value ?? "");
    if (typeof value !== "number" && /^[\s]*[=+\-@]|^[\t\r\n]/.test(text))
      text = "'" + text;
    return '"' + text.replaceAll('"', '""') + '"';
  };
  return "\uFEFF" + rows.map((row) => row.map(cell).join(",")).join("\r\n");
}
export function downloadCSV(name: string, rows: unknown[][]) {
  const url = URL.createObjectURL(
      new Blob([csvText(rows)], { type: "text/csv;charset=utf-8" }),
    ),
    anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = name;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
