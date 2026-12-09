import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { beforeAll, afterAll, it, expect } from "vitest";
let pg: PGlite;
const seller = "10000000-0000-0000-0000-000000000001",
  other = "10000000-0000-0000-0000-000000000002";
const migration = (name: string) =>
  readFileSync(
    new URL("../supabase/migrations/" + name + ".sql", import.meta.url),
    "utf8",
  ).replace(
    "create extension if not exists pgcrypto with schema extensions;",
    "",
  );
async function identity(id: string) {
  await pg.query("select set_config('request.jwt.claim.sub',$1,false)", [id]);
}
async function settings(action = "status") {
  return (
    await pg.query<any>("select public.label_share_settings($1) value", [
      action,
    ])
  ).rows[0].value;
}
async function reserve(
  key: string,
  name = "label.pdf",
  mime = "application/pdf",
  bytes = 12,
) {
  return (
    await pg.query<any>(
      "select * from public.reserve_label_share(encode(sha256(convert_to($1,'UTF8')),'hex'),$2,$3,$4)",
      [key, name, mime, bytes],
    )
  ).rows[0];
}
beforeAll(async () => {
  pg = new PGlite();
  await pg.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create schema storage;create schema extensions;
 create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz);
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
 create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
 create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text,name text,metadata jsonb);
 create function storage.foldername(text) returns text[] language sql immutable as $$select string_to_array($1,'/')$$;
 grant usage on schema public,auth,storage to authenticated,anon,service_role;`);
  await pg.exec(migration("202611020001_workspace"));
  await pg.exec(migration("202612090001_label_sharing"));
  for (const [id, email] of [
    [seller, "one@example.test"],
    [other, "two@example.test"],
  ]) {
    await pg.query(
      "insert into public.invitations(email,expires_at) values($1,now()+interval '1 day')",
      [email],
    );
    await pg.query(
      "insert into auth.users(id,email,email_confirmed_at) values($1,$2,now())",
      [id, email],
    );
  }
}, 30000);
afterAll(async () => await pg.close());
it("pairs only the current seller and stores only a hash; rotates and revokes keys", async () => {
  await identity(seller);
  const first = await settings("enable");
  expect(first.key).toMatch(/^gpop_share_[a-f0-9]{64}$/);
  const stored = (
    await pg.query<any>(
      "select * from public.label_share_keys where user_id=$1",
      [seller],
    )
  ).rows[0];
  expect(stored.token_hash).not.toContain(first.key);
  expect(stored.token_hash).toHaveLength(64);
  const second = await settings("enable");
  await expect(reserve(first.key)).rejects.toThrow("expired or disabled");
  const draft = await reserve(second.key);
  expect(draft.user_id).toBe(seller);
  expect(draft.path).toContain(seller + "/");
  expect(draft.ready).toBe(false);
  await identity(other);
  expect((await settings()).enabled).toBe(false);
  await settings("disable");
  await reserve(second.key);
  await identity(seller);
  await settings("disable");
  await expect(reserve(second.key)).rejects.toThrow("expired or disabled");
});
it("rejects suspended, expired and admin accounts", async () => {
  await identity(seller);
  const { key } = await settings("enable");
  await pg.query("update public.profiles set suspended=true where id=$1", [
    seller,
  ]);
  await expect(settings("enable")).rejects.toThrow("active seller");
  await expect(reserve(key)).rejects.toThrow("expired or disabled");
  await pg.query(
    "update public.profiles set suspended=false,role='admin' where id=$1",
    [seller],
  );
  await expect(settings("enable")).rejects.toThrow("active seller");
  await pg.query("update public.profiles set role='seller' where id=$1", [
    seller,
  ]);
  await pg.query(
    "update public.label_share_keys set expires_at=now()-interval '1 second' where user_id=$1",
    [seller],
  );
  await expect(reserve(key)).rejects.toThrow("expired or disabled");
});
it("enforces sizes, MIME types, daily and pending-draft limits without orders or credit changes", async () => {
  await identity(seller);
  const { key } = await settings("enable");
  await expect(
    reserve(key, "bad.exe", "application/octet-stream"),
  ).rejects.toThrow("Choose");
  await expect(
    reserve(key, "big.pdf", "application/pdf", 10485761),
  ).rejects.toThrow("Choose");
  await pg.query("delete from public.label_share_drafts where user_id=$1", [
    seller,
  ]);
  await pg.query(
    "update public.label_share_keys set uploads_today=60 where user_id=$1",
    [seller],
  );
  await expect(reserve(key)).rejects.toThrow("Daily");
  await pg.query(
    "update public.label_share_keys set usage_date=current_date-1 where user_id=$1",
    [seller],
  );
  await reserve(key);
  for (let n = 1; n < 20; n++) await reserve(key);
  await expect(reserve(key)).rejects.toThrow("20 draft limit");
  for (const table of [
    "fulfillment_requests",
    "credit_balances",
    "credit_ledger",
  ])
    expect(
      (await pg.query<any>("select count(*)::int n from public." + table))
        .rows[0].n,
    ).toBe(0);
});
it("prevents sellers and anonymous clients from listing drafts, seeing hashes or invoking the upload reservation", async () => {
  await identity(seller);
  await pg.exec("set role authenticated");
  await expect(
    pg.query("select * from public.label_share_keys"),
  ).rejects.toThrow("permission denied");
  await expect(
    pg.query("select * from public.label_share_drafts"),
  ).rejects.toThrow("permission denied");
  await expect(
    pg.query(
      "select public.reserve_label_share('bad','x.pdf','application/pdf',1)",
    ),
  ).rejects.toThrow("permission denied");
  await pg.exec("reset role");
  await pg.exec("set role anon");
  await expect(settings("enable")).rejects.toThrow("permission denied");
  await pg.exec("reset role");
});
