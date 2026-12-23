import { expect, it, vi } from "vitest";
import {
  validShippingPreferences,
  rememberShippingItem,
} from "../src/shippingPreferences";
import { uploadShippingLabels } from "../src/shippingUploads";
it("keeps favorites, recent products and presets bounded and rejects malformed or duplicate bundle items", () => {
  const preferences = validShippingPreferences({
    favorites: ["a", "a", null],
    recent: Array.from({ length: 30 }, (_, i) => String(i)),
    presets: [
      {
        id: "good",
        name: "Two items",
        uncredited: true,
        items: [
          { vid: "a", quantity: 1 },
          { vid: "b", quantity: 2 },
        ],
      },
      {
        id: "bad",
        name: "Duplicates",
        uncredited: true,
        items: [
          { vid: "a", quantity: 1 },
          { vid: "a", quantity: 2 },
        ],
      },
    ],
  });
  expect(preferences.favorites).toEqual(["a"]);
  expect(preferences.recent).toHaveLength(12);
  expect(preferences.presets.map((p) => p.id)).toEqual(["good"]);
  expect(rememberShippingItem(preferences, "4").recent.slice(0, 3)).toEqual([
    "4",
    "0",
    "1",
  ]);
  expect(validShippingPreferences(null).marketplace).toBe("Vinted");
});
it("retries a failed upload without sending successful label files again and reports per-file state", async () => {
  const files = [
      new File(["1"], "one.pdf"),
      new File(["2"], "two.pdf"),
      new File(["3"], "three.pdf"),
    ],
    uploaded: { path: string; name: string }[] = [],
    progress = vi.fn();
  const send = vi
    .fn()
    .mockResolvedValueOnce("one")
    .mockRejectedValueOnce(new Error("offline"))
    .mockResolvedValueOnce("two")
    .mockResolvedValueOnce("three");
  await expect(
    uploadShippingLabels(files, uploaded, send, progress),
  ).rejects.toThrow("offline");
  expect(uploaded).toEqual([{ path: "one", name: "one.pdf" }]);
  expect(progress).toHaveBeenLastCalledWith(["uploaded", "failed", "ready"]);
  await uploadShippingLabels(files, uploaded, send, progress);
  expect(send.mock.calls.map((call) => call[0].name)).toEqual([
    "one.pdf",
    "two.pdf",
    "two.pdf",
    "three.pdf",
  ]);
  expect(progress).toHaveBeenLastCalledWith([
    "uploaded",
    "uploaded",
    "uploaded",
  ]);
});
import { validShippingDraft } from "../src/shippingDrafts";
it("recovers real label files and the original request key, but rejects corrupt or oversized drafts", () => {
  const file = new File(["%PDF-test"], "label.pdf", {
    type: "application/pdf",
  });
  const draft = {
    vid: "watch",
    quantity: 2,
    uncredited: true,
    bundleItems: [],
    files: [file],
    originalFiles: [file],
    marketplace: "Vinted",
    orderId: "",
    notes: "",
    idempotencyKey: "10000000-0000-0000-0000-000000000088",
    uploaded: [{ path: "own/label.pdf", name: "label.pdf" }],
  };
  expect(validShippingDraft(draft)).toBe(true);
  expect(
    validShippingDraft({
      ...draft,
      files: [{ name: "label.pdf", type: "application/pdf", size: 10 }],
    }),
  ).toBe(false);
  expect(
    validShippingDraft({
      ...draft,
      uploaded: [{ path: "own/label.pdf", name: "other.pdf" }],
    }),
  ).toBe(false);
});
