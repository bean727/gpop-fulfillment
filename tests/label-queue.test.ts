import { expect, it, vi } from "vitest";
import { importLabelQueue } from "../src/labelQueue";
it("imports a large selection sequentially in groups of ten without preparing the next group early", async () => {
  const events: string[] = [],
    batches: number[][] = [];
  const result = await importLabelQueue(
    Array.from({ length: 23 }, (_, i) => i),
    {
      shouldStop: () => false,
      progress: vi.fn(),
      prepare: async (i) => {
        events.push("prepare " + i);
        return i;
      },
      importBatch: async (files) => {
        batches.push(files);
        events.push("import " + files[0]);
        return { added: files.length, issues: [] };
      },
    },
  );
  expect(batches.map((b) => b.length)).toEqual([10, 10, 3]);
  expect(events.indexOf("import 0")).toBeLessThan(events.indexOf("prepare 10"));
  expect(result).toEqual({
    added: 23,
    processed: 23,
    issues: [],
    stopped: false,
  });
});
it("skips a failed file, reports it and continues the queue", async () => {
  const result = await importLabelQueue([1, 2, 3], {
    shouldStop: () => false,
    progress: vi.fn(),
    prepare: async (i) => {
      if (i === 2) throw Error("Bad label");
      return i;
    },
    importBatch: async (files) => ({ added: files.length, issues: [] }),
  });
  expect(result).toMatchObject({
    added: 2,
    processed: 3,
    issues: ["Bad label"],
    stopped: false,
  });
});
it("stops between batches when requested", async () => {
  let stop = false;
  const prepare = vi.fn(async (i: number) => i);
  const result = await importLabelQueue(
    Array.from({ length: 25 }, (_, i) => i),
    {
      shouldStop: () => stop,
      progress: vi.fn(),
      prepare,
      importBatch: async (files) => {
        stop = true;
        return { added: files.length, issues: [] };
      },
    },
  );
  expect(result).toMatchObject({ added: 10, processed: 10, stopped: true });
  expect(prepare).toHaveBeenCalledTimes(10);
});
it("does not send another batch after an import failure or timeout", async () => {
  const prepare = vi.fn(async (i: number) => i),
    importBatch = vi.fn(async () => {
      throw Error("Import timeout");
    });
  const result = await importLabelQueue(
    Array.from({ length: 21 }, (_, i) => i),
    { shouldStop: () => false, progress: vi.fn(), prepare, importBatch },
  );
  expect(result).toMatchObject({
    added: 0,
    processed: 0,
    stopped: true,
    issues: ["Import timeout"],
  });
  expect(importBatch).toHaveBeenCalledTimes(1);
  expect(prepare).toHaveBeenCalledTimes(10);
});
