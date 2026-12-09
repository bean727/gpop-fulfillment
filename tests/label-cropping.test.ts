import { expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import * as PDFLib from "pdf-lib";

const context: any = {};
new Function(
  "globalThis",
  readFileSync(new URL("../public/label-crop.js", import.meta.url), "utf8"),
)(context);
const crop = context.GPOPLabelCrop;

it("warns about full pages, screenshots and excessive margins without flagging ordinary 4 by 6 labels", () => {
  expect(crop.warning(400, 600)).toBe("");
  expect(crop.warning(612, 792)).toContain("full-page");
  expect(crop.warning(390, 844)).toContain("extra content");
  expect(
    crop.warning(400, 600, { left: 0.2, right: 0.8, top: 0, bottom: 1 }),
  ).toContain("large margins");
});

it("converts crop corners through shifted and rotated PDF coordinates", () => {
  const rect = { left: 0.1, top: 0.2, right: 0.9, bottom: 0.8 };
  const shifted = {
    width: 400,
    height: 600,
    convertToPdfPoint: (x: number, y: number) => [x + 20, 650 - y],
  };
  expect(crop.pdfBounds(shifted, rect)).toEqual({
    x: 60,
    y: 170,
    width: 320,
    height: 360,
  });
  const rotated = {
    width: 600,
    height: 400,
    convertToPdfPoint: (x: number, y: number) => [y + 20, x + 30],
  };
  expect(crop.pdfBounds(rotated, rect)).toEqual({
    x: 100,
    y: 90,
    width: 240,
    height: 480,
  });
  expect(() =>
    crop.pdfBounds(shifted, { left: 0, top: 0, right: 0, bottom: 1 }),
  ).toThrow();
});

it("crops PDFs without rasterizing and preserves untouched pages", async () => {
  const source = await PDFLib.PDFDocument.create();
  source.addPage([612, 792]).drawText("Barcode label stays vector");
  source.addPage([400, 600]).drawText("Untouched page");
  const bytes = await source.save();
  const crops = new Map([[0, { x: 60, y: 80, width: 400, height: 600 }]]);
  const result = await PDFLib.PDFDocument.load(
    await crop.cropPdfBytes(bytes, crops, PDFLib),
  );
  expect(result.getPageCount()).toBe(2);
  expect(result.getPage(0).getCropBox()).toEqual(crops.get(0));
  expect(result.getPage(0).getMediaBox()).toEqual(crops.get(0));
  expect(result.getPage(1).getSize()).toEqual({ width: 400, height: 600 });
  const resources = result.getPage(0).node.Resources();
  expect(resources?.has(PDFLib.PDFName.of("Font"))).toBe(true);
  const single = await PDFLib.PDFDocument.load(
    await crop.cropPdfBytes(bytes, crops, PDFLib, 1),
  );
  expect(single.getPageCount()).toBe(1);
  expect(single.getPage(0).getSize()).toEqual({ width: 400, height: 600 });
});

const html = readFileSync(
  new URL("../public/depop-tools/index.html", import.meta.url),
  "utf8",
);
const bridge = html.slice(
  html.indexOf("async function cropToolLabel("),
  html.indexOf("async function importFiles("),
);
function tool(canceled = false) {
  const original = {
    name: "label.pdf",
    bytes: new Uint8Array([1]),
    count: 1,
    key: "original",
  };
  const replacement = {
    name: "label-cropped.pdf",
    bytes: new Uint8Array([2]),
    count: 1,
    key: "crop",
    doc: { destroy: async () => {} },
  };
  const label: any = {
    source: original,
    n: 2,
    info: { name: "Recipient" },
    cropWarning: "Review",
    items: [{ id: "B3", quantity: 2 }],
    workspaceLabelId: "uploaded-id",
    workspacePageCount: 3,
    status: "Confirmed",
  };
  const state: any = {
    data: { labels: [label], pdf: [original], pdfSeen: new Set(["original"]) },
    operation: null,
    File,
    active: null,
    run: async (fn: any) => fn({}),
    cancelled: () => {},
    pdfEngine: () => ({}),
    ensure: () => ({}),
    applyMatches: () => {},
    clearPreview: () => {},
    $: () => ({}),
    GPOPLabelCrop: {
      edit: async () =>
        canceled ? null : new File(["crop"], "label-cropped.pdf"),
    },
    importPDF: async () => {
      state.data.labels.push({
        source: replacement,
        n: 1,
        info: { name: "Cropped recipient" },
        error: "",
      });
      state.data.pdf.push(replacement);
      state.data.pdfSeen.add("crop");
    },
  };
  runInNewContext(bridge, state);
  return { state, label, original };
}
it("keeps order assignments and page coverage through crop and restore", async () => {
  const { state, label, original } = tool();
  await state.cropToolLabel(label);
  expect(label.workspaceLabelId).toBe("uploaded-id");
  expect(label.workspacePageCount).toBe(3);
  expect(label.items).toEqual([{ id: "B3", quantity: 2 }]);
  expect(label.n).toBe(1);
  expect(label.cropWarning).toBe("");
  expect(original.count).toBe(0);
  expect(state.data.labels).toHaveLength(1);
  await state.restoreToolLabel(label);
  expect(label.source).toBe(original);
  expect(label.n).toBe(2);
  expect(label.cropWarning).toBe("Review");
  expect(original.count).toBe(1);
  expect(state.data.pdfSeen.has("crop")).toBe(false);
});
it("canceling leaves the original label and assignments unchanged", async () => {
  const { state, label, original } = tool(true);
  await state.cropToolLabel(label);
  expect(label.source).toBe(original);
  expect(label.cropOriginal).toBeUndefined();
  expect(state.data.labels).toHaveLength(1);
  expect(original.count).toBe(1);
});
