export async function importLabelQueue<T, F>(
  items: T[],
  options: {
    prepare: (item: T) => Promise<F>;
    importBatch: (files: F[]) => Promise<{ added: number; issues: string[] }>;
    shouldStop: () => boolean;
    progress: (processed: number, total: number) => void;
  },
) {
  let added = 0,
    processed = 0;
  const issues: string[] = [];
  for (let offset = 0; offset < items.length; offset += 10) {
    if (options.shouldStop()) break;
    const batch = items.slice(offset, offset + 10),
      files: F[] = [];
    for (const item of batch) {
      try {
        files.push(await options.prepare(item));
      } catch (error) {
        issues.push(
          error instanceof Error ? error.message : "Could not prepare a label.",
        );
      }
    }
    if (files.length) {
      try {
        const result = await options.importBatch(files);
        added += result.added;
        issues.push(...result.issues);
      } catch (error) {
        issues.push(
          error instanceof Error
            ? error.message
            : "The import stopped. Review the matcher before retrying.",
        );
        return { added, processed, issues, stopped: true };
      }
    }
    processed += batch.length;
    options.progress(processed, items.length);
  }
  return { added, processed, issues, stopped: processed < items.length };
}
