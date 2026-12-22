export const MAX_LABEL_BYTES = 10 * 1024 * 1024;
export function vintedLabelURL(input: string): URL {
  let url: URL;
  try { url = new URL(input.trim().replace(/\\&/g, "&")); }
  catch { throw new Error("Paste the full Vinted PDF label link."); }
  if (url.href.length > 20000 || url.protocol !== "https:" || url.username || url.password || url.port ||
      url.hostname !== "svc-shipping-labels.s3.eu-central-1.amazonaws.com" || url.pathname === "/" || url.hash) {
    throw new Error("Use a direct Vinted shipping-label PDF link.");
  }
  return url;
}
export function labelFilename(disposition: string | null): string {
  const value = disposition || "";
  const extended = value.match(/filename\*\s*=\s*UTF-8''([^;]+)/i);
  const plain = value.match(/filename\s*=\s*"([^"]+)"/i) || value.match(/filename\s*=\s*([^;]+)/i);
  let name = extended?.[1] || plain?.[1] || "shipping-label.pdf";
  try { if (extended) name = decodeURIComponent(name); } catch { name = "shipping-label.pdf"; }
  name = name.split(/[\\/]/).at(-1)!.replace(/[^a-zA-Z0-9._ -]/g, "_").replace(/^\.+/, "").trim().slice(0, 120);
  return name && /\.pdf$/i.test(name) ? name : "shipping-label.pdf";
}
export async function boundedBytes(body: ReadableStream<Uint8Array> | null, maximum: number): Promise<Uint8Array> {
  if (!body) throw new Error("The link returned an empty file.");
  const reader = body.getReader(), chunks: Uint8Array[] = []; let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read(); if (done) break;
      size += value.byteLength;
      if (size > maximum) { await reader.cancel(); throw new Error("The PDF must be 10 MB or smaller."); }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  const result = new Uint8Array(size); let offset = 0;
  for (const chunk of chunks) { result.set(chunk, offset); offset += chunk.byteLength; }
  return result;
}
export function isPDF(bytes: Uint8Array): boolean {
  return /%PDF-(?:1\.[0-9]|2\.[0-9])/.test(new TextDecoder().decode(bytes.subarray(0, 1024)));
}
