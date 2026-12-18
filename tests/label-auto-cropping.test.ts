import { expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import * as PDFLib from "pdf-lib";
const root: any = {};
new Function(
  "globalThis",
  readFileSync(new URL("../public/label-crop.js", import.meta.url), "utf8"),
)(root);
const crop = root.GPOPLabelCrop;
const view = {
  width: 792,
  height: 612,
  convertToPdfPoint: (x: number, y: number) => [x, 612 - y],
};
const sampleBounds = {
  left: 50 / 1100,
  right: 451 / 1100,
  top: 125 / 850,
  bottom: 726 / 850,
};
it("recognizes the supplied landscape-letter layout and allows small size differences with a protective margin", () => {
  const plan = crop.autoCropPlan(view, sampleBounds);
  expect(plan).toMatchObject({ targetWidth: 288, targetHeight: 432 });
  expect(plan.x).toBeLessThan(sampleBounds.left * 792);
  expect(plan.x + plan.width).toBeGreaterThan(sampleBounds.right * 792);
  expect(plan.y).toBeLessThan((1 - sampleBounds.bottom) * 612);
  expect(plan.y + plan.height).toBeGreaterThan((1 - sampleBounds.top) * 612);
  expect(plan.width / plan.height).toBeCloseTo(2 / 3);
  expect(
    crop.autoCropPlan(view, {
      left: 0.05,
      right: 0.05 + 300 / 792,
      top: 0.1,
      bottom: 0.1 + 450 / 612,
    }),
  ).not.toBeNull();
});
it("does not crop normal labels, full-page instructions, multiple-label layouts, receipts or edge-clipped candidates", () => {
  expect(
    crop.autoCropPlan({ ...view, width: 288, height: 432 }, sampleBounds),
  ).toBeNull();
  expect(
    crop.autoCropPlan(view, {
      left: 0.05,
      right: 0.95,
      top: 0.05,
      bottom: 0.95,
    }),
  ).toBeNull();
  expect(
    crop.autoCropPlan(view, {
      left: 0.05,
      right: 0.82,
      top: 0.15,
      bottom: 0.85,
    }),
  ).toBeNull();
  expect(
    crop.autoCropPlan(view, { left: 0.05, right: 0.2, top: 0.1, bottom: 0.9 }),
  ).toBeNull();
  expect(
    crop.autoCropPlan(view, {
      left: 0,
      right: 288 / 792,
      top: 0.1,
      bottom: 0.1 + 432 / 612,
    }),
  ).toBeNull();
});
it("normalizes selected pages to 4x6 without rasterizing or changing other pages", async () => {
  const doc = await PDFLib.PDFDocument.create();
  doc.addPage([792, 612]).drawText("Vector label", { x: 50, y: 400 });
  doc.addPage([288, 432]).drawText("Already normal");
  const plans = new Map([[0, crop.autoCropPlan(view, sampleBounds)]]);
  const output = await PDFLib.PDFDocument.load(
    await crop.normalizedPdfBytes(await doc.save(), plans, PDFLib),
  );
  expect(output.getPageCount()).toBe(2);
  expect(output.getPage(0).getSize()).toEqual({ width: 288, height: 432 });
  expect(output.getPage(1).getSize()).toEqual({ width: 288, height: 432 });
  expect(
    output.getPage(0).node.Resources()?.has(PDFLib.PDFName.of("XObject")),
  ).toBe(true);
  expect(
    crop.warning(288, 432, {
      left: 0.01,
      right: 0.99,
      top: 0.01,
      bottom: 0.99,
    }),
  ).toBe("");
});
it("handles rotated label pages in display coordinates", async () => {
  const rotated = {
    width: 612,
    height: 792,
    convertToPdfPoint: (x: number, y: number) => [y, x],
  };
  const plan = crop.autoCropPlan(rotated, {
    left: 90 / 612,
    right: 522 / 612,
    top: 36 / 792,
    bottom: 324 / 792,
  });
  expect(plan).toMatchObject({ targetWidth: 432, targetHeight: 288 });
  const doc = await PDFLib.PDFDocument.create();
  const page = doc.addPage([792, 612]);
  page.setRotation(PDFLib.degrees(90));
  page.drawText("Rotated label", { x: 60, y: 400 });
  const output = await PDFLib.PDFDocument.load(
    await crop.normalizedPdfBytes(
      await doc.save(),
      new Map([[0, plan]]),
      PDFLib,
    ),
  );
  expect(output.getPage(0).getSize()).toEqual({ width: 432, height: 288 });
  expect(output.getPage(0).getRotation().angle).toBe(0);
});
it("imports prepared bytes, preserves original duplicate identity and suppresses only the successfully cropped page warning", async () => {
  const html = readFileSync(
    new URL("../public/depop-tools/index.html", import.meta.url),
    "utf8",
  );
  const code = html.slice(
    html.indexOf("async function importPDF("),
    html.indexOf("async function cropToolLabel("),
  );
  const normalized = new Uint8Array([9, 8, 7]),
    destroy = vi.fn(async () => {});
  const doc = {
    numPages: 1,
    getPage: async () => ({
      getTextContent: async () => ({}),
      cleanup: () => {},
    }),
    destroy,
  };
  const state: any = {
    pdfEngine: () => {},
    cancelled: () => {},
    working: () => {},
    tick: async () => {},
    fingerprint: async () => "original-hash",
    loadPDF: () => ({ promise: Promise.resolve(doc) }),
    ensure: () => ({}),
    serial: 0,
    prefs: { mode: "size" },
    parseLabel: () => ({ name: "Recipient", lines: ["Street"], zip: "12345" }),
    textRows: () => [],
    data: { pdfSeen: new Set(), pdf: [], labels: [] },
    issue: () => {},
    GPOPLabelCrop: {
      autoCropDocument: async () => ({ bytes: normalized, pages: [1] }),
      inspectPage: async () => "Large margins",
    },
  };
  runInNewContext(code, state);
  await state.importPDF([new File(["%PDF-test"], "label.pdf")], {});
  expect(state.data.labels).toHaveLength(1);
  expect(state.data.labels[0].cropWarning).toBe("");
  expect(state.data.labels[0].source.bytes).toBe(normalized);
  expect(state.data.labels[0].source.key).toBe("original-hash");
  expect(state.data.labels[0].source.autoCroppedPages).toEqual([1]);
});

it("turns sideways 4x6 pages upright without rotating portrait labels or full sheets",async()=>{
 const doc=await PDFLib.PDFDocument.create();doc.addPage([432,288]);doc.addPage([288,432]);doc.addPage([792,612]);
 const result=await crop.autoOrientDocument(await doc.save(),PDFLib);
 expect(result.pages).toEqual([1]);
 const output=await PDFLib.PDFDocument.load(result.bytes);
 expect(output.getPages().map(p=>p.getRotation().angle)).toEqual([270,0,0]);
 expect((await crop.autoOrientDocument(result.bytes,PDFLib)).pages).toEqual([]);
});
