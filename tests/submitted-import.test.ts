import { expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
const html = readFileSync(
  new URL("../public/depop-tools/index.html", import.meta.url),
  "utf8",
);
const start = html.indexOf("function publishWorkspaceImportState()");
const code = html.slice(
  start,
  html.indexOf("window.addEventListener('message',event=>{", start),
);
const buffer = () => new TextEncoder().encode("%PDF-1.7\nexample").buffer;
const orderItems = [
  {
    id: "item",
    productId: "product",
    name: "Silver Digital Watch",
    variant: "Large",
    code: "W2",
    sku: "WATCH",
    quantity: 2,
    uncredited: true,
  },
];
function importer(pdfPages = 1) {
  const replies: any[] = [],
    importedFiles: File[] = [],
    pages: number[][] = [],
    states: any[] = [];
  const data: any = { labels: [], issues: [] };
  const context: any = {
    ArrayBuffer,
    File,
    F: {
      desc: "Description",
      sku: "SKU",
      buyer: "Buyer",
      size: "Size",
      brand: "Brand",
    },
    serial: 0,
    operation: null,
    data,
    window: {},
    parent: {
      postMessage: (message: any) =>
        message.type === "gpop:import-state"
          ? states.push(message.ids)
          : replies.push(message),
    },
    $: () => ({ textContent: "" }),
    run: async (task: any) => {
      try {
        await task({});
      } catch {}
    },
    issue: (file: string, message: string) =>
      data.issues.push(file + ": " + message),
    cancelled: () => {},
    working: () => {},
    applyMatches: () => {},
    trackDuplicates: () => {},
    importPDF: async (files: File[]) => {
      importedFiles.push(...files);
      for (let n = 1; n <= pdfPages; n++)
        data.labels.push({
          id: n,
          info: { name: "Recipient", geo: {} },
          items: [],
          candidates: [],
        });
    },
    ensure: () => ({
      PDFDocument: {
        create: async () => ({
          embedPng: async () => ({ width: 200, height: 400 }),
          addPage: (dimensions: number[]) => {
            pages.push(dimensions);
            return { drawImage: () => {} };
          },
          save: async () => new Uint8Array(buffer()),
        }),
      },
    }),
  };
  runInNewContext(code, context);
  return { context, replies, importedFiles, pages, states };
}
it("imports a submitted PDF and skips the same ID on retry", async () => {
  const { context, replies, importedFiles } = importer();
  const message = {
    id: "batch",
    files: [
      {
        id: "one",
        name: "RL-123-label.pdf",
        type: "application/pdf",
        buffer: buffer(),
        items: orderItems,
      },
    ],
  };
  await context.importSubmittedLabels(message);
  await context.importSubmittedLabels(message);
  expect(importedFiles).toHaveLength(1);
  expect(replies[0].added).toBe(1);
  expect(replies[1].added).toBe(0);
  expect(replies[1].issues[0]).toContain("Already imported");
});
it("allows importing again after clearing matcher session data", async () => {
  const { context, importedFiles } = importer();
  const message = {
    id: "batch",
    files: [
      {
        id: "one",
        name: "label.pdf",
        type: "application/pdf",
        buffer: buffer(),
        items: orderItems,
      },
    ],
  };
  await context.importSubmittedLabels(message);
  context.data.workspaceImports = undefined;
  context.data.labels = [];
  await context.importSubmittedLabels(message);
  expect(importedFiles).toHaveLength(2);
});
it("converts photo labels to PDF pages before using the existing importer", async () => {
  const { context, pages, importedFiles } = importer();
  await context.importSubmittedLabels({
    id: "photo",
    files: [
      {
        id: "two",
        name: "label.png",
        type: "image/png",
        buffer: new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]).buffer,
        items: orderItems,
      },
    ],
  });
  expect(pages).toEqual([[288, 432]]);
  expect(importedFiles[0].name).toBe("label.pdf");
  expect(importedFiles[0].type).toBe("application/pdf");
});
it("rejects invalid batches and reports busy state without changing imports", async () => {
  const { context, replies, importedFiles } = importer();
  await context.importSubmittedLabels({ id: "empty", files: [] });
  context.operation = {};
  await context.importSubmittedLabels({ id: "busy", files: [] });
  expect(replies[0].error).toContain("1–10");
  expect(replies[1].error).toContain("busy");
  expect(importedFiles).toHaveLength(0);
});

it("assigns the exact fulfillment item and quantity across PDF pages without importing sales", async () => {
  const { context, replies } = importer(2);
  await context.importSubmittedLabels({
    id: "batch",
    files: [
      {
        id: "one",
        name: "label.pdf",
        type: "application/pdf",
        buffer: buffer(),
        items: orderItems,
      },
    ],
  });
  expect(replies[0].added).toBe(2);
  for (const label of context.data.labels) {
    expect(label.status).toBe("Confirmed");
    expect(label.manual).toBe(true);
    expect(label.score).toBe(100);
    expect(label.workspacePageCount).toBe(2);
    expect(label.workspaceLabelId).toBe("one");
    expect(label.items[0]).toMatchObject({
      workspaceName: "Silver Digital Watch",
      workspaceVariant: "Large",
      catalogCode: "W2",
      quantity: 1,
      sku: "WATCH",
    });
  }
  const label = context.data.labels[0];
  runInNewContext(
    html.slice(
      html.indexOf("function applyMatches()"),
      html.indexOf("const status = l =>"),
    ),
    Object.assign(context, {
      packageGroups: () => [],
      assignedIDs: () => new Set(),
      trackingKey: () => "",
    }),
  );
  context.data.sales = [];
  context.data.selected = new Set();
  context.applyMatches();
  expect(label.status).toBe("Confirmed");
  expect(label.items[0].catalogCode).toBe("W2");
});
it("does not import a label without authoritative order items", async () => {
  const { context, replies, importedFiles } = importer();
  await context.importSubmittedLabels({
    id: "missing",
    files: [
      {
        id: "one",
        name: "label.pdf",
        type: "application/pdf",
        buffer: buffer(),
      },
    ],
  });
  expect(replies[0].error).toContain("fulfillment items");
  expect(importedFiles).toHaveLength(0);
});
it("keeps the linked items available when reviewing or printing quantities", () => {
  const item = {
    workspaceItem: true,
    workspaceName: "Watch",
    workspaceVariant: "Large",
    quantity: 3,
    catalogCode: "W2",
  };
  const context: any = {
    data: { sales: [] },
    active: { workspaceItems: [{ ...item, id: 1 }] },
    draft: new Set([1]),
    baseItemText: () => "Watch · Large",
  };
  runInNewContext(
    html.slice(
      html.indexOf("function selectableItems()"),
      html.indexOf("function previewItems()") +
        html.slice(html.indexOf("function previewItems()")).indexOf("\n}") +
        2,
    ),
    context,
  );
  expect(context.previewItems()[0].workspaceVariant).toBe("Large");
  runInNewContext(
    html.slice(
      html.indexOf("function itemText(label,s)"),
      html.indexOf("function labelText(label,items)"),
    ),
    context,
  );
  expect(context.itemText({}, item)).toBe("Watch · Large × 3");
});

it("publishes successful imports and resets status when the matcher session is cleared", async () => {
  const { context, states } = importer();
  await context.importSubmittedLabels({
    id: "batch",
    files: [
      {
        id: "one",
        name: "label.pdf",
        type: "application/pdf",
        buffer: buffer(),
        items: orderItems,
      },
    ],
  });
  expect(states.at(-1)).toEqual(["one"]);
  context.data.workspaceImports = undefined;
  context.data.labels = [];
  context.publishWorkspaceImportState();
  expect(states.at(-1)).toEqual([]);
});
it("does not mark failed label imports as imported", async () => {
  const { context, states } = importer();
  context.importPDF = async () => {};
  await context.importSubmittedLabels({
    id: "failed",
    files: [
      {
        id: "broken",
        name: "label.pdf",
        type: "application/pdf",
        buffer: buffer(),
        items: orderItems,
      },
    ],
  });
  expect(states.at(-1)).toEqual([]);
});
it("retains status for successful files when a later file fails", async () => {
  const { context, states } = importer();
  const original = context.importPDF;
  let calls = 0;
  context.importPDF = async (files: File[]) => {
    if (calls++) throw Error("Failed to read");
    return original(files);
  };
  await context.importSubmittedLabels({
    id: "partial",
    files: ["one", "two"].map((id) => ({
      id,
      name: id + ".pdf",
      type: "application/pdf",
      buffer: buffer(),
      items: orderItems,
    })),
  });
  expect(states.at(-1)).toEqual(["one"]);
});

it("distributes four units across four label files even when imported in separate batches",async()=>{
 const {context}=importer();
 const ids=['a','b','c','d'];
 const file=(id:string)=>({id,name:id+'.pdf',type:'application/pdf',buffer:buffer(),orderId:'order',orderLabelIds:ids,items:[{...orderItems[0],quantity:4}]});
 await context.importSubmittedLabels({id:'batch1',files:ids.slice(0,2).map(file)});
 expect(context.data.labels.every((l:any)=>l.status==='Needs review'&&l.items.length===0)).toBe(true);
 await context.importSubmittedLabels({id:'batch2',files:ids.slice(2).map(file)});
 expect(context.data.labels.map((l:any)=>l.items[0].quantity)).toEqual([1,1,1,1]);
 expect(context.data.labels.every((l:any)=>l.status==='Confirmed')).toBe(true);
});
it("does not guess package contents for uneven quantities",async()=>{
 const {context}=importer(3);
 await context.importSubmittedLabels({id:'batch',files:[{id:'a',name:'a.pdf',type:'application/pdf',buffer:buffer(),items:orderItems}]});
 expect(context.data.labels.every((l:any)=>l.status==='Needs review'&&l.items.length===0)).toBe(true);
});
