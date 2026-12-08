import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { beforeAll, afterAll, expect, it } from "vitest";
let pg: PGlite;
const admin = "10000000-0000-0000-0000-000000000001";
const seller = "10000000-0000-0000-0000-000000000002";
let watch: string, chain: string;
const migration = readFileSync(
  new URL(
    "../supabase/migrations/202612080001_catalog_names.sql",
    import.meta.url,
  ),
  "utf8",
);
async function identity(id: string) {
  await pg.query("select set_config('request.jwt.claim.sub',$1,false)", [id]);
}
async function rename(changes: object[]) {
  return (
    await pg.query<any>(
      "select public.rename_catalog_products($1::jsonb) as result",
      [JSON.stringify(changes)],
    )
  ).rows[0].result;
}
beforeAll(async () => {
  pg = new PGlite();
  await pg.exec(`create role anon; create role authenticated; create schema auth; create schema storage; create schema extensions;
    create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz);
    create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
    create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
    create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text,name text,metadata jsonb);
    create function storage.foldername(text) returns text[] language sql immutable as $$select string_to_array($1,'/')$$;
    grant usage on schema public,auth,storage to authenticated,anon;
    grant select,insert on storage.objects to authenticated;
  `);
  await pg.exec(
    readFileSync(
      new URL(
        "../supabase/migrations/202611020001_workspace.sql",
        import.meta.url,
      ),
      "utf8",
    ).replace(
      "create extension if not exists pgcrypto with schema extensions;",
      "",
    ),
  );
  for (const [id, email] of [
    [admin, "admin@example.test"],
    [seller, "seller@example.test"],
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
  await pg.query("update public.profiles set role='admin' where id=$1", [
    admin,
  ]);
  watch = (
    await pg.query<any>(
      "insert into public.products(name,category,condition,description) values('Silver Digital Watch','Watches','Very good','Existing watch description') returning id",
    )
  ).rows[0].id;
  chain = (
    await pg.query<any>(
      "insert into public.products(name,category,condition) values('John Pork Chain','Chains','Not specified') returning id",
    )
  ).rows[0].id;
  await pg.query(
    "insert into public.product_variants(product_id,sku,wholesale_cents,resale_cents,stock) values($1,'PORK',499,999,20)",
    [chain],
  );
  await pg.exec(migration);
  await identity(admin);
}, 30000);
afterAll(async () => await pg.close());
it("imports 153 new products and links both existing products", async () => {
  expect(
    (await pg.query<any>("select count(*)::int n from public.products")).rows[0]
      .n,
  ).toBe(155);
  const codes = (
    await pg.query<any>(
      "select code,product_id from public.product_catalog_codes where code in ('W2','N3') order by code",
    )
  ).rows;
  expect(codes).toEqual([
    { code: "N3", product_id: chain },
    { code: "W2", product_id: watch },
  ]);
  expect(
    (
      await pg.query<any>(
        "select count(*)::int n from public.products where id not in ($1,$2) and (condition<>'' or description<>'' or specifications<>'' or dimensions<>'' or weight<>'')",
        [watch, chain],
      )
    ).rows[0].n,
  ).toBe(0);
  expect(
    (
      await pg.query<any>(
        "select wholesale_cents,resale_cents,stock from public.product_variants",
      )
    ).rows,
  ).toEqual([{ wholesale_cents: 499, resale_cents: 999, stock: 20 }]);
});
it("saves shared names and matching listing titles without duplicate audit entries on retries", async () => {
  const change = {
    code: "W2",
    name: "Sildig",
    expected_name: "Silver Digital Watch",
  };
  expect((await rename([change])).names.W2).toBe("Sildig");
  expect(
    (
      await pg.query<any>(
        "select name,listing_title,description from public.products where id=$1",
        [watch],
      )
    ).rows[0],
  ).toEqual({
    name: "Sildig",
    listing_title: "Sildig",
    description: "Existing watch description",
  });
  const count = (
    await pg.query<any>(
      "select count(*)::int n from public.administrator_audit_logs",
    )
  ).rows[0].n;
  await rename([change]);
  expect(
    (
      await pg.query<any>(
        "select count(*)::int n from public.administrator_audit_logs",
      )
    ).rows[0].n,
  ).toBe(count);
});
it("rejects stale and invalid name batches atomically", async () => {
  await expect(
    rename([
      { code: "N3", name: "Changed chain", expected_name: "John Pork Chain" },
      { code: "W2", name: "Old edit", expected_name: "Silver Digital Watch" },
    ]),
  ).rejects.toThrow("changed");
  expect(
    (
      await pg.query<any>("select name from public.products where id=$1", [
        chain,
      ])
    ).rows[0].name,
  ).toBe("John Pork Chain");
  await expect(
    rename([{ code: "W2", name: " ", expected_name: "Sildig" }]),
  ).rejects.toThrow("1 to 160");
  await expect(
    rename([{ code: "FAKE1", name: "x", expected_name: "x" }]),
  ).rejects.toThrow("Unknown catalog");
});
it("denies sellers shared-name writes and direct mapping changes", async () => {
  await identity(seller);
  await pg.exec("set role authenticated");
  try {
    await expect(
      rename([{ code: "W2", name: "seller edit", expected_name: "Sildig" }]),
    ).rejects.toThrow("Administrator");
    await expect(
      pg.exec("delete from public.product_catalog_codes where code='W2'"),
    ).rejects.toThrow("permission denied");
    expect(
      (
        await pg.query<any>(
          "select count(*)::int n from public.product_catalog_codes",
        )
      ).rows[0].n,
    ).toBe(155);
  } finally {
    await pg.exec("reset role");
    await identity(admin);
  }
});
it("can rerun the import while preserving edits and existing product identities", async () => {
  await pg.exec(migration);
  expect(
    (await pg.query<any>("select count(*)::int n from public.products")).rows[0]
      .n,
  ).toBe(155);
  expect(
    (
      await pg.query<any>("select name from public.products where id=$1", [
        watch,
      ])
    ).rows[0].name,
  ).toBe("Sildig");
});
