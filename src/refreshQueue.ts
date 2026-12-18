// Coalesce reads only. A refresh requested after a write always gets a later read.
export function createRefreshQueue(fetch: () => Promise<void>) {
  let running: Promise<void> | null = null,
    again = false;
  return (fresh = false): Promise<void> => {
    if (running) {
      if (fresh) again = true;
      return running;
    }
    running = Promise.resolve()
      .then(async () => {
        do {
          again = false;
          await fetch();
        } while (again);
      })
      .finally(() => {
        running = null;
      });
    return running;
  };
}
