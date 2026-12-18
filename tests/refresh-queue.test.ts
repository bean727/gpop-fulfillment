import { expect, it, vi } from "vitest";
import { createRefreshQueue } from "../src/refreshQueue";
function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((done) => (resolve = done));
  return { promise, resolve };
}
it("shares overlapping background reads", async () => {
  const pending = deferred(),
    fetch = vi.fn(() => pending.promise),
    refresh = createRefreshQueue(fetch);
  const first = refresh(),
    second = refresh(),
    third = refresh();
  expect(first).toBe(second);
  expect(second).toBe(third);
  await Promise.resolve();
  expect(fetch).toHaveBeenCalledTimes(1);
  pending.resolve();
  await first;
});
it("refreshes again after an intervening save, coalescing several save refreshes", async () => {
  const pending = deferred(),
    fetch = vi
      .fn()
      .mockImplementationOnce(() => pending.promise)
      .mockResolvedValue(undefined),
    refresh = createRefreshQueue(fetch);
  const first = refresh();
  await Promise.resolve();
  refresh(true);
  refresh(true);
  refresh();
  pending.resolve();
  await first;
  expect(fetch).toHaveBeenCalledTimes(2);
});
it("a failure does not prevent a later retry", async () => {
  const fetch = vi
      .fn()
      .mockRejectedValueOnce(Error("offline"))
      .mockResolvedValue(undefined),
    refresh = createRefreshQueue(fetch);
  await expect(refresh()).rejects.toThrow("offline");
  await refresh();
  expect(fetch).toHaveBeenCalledTimes(2);
});
