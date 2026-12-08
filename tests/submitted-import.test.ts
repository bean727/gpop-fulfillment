import { expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
const html = readFileSync(
  new URL("../public/depop-tools/index.html", import.meta.url),
  "utf8",
);
const start = html.indexOf("async function importSubmittedLabels(");
const code = html.slice(
  start,
  html.indexOf("window.addEventListener('message',event=>{", start),
);
const buffer = () => new TextEncoder().encode("%PDF-1.7\nexample").buffer;
function importer() {
  const replies: any[] = [],
    importedFiles: File[] = [],
    pages: number[][] = [];
  const data: any = { labels: [], issues: [] };
  const context: any = {
    ArrayBuffer,
    File,
    operation: null,
    data,
    parent: { postMessage: (message: any) => replies.push(message) },
    $: () => ({ textContent: "" }),
    run: async (task: any) => {
      try {
        await task({});
      } catch {}
    },
    issue: (file: string, message: string) =>
      data.issues.push(file + ": " + message),
    cancelled: () => {},
    working: () => {},
    applyMatches: () => {},
    trackDuplicates: () => {},
    importPDF: async (files: File[]) => {
      importedFiles.push(...files);
      data.labels.push({ items: [], candidates: [] });
    },
    ensure: () => ({
      PDFDocument: {
        create: async () => ({
          embedPng: async () => ({ width: 200, height: 400 }),
          addPage: (dimensions: number[]) => {
            pages.push(dimensions);
            return { drawImage: () => {} };
          },
          save: async () => new Uint8Array(buffer()),
        }),
      },
    }),
  };
  runInNewContext(code, context);
  return { context, replies, importedFiles, pages };
}
it("imports a submitted PDF and skips the same ID on retry", async () => {
  const { context, replies, importedFiles } = importer();
  const message = {
    id: "batch",
    files: [
      {
        id: "one",
        name: "RL-123-label.pdf",
        type: "application/pdf",
        buffer: buffer(),
      },
    ],
  };
  await context.importSubmittedLabels(message);
  await context.importSubmittedLabels(message);
  expect(importedFiles).toHaveLength(1);
  expect(replies[0].added).toBe(1);
  expect(replies[1].added).toBe(0);
  expect(replies[1].issues[0]).toContain("Already imported");
});
it("allows importing again after clearing matcher session data", async () => {
  const { context, importedFiles } = importer();
  const message = {
    id: "batch",
    files: [
      {
        id: "one",
        name: "label.pdf",
        type: "application/pdf",
        buffer: buffer(),
      },
    ],
  };
  await context.importSubmittedLabels(message);
  context.data.workspaceImports = undefined;
  context.data.labels = [];
  await context.importSubmittedLabels(message);
  expect(importedFiles).toHaveLength(2);
});
it("converts photo labels to PDF pages before using the existing importer", async () => {
  const { context, pages, importedFiles } = importer();
  await context.importSubmittedLabels({
    id: "photo",
    files: [
      {
        id: "two",
        name: "label.png",
        type: "image/png",
        buffer: new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]).buffer,
      },
    ],
  });
  expect(pages).toEqual([[288, 432]]);
  expect(importedFiles[0].name).toBe("label.pdf");
  expect(importedFiles[0].type).toBe("application/pdf");
});
it("rejects invalid batches and reports busy state without changing imports", async () => {
  const { context, replies, importedFiles } = importer();
  await context.importSubmittedLabels({ id: "empty", files: [] });
  context.operation = {};
  await context.importSubmittedLabels({ id: "busy", files: [] });
  expect(replies[0].error).toContain("1–10");
  expect(replies[1].error).toContain("busy");
  expect(importedFiles).toHaveLength(0);
});
