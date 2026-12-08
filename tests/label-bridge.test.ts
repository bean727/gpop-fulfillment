import { expect, it } from "vitest";
import { matchedLabelFiles } from "../src/labelBridge";
import { routeFromHash } from "../src/domain";
const pdf = () => new TextEncoder().encode("%PDF-1.7\nexample").buffer;
it("opens the integrated tools route", () => {
  expect(routeFromHash("#Depop%20Tools")).toBe("Depop Tools");
});
it("keeps prepared PDF bytes and makes safe upload filenames", async () => {
  const bytes = pdf();
  const [file] = matchedLabelFiles([{ name: "../order.pdf", buffer: bytes }]);
  expect(file.type).toBe("application/pdf");
  expect(file.name).toBe(".._order.pdf");
  expect(new Uint8Array(await file.arrayBuffer())).toEqual(
    new Uint8Array(bytes),
  );
});
it("rejects empty, excessive, oversized and invalid label payloads", () => {
  for (const payload of [
    null,
    [],
    Array(11).fill({ name: "a.pdf", buffer: pdf() }),
    [{ name: "a.pdf", buffer: "not bytes" }],
    [{ name: "a.pdf", buffer: new TextEncoder().encode("<html>bad").buffer }],
    [{ name: "a.pdf", buffer: new ArrayBuffer(10 * 1024 * 1024 + 1) }],
  ]) {
    expect(() => matchedLabelFiles(payload)).toThrow();
  }
});
