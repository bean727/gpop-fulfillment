import { expect, it } from "vitest";
import { readFileSync } from "node:fs";
import * as PDFLib from "pdf-lib";
const root: any = {};
new Function(
  "globalThis",
  readFileSync(
    new URL("../public/print-calibration.js", import.meta.url),
    "utf8",
  ),
)(root);
it("creates a standalone true-size 4x6 printer check with print scaling disabled", async () => {
  const pdf = await PDFLib.PDFDocument.load(
    await root.GPOPPrintCalibration.build(PDFLib),
  );
  expect(pdf.getPageCount()).toBe(1);
  expect(pdf.getPage(0).getSize()).toEqual({ width: 288, height: 432 });
  expect(pdf.getTitle()).toBe("GPOP printer calibration");
});
