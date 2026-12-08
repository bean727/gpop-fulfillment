import { validLabel } from "./domain";

// Validate files passed from the isolated matcher before opening fulfillment.
export function matchedLabelFiles(payload: unknown): File[] {
  if (!Array.isArray(payload) || payload.length < 1 || payload.length > 10)
    throw new Error("Choose 1–10 confirmed labels to send to fulfillment.");
  return payload.map((entry) => {
    if (
      !entry ||
      typeof entry.name !== "string" ||
      !(entry.buffer instanceof ArrayBuffer)
    )
      throw new Error("The prepared label could not be read.");
    const bytes = new Uint8Array(entry.buffer);
    const file = new File(
      [entry.buffer],
      entry.name.replace(/[/\\]/g, "_").slice(0, 180),
      {
        type: "application/pdf",
      },
    );
    if (
      !validLabel(file) ||
      String.fromCharCode(...bytes.subarray(0, 5)) !== "%PDF-"
    )
      throw new Error("Each label must be a PDF up to 10 MB.");
    return file;
  });
}
