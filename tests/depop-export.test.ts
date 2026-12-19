import { expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

const html = readFileSync(
  new URL("../public/depop-tools/index.html", import.meta.url),
  "utf8",
);
const exportFunction = html.slice(
  html.indexOf("async function exportLabels("),
  html.indexOf("function connectUpload("),
);
function exportContext(
  labels: { id: string; confirmed: boolean }[],
  selected: string[] = [],
) {
  const status = { textContent: "" };
  const sent: unknown[] = [];
  const built: string[][] = [];
  const sequence: string[] = [];
  const completed: string[][] = [];
  const reports:string[][]=[];
  const weekly:string[][]=[];
  const reportFlags:boolean[]=[];
  const codeSymbols={checked:false};
  const exportSettings:any[]=[];
  const context = {
    operation: null,
    data: { labels, selected: new Set(selected), sales: [] },
    saveWeeklySales:async(items:{id:string}[])=>{weekly.push(items.map(i=>i.id));},
    prefs: {},
    canonicalCode:(code:string)=>code,
    catalogName:(item:any)=>item.name,
    ensure:()=>({}),
    defaultCatalog:{names:{}},editedCatalogNames:new Map(),GPOPPackingReport:{resolveCodes:()=>{},markers:()=>new Map([['set','#1']]),build:async(items:{id:string}[])=>{reports.push(items.map(i=>i.id));return new TextEncoder().encode('%PDF-report');}},
    window: { confirm: () => true },
    download: () => {
      sequence.push("download");
    },
    completeWorkspaceDownload: async (items: any[]) => {
      sequence.push("complete");
      completed.push(items.map((item) => item.id));
    },
    $: (id:string) => id==='export-code-symbols'?codeSymbols:status,
    canExport: (label: { confirmed: boolean }) => label.confirmed,
    unresolvedLabel: () => false,
    run: async (task: (op: object) => Promise<void>) => task({}),
    cancelled: () => {},
    working: () => {},
    updateIndividual: () => {},
    filename: (label: { id: string }) => label.id + ".pdf",
    buildPDF: async (items: { id: string }[], _settings?:unknown, _op?:unknown, includeReport=false) => {
      exportSettings.push(_settings);
      reportFlags.push(includeReport);
      built.push(items.map((item) => item.id));
      return new TextEncoder().encode("%PDF-1.7\n" + items[0].id);
    },
    parent: { postMessage: (...args: unknown[]) => sent.push(args) },
  };
  runInNewContext(exportFunction, context);
  return {
    context: context as typeof context & {
      exportLabels: (kind: string) => Promise<void>;
    },
    sent,
    built,
    status,
    sequence,
    completed,
    reports,
    weekly,
    reportFlags,
    codeSymbols,
    exportSettings,
  };
}
it("hands each confirmed package to fulfillment as its own PDF and skips unresolved labels", async () => {
  const { context, sent, built } = exportContext([
    { id: "one", confirmed: true },
    { id: "two", confirmed: true },
    { id: "review", confirmed: false },
  ]);
  await context.exportLabels("fulfillment");
  expect(built).toEqual([["one"], ["two"]]);
  expect(sent).toHaveLength(1);
  const [message, , buffers] = sent[0] as [
    { type: string; files: { name: string; buffer: ArrayBuffer }[] },
    string,
    ArrayBuffer[],
  ];
  expect(message.type).toBe("gpop:matched-labels");
  expect(message.files.map((file) => file.name)).toEqual([
    "one.pdf",
    "two.pdf",
  ]);
  expect(buffers).toHaveLength(2);
  expect(new TextDecoder().decode(message.files[0].buffer)).toContain("%PDF-");
});
it('applies the optional symbol plan only when enabled for downloads, preserving fulfillment uploads',async()=>{
 const normal=exportContext([{id:'one',confirmed:true}]);await normal.context.exportLabels('combined');expect(normal.exportSettings[0].packingMarkers).toBeUndefined();
 const compact=exportContext([{id:'one',confirmed:true}]);compact.codeSymbols.checked=true;await compact.context.exportLabels('combined');expect(compact.exportSettings[0].packingMarkers.get('set')).toBe('#1');
 const upload=exportContext([{id:'one',confirmed:true}]);upload.codeSymbols.checked=true;await upload.context.exportLabels('fulfillment');expect(upload.exportSettings[0].packingMarkers).toBeUndefined();
});
it("sends only selected confirmed packages when a selection exists", async () => {
  const { context, built } = exportContext(
    [
      { id: "one", confirmed: true },
      { id: "two", confirmed: true },
    ],
    ["two"],
  );
  await context.exportLabels("fulfillment");
  expect(built).toEqual([["two"]]);
});
it("keeps oversized batches in the matcher for the seller to narrow down", async () => {
  const { context, sent, built, status } = exportContext(
    Array.from({ length: 11 }, (_, i) => ({ id: String(i), confirmed: true })),
  );
  await context.exportLabels("fulfillment");
  expect(sent).toHaveLength(0);
  expect(built).toHaveLength(0);
  expect(status.textContent).toContain("up to 10");
});

it("completes only the labels actually included in a successful PDF download", async () => {
  const { context, sequence, completed } = exportContext([
    { id: "ready", confirmed: true },
    { id: "review", confirmed: false },
  ]);
  await context.exportLabels("combined");
  expect(sequence).toEqual(["download", "complete"]);
  expect(completed).toEqual([["ready"]]);
});
it('keeps all 83 shipping pages when only 23 have confirmed item matches, and counts/completes only those 23',async()=>{
 const labels=Array.from({length:83},(_,i)=>({id:String(i),confirmed:i<23}));
 const batch=exportContext(labels);await batch.context.exportLabels('combined');
 expect(batch.built[0]).toEqual(labels.map(l=>l.id));
 expect(batch.completed[0]).toEqual(labels.slice(0,23).map(l=>l.id));
 expect(batch.weekly[0]).toEqual(labels.slice(0,23).map(l=>l.id));
 expect(batch.status.textContent).toContain('60 original label(s) kept without item text');
});
it("does not complete orders when PDF generation fails", async () => {
  const { context, sequence, completed } = exportContext([
    { id: "ready", confirmed: true },
  ]);
  context.buildPDF = async () => {
    throw Error("Cannot build PDF");
  };
  await expect(context.exportLabels("combined")).rejects.toThrow(
    "Cannot build PDF",
  );
  expect(sequence).toEqual([]);
  expect(completed).toEqual([]);
});

it("selected PDF completes only selected exportable labels, leaving other imported labels out", async () => {
  const { context, built, completed } = exportContext([
    { id: "included", confirmed: true },
    { id: "not-selected", confirmed: true },
    { id: "needs-review", confirmed: false },
  ], ["included", "needs-review"]);
  await context.exportLabels("selected");
  expect(built).toEqual([["included"]]);
  expect(completed).toEqual([["included"]]);
});
it("does not complete orders when starting the PDF download fails", async () => {
  const { context, completed } = exportContext([{ id: "ready", confirmed: true }]);
  context.download = () => { throw Error("Download failed"); };
  await expect(context.exportLabels("combined")).rejects.toThrow("Download failed");
  expect(completed).toEqual([]);
});

it("standalone packing report uses selected ready labels and never completes orders",async()=>{
 const {context,reports,sequence,completed}=exportContext([{id:'one',confirmed:true},{id:'two',confirmed:true},{id:'review',confirmed:false}],['two','review']);
 await context.exportLabels('packing-report');expect(reports).toEqual([['two']]);expect(sequence).toEqual(['download']);expect(completed).toEqual([]);
});
it("combined and selected PDFs request a final report; fulfillment uploads remain label-only",async()=>{
 const combined=exportContext([{id:'one',confirmed:true}]);await combined.context.exportLabels('combined');expect(combined.reportFlags).toEqual([true]);
 const upload=exportContext([{id:'one',confirmed:true}]);await upload.context.exportLabels('fulfillment');expect(upload.reportFlags).toEqual([false]);
});

it("records weekly totals only for label exports, not the standalone report",async()=>{
 const labels=[{id:'one',confirmed:true},{id:'review',confirmed:false}];
 const batch=exportContext(labels);await batch.context.exportLabels('combined');expect(batch.weekly).toEqual([['one']]);
 const report=exportContext(labels);await report.context.exportLabels('packing-report');expect(report.weekly).toEqual([]);expect(report.completed).toEqual([]);
});
