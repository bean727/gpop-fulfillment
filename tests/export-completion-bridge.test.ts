import { expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
const html = readFileSync(
  new URL("../public/depop-tools/index.html", import.meta.url),
  "utf8",
);
const start = html.indexOf("let workspaceCompletionPending=");
const code = html.slice(start, html.indexOf("</script>", start));
function bridge(seller = false, error = "") {
  const sent: any[] = [],
    elements = new Map<string, any>();
  let receive: any;
  const parent = {
    postMessage: (message: any) => {
      sent.push(message);
      receive({
        source: parent,
        data: {
          type: "gpop:orders-completed",
          id: message.id,
          completed: 1,
          already_completed: 0,
          skipped: 0,
          ...(error ? { error } : {}),
        },
      });
    },
  };
  const context: any = {
    parent,
    window: {
      addEventListener: (_: string, fn: any) => {
        receive = fn;
      },
    },
    location: { search: `?fulfillment=${seller ? "1" : "0"}` },
    URLSearchParams,
    crypto: { randomUUID: () => "batch" },
    setTimeout: () => 1,
    clearTimeout: () => {},
    $: (id: string) => {
      if (!elements.has(id)) elements.set(id, {});
      return elements.get(id);
    },
  };
  runInNewContext(code, context);
  return { context, sent, elements };
}
it("reports exact downloaded page counts by GPOP label ID and ignores external labels", async () => {
  const { context, sent } = bridge();
  await context.completeWorkspaceDownload([
    { workspaceLabelId: "one", workspacePageCount: 2 },
    { workspaceLabelId: "one", workspacePageCount: 2 },
    { workspaceLabelId: "two", workspacePageCount: 3 },
    {},
  ]);
  expect(sent[0].labels).toEqual([
    { id: "one", pages: 2, totalPages: 2 },
    { id: "two", pages: 1, totalPages: 3 },
  ]);
});
it("does not request completion from seller exports", async () => {
  const { context, sent } = bridge(true);
  await context.completeWorkspaceDownload([
    { workspaceLabelId: "one", workspacePageCount: 1 },
  ]);
  expect(sent).toEqual([]);
});
it("keeps a retry option when completion fails after downloading", async () => {
  const { context, elements } = bridge(false, "Network unavailable");
  await context.completeWorkspaceDownload([
    { workspaceLabelId: "one", workspacePageCount: 1 },
  ]);
  expect(elements.get("retry-workspace-completion").hidden).toBe(false);
  expect(elements.get("activity").textContent).toContain("PDF downloaded");
  expect(elements.get("activity").textContent).toContain("Network unavailable");
});
