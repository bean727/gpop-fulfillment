import { expect, it, vi } from "vitest";
vi.mock("../src/api", () => ({ db: null }));
import { submittedLabels, submittedLabelType } from "../src/SubmittedLabels";
const orders = [
  {
    id: "open",
    seller_id: "seller",
    reference: "RL-123",
    marketplace: "Depop",
    marketplace_order_id: "DEP-9",
    status: "pending_review",
    created_at: "2026-12-08",
  },
  {
    id: "shipped",
    seller_id: "seller",
    reference: "RL-456",
    status: "shipped",
    created_at: "2026-12-07",
  },
  {
    id: "deleted",
    seller_id: "seller",
    status: "pending_review",
    deleted_at: "2026-12-08",
    created_at: "2026-12-06",
  },
];
const labels = [
  { id: "one", request_id: "open", name: "label.pdf" },
  { id: "two", request_id: "shipped", name: "photo.png" },
  { id: "three", request_id: "deleted", name: "deleted.pdf" },
  { id: "unknown", request_id: "inaccessible", name: "hidden.pdf" },
];
const people = [
  { id: "seller", name: "Sample Seller", email: "sample@example.com" },
];
it("only lists labels attached to accessible nondeleted orders", () => {
  expect(
    submittedLabels(labels, orders, people, "", false).map((label) => label.id),
  ).toEqual(["one"]);
  expect(
    submittedLabels(labels, orders, people, "", true).map((label) => label.id),
  ).toEqual(["one", "two"]);
});
it("searches order references, sellers, and marketplace order IDs", () => {
  for (const query of [
    "rl-123",
    "sample seller",
    "sample@example.com",
    "dep-9",
    "label.pdf",
  ])
    expect(
      submittedLabels(labels, orders, people, query, false).map(
        (label) => label.id,
      ),
    ).toEqual(["one"]);
  expect(submittedLabels(labels, orders, people, "missing", true)).toHaveLength(
    0,
  );
});
it("detects file formats from the submitted bytes", () => {
  expect(
    submittedLabelType(new TextEncoder().encode("%PDF-1.7").buffer).type,
  ).toBe("application/pdf");
  expect(
    submittedLabelType(new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]).buffer)
      .type,
  ).toBe("image/png");
  expect(
    submittedLabelType(new Uint8Array([255, 216, 255, 224]).buffer).type,
  ).toBe("image/jpeg");
  for (const bytes of [
    new ArrayBuffer(0),
    new ArrayBuffer(10 * 1024 * 1024 + 1),
    new TextEncoder().encode("<html>not a label").buffer,
  ])
    expect(() => submittedLabelType(bytes)).toThrow();
});
