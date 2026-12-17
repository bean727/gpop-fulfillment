import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { beforeAll, afterAll, expect, it } from "vitest";
import { shippingChoices } from "../src/shippingChoices";
import { submittedOrderItems } from "../src/submittedOrderItems";
import { catalogNames } from "../src/catalog";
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

it("merges duplicate product identities into the lowest code while preserving variant IDs and balances", async () => {
  await pg.exec(
    "alter table public.fulfillment_items add column if not exists product_id uuid references public.products",
  );
  await pg.exec(
    readFileSync(
      new URL(
        "../supabase/migrations/202612170001_catalog_merge.sql",
        import.meta.url,
      ),
      "utf8",
    ),
  );
  const mapping = (
    await pg.query<any>(
      "select code,product_id from public.product_catalog_codes where code in ('B1','B13') order by code",
    )
  ).rows;
  const first = mapping.find((r: any) => r.code === "B1").product_id,
    second = mapping.find((r: any) => r.code === "B13").product_id;
  const variant = (
    await pg.query<any>(
      "insert into public.product_variants(product_id,sku,stock,committed,wholesale_cents,resale_cents) values($1,'MERGE-TEST',20,3,499,999) returning id",
      [second],
    )
  ).rows[0].id;
  await pg.query(
    "insert into public.credit_balances(seller_id,variant_id,issued,available) values($1,$2,3,3)",
    [seller, variant],
  );
  await identity(seller);
  await expect(
    pg.query("select public.merge_catalog_products(array['B13','B1'])"),
  ).rejects.toThrow("Administrator");
  await identity(admin);
  const result = (
    await pg.query<any>(
      "select public.merge_catalog_products(array['B13','B1']) result",
    )
  ).rows[0].result;
  expect(result).toEqual({ code: "B1", product_id: first });
  expect(
    (
      await pg.query<any>(
        "select product_id,stock,committed from public.product_variants where id=$1",
        [variant],
      )
    ).rows[0],
  ).toEqual({ product_id: first, stock: 20, committed: 3 });
  expect(
    (
      await pg.query<any>(
        "select issued,available from public.credit_balances where variant_id=$1",
        [variant],
      )
    ).rows[0],
  ).toEqual({ issued: 3, available: 3 });
  expect(
    (
      await pg.query<any>(
        "select merged_into,archived from public.products where id=$1",
        [second],
      )
    ).rows[0],
  ).toEqual({ merged_into: first, archived: true });
  await rename([
    {
      code: "B13",
      name: "Shared bracelet",
      expected_name: (
        await pg.query<any>("select name from public.products where id=$1", [
          first,
        ])
      ).rows[0].name,
    },
  ]);
  const names = (
    await pg.query<any>(
      "select p.name from public.product_catalog_codes c join public.products p on p.id=c.product_id where c.code in ('B1','B13')",
    )
  ).rows;
  expect(names.map((r: any) => r.name)).toEqual([
    "Shared bracelet",
    "Shared bracelet",
  ]);
  const products = (
    await pg.query<any>(
      "select * from public.products where merged_into is null",
    )
  ).rows;
  const variants = (
    await pg.query<any>("select * from public.product_variants")
  ).rows;
  const codes = (
    await pg.query<any>("select * from public.product_catalog_codes")
  ).rows;
  expect(catalogNames(products, codes).B13).toBe("Shared bracelet");
  expect(
    shippingChoices(products, variants, [], codes, true, "B13")[0].name,
  ).toBe("B1 \u00b7 Shared bracelet");
  expect(
    submittedOrderItems(
      "order",
      [
        {
          id: "line",
          request_id: "order",
          product_id: first,
          variant_id: variant,
          quantity: 1,
        },
      ],
      products,
      variants,
      codes,
    )[0],
  ).toMatchObject({ name: "Shared bracelet", code: "B1" });

  await expect(
    pg.query("select public.merge_catalog_products(array['B1','NO999'])"),
  ).rejects.toThrow("Unknown");
  await expect(
    pg.query("select public.merge_catalog_products(array['B1','B13'])"),
  ).rejects.toThrow("already");
});
