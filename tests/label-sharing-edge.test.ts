import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { transpileModule, ModuleKind, ScriptTarget } from "typescript";
import { webcrypto } from "node:crypto";
import { it, expect } from "vitest";
const source = readFileSync(
  new URL("../supabase/functions/label-share/index.ts", import.meta.url),
  "utf8",
).replace(/^import .*?;\s*/, "");
const code = transpileModule(source, {
  compilerOptions: { module: ModuleKind.None, target: ScriptTarget.ES2022 },
}).outputText;
const APP = "https://gpop-fulfillment.fakeacount77787.workers.dev",
  endpoint = "https://test.supabase.co/functions/v1/label-share";
const id = "10000000-0000-0000-0000-000000000001",
  key = "gpop_share_" + "a".repeat(64);
function server() {
  const drafts = new Map<string, any>(),
    files = new Map<string, Blob>();
  let user = "seller",
    active = true,
    uploadFail = false;
  const calls: any[] = [];
  let handler: any;
  const service = {
    rpc: (name: string, args: any) => ({
      single: async () => {
        calls.push({ name, args });
        const draft = {
          id,
          user_id: "seller",
          path: "seller/" + id + ".pdf",
          name: args.filename,
          mime: args.file_mime,
          bytes: args.file_bytes,
          ready: false,
          expires_at: new Date(Date.now() + 86400000).toISOString(),
        };
        drafts.set(id, draft);
        return { data: draft, error: null };
      },
    }),
    storage: {
      from: () => ({
        upload: async (path: string, data: any, options: any) => {
          if (uploadFail) return { error: Error("failed") };
          files.set(path, new Blob([data], { type: options.contentType }));
          return { error: null };
        },
        download: async (path: string) => ({
          data: files.get(path),
          error: null,
        }),
        remove: async (paths: string[]) => {
          paths.forEach((p) => files.delete(p));
          return { error: null };
        },
      }),
    },
    from: () => {
      let update: any = null,
        deleting = false;
      const filters: any[] = [];
      const builder: any = {
        select: () => builder,
        update: (data: any) => {
          update = data;
          return builder;
        },
        delete: () => {
          deleting = true;
          return builder;
        },
        eq: (k: string, v: any) => {
          filters.push((d: any) => d[k] === v);
          return builder;
        },
        gt: (k: string, v: any) => {
          filters.push((d: any) => d[k] > v);
          return builder;
        },
        lt: (k: string, v: any) => {
          filters.push((d: any) => d[k] < v);
          return builder;
        },
        in: (k: string, v: any[]) => {
          filters.push((d: any) => v.includes(d[k]));
          return builder;
        },
        limit: () => builder,
        maybeSingle: async () => ({
          data:
            [...drafts.values()].find((d) => filters.every((f) => f(d))) ||
            null,
          error: null,
        }),
        then: (resolve: any) => {
          const found = [...drafts.values()].filter((d) =>
            filters.every((f) => f(d)),
          );
          for (const d of found) {
            if (update) Object.assign(d, update);
            if (deleting) drafts.delete(d.id);
          }
          return Promise.resolve({ data: found, error: null }).then(resolve);
        },
      };
      return builder;
    },
  };
  runInNewContext(code, {
    Request,
    Response,
    TextEncoder,
    TextDecoder,
    Uint8Array,
    ArrayBuffer,
    atob,
    URL: globalThis.URL,
    crypto: webcrypto,
    Deno: {
      env: {
        get: (key: string) =>
          key === "SUPABASE_SERVICE_ROLE_KEY"
            ? "service"
            : key === "SUPABASE_URL"
              ? "https://test.supabase.co"
              : "anon",
      },
      serve: (fn: any) => {
        handler = fn;
      },
    },
    createClient: (_url: string, token: string) =>
      token === "service"
        ? service
        : {
            auth: {
              getUser: async () => ({
                data: { user: user ? { id: user } : null },
                error: null,
              }),
            },
            rpc: async () => ({ data: active, error: null }),
          },
  });
  const request = (body: any, mode = "upload", origin = APP) =>
    handler(
      new Request(endpoint + "?mode=" + mode, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Origin: origin,
          Authorization: "Bearer test-session",
        },
        body: JSON.stringify(body),
      }),
    );
  return {
    request,
    drafts,
    files,
    calls,
    setUser: (id: string) => {
      user = id;
    },
    suspend: () => {
      active = false;
    },
    failUpload: () => {
      uploadFail = true;
    },
  };
}
const pdf = Buffer.from("%PDF-1.7\nA synthetic shipping label").toString(
  "base64",
);
it("accepts a label draft, returns the upload-page URL, requires the owner to claim, and discards only after acknowledgment", async () => {
  const s = server();
  const response = await s.request({ key, name: "Label.pdf", data: pdf });
  expect(response.status).toBe(200);
  const result = await response.json();
  expect(result.url).toBe(
    APP + "/?sharedLabel=" + id + "#Submit%20Shipping%20Label",
  );
  expect(result.url).not.toContain(key);
  expect(s.files.size).toBe(1);
  s.setUser("other");
  expect((await s.request({ draftId: id }, "claim")).status).toBe(404);
  expect(s.files.size).toBe(1);
  s.setUser("seller");
  const claim = await s.request({ draftId: id }, "claim");
  expect(claim.status).toBe(200);
  expect(claim.headers.get("Content-Type")).toBe("application/pdf");
  expect(await claim.text()).toContain("%PDF");
  expect(s.files.size).toBe(1);
  await s.request({ draftId: id }, "discard");
  expect(s.files.size).toBe(0);
  expect(s.drafts.size).toBe(0);
  expect((await s.request({ draftId: id }, "claim")).status).toBe(404);
});
it("rejects unsupported files, bad keys, cross-origin calls and suspended claimants", async () => {
  const s = server();
  expect((await s.request({ key: "bad", data: pdf })).status).toBe(401);
  expect(
    (await s.request({ key, data: Buffer.from("<script>").toString("base64") }))
      .status,
  ).toBe(400);
  expect(
    (await s.request({ key, data: pdf }, "upload", "https://evil.example"))
      .status,
  ).toBe(403);
  expect(s.calls).toHaveLength(0);
  await s.request({ key, data: pdf });
  s.suspend();
  expect((await s.request({ draftId: id }, "claim")).status).toBe(403);
});
it("cleans up an upload failure without creating an order", async () => {
  const s = server();
  s.failUpload();
  expect((await s.request({ key, data: pdf })).status).toBe(400);
  expect(s.drafts.size).toBe(0);
  expect(s.files.size).toBe(0);
  expect(s.calls.every((c) => c.name === "reserve_label_share")).toBe(true);
});
