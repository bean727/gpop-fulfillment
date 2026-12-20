import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { beforeAll, afterAll, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
let pg: PGlite;
const admin = "10000000-0000-0000-0000-000000000001",
  seller = "10000000-0000-0000-0000-000000000002",
  other = "10000000-0000-0000-0000-000000000003";
const sql = (name: string) =>
  readFileSync(
    new URL(`../supabase/migrations/${name}.sql`, import.meta.url),
    "utf8",
  ).replace(
    "create extension if not exists pgcrypto with schema extensions;",
    "",
  );
async function identity(id: string) {
  await pg.query("select set_config('request.jwt.claim.sub',$1,false)", [id]);
}
async function rpc(action: string, payload: Record<string, unknown> = {}) {
  return (
    await pg.query<any>(
      "select public.workspace_command($1,$2::jsonb) result",
      [action, JSON.stringify(payload)],
    )
  ).rows[0].result;
}
async function row(query: string, params: any[] = []) {
  return (await pg.query<any>(query, params)).rows[0];
}
async function fixture() {
  const product = (
    await row(
      "insert into public.products(name) values('Test item') returning id",
    )
  ).id;
  const variant = (
    await row(
      "insert into public.product_variants(product_id,sku,wholesale_cents,resale_cents,stock,committed) values($1,$2,499,999,20,5) returning id",
      [product, randomUUID()],
    )
  ).id;
  await pg.query(
    "insert into public.credit_balances(seller_id,variant_id,issued,available) values($1,$2,5,5)",
    [seller, variant],
  );
  await identity(seller);
  const path = `${seller}/${randomUUID()}.pdf`;
  await pg.query(
    "insert into storage.objects(bucket_id,name) values('shipping-labels',$1)",
    [path],
  );
  return {
    variant,
    product,
    payload: {
      variant_id: variant,
      uncredited: true,
      quantity: 2,
      labels: [{ path, name: "Label.pdf" }],
      marketplace: "Depop",
      idempotency_key: randomUUID(),
    },
  };
}
async function unchanged(variant: string) {
  expect(
    await row(
      "select issued,available,reserved,consumed from public.credit_balances where seller_id=$1 and variant_id=$2",
      [seller, variant],
    ),
  ).toEqual({ issued: 5, available: 5, reserved: 0, consumed: 0 });
  expect(
    (
      await row(
        "select count(*)::int n from public.credit_ledger where variant_id=$1",
        [variant],
      )
    ).n,
  ).toBe(0);
}
beforeAll(async () => {
  pg = new PGlite();
  await pg.exec(`create role anon;create role authenticated;create schema auth;create schema storage;create schema extensions;
 create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz);
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
 create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
 create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text,name text,metadata jsonb);
 create function storage.foldername(text) returns text[] language sql immutable as $$select string_to_array($1,'/')$$;
 grant usage on schema public,auth,storage to authenticated,anon;grant select,insert on storage.objects to authenticated;`);
  for (const migration of [
    "202611020001_workspace",
    "202611020002_internal_notes",
    "202611030001_payment_terms",
    "202611030002_order_management",
    "202611030003_account_controls",
    "202611030004_auto_approval",
  ])
    await pg.exec(sql(migration));
  for (const [id, email] of [
    [admin, "admin@example.test"],
    [seller, "seller@example.test"],
    [other, "other@example.test"],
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
  // Migrate a genuine existing credited order.
  const f = await fixture();
  const old = await rpc("submit_fulfillment", {
    ...f.payload,
    uncredited: false,
  });
  await pg.exec(sql("202612080002_uncredited_fulfillment"));
  await pg.exec(sql("202612080003_export_completion"));
  await pg.exec(sql("202612180001_bundle_fulfillment"));
  expect(
    await row(
      "select product_id,uncredited from public.fulfillment_items where request_id=$1",
      [old.id],
    ),
  ).toEqual({ product_id: f.product, uncredited: false });
}, 30000);
afterAll(async () => await pg.close());

async function complete(ids: string[]) {
  return (
    await pg.query<any>(
      "select public.complete_exported_fulfillment($1::uuid[]) result",
      [ids],
    )
  ).rows[0].result;
}
async function orderLabel(id: string) {
  return (
    await row("select id from public.shipping_labels where request_id=$1", [id])
  ).id;
}
it("completes pending credited orders and applies accounting only once", async () => {
  const f = await fixture();
  const order = await rpc("submit_fulfillment", {
    ...f.payload,
    uncredited: false,
  });
  const label = await orderLabel(order.id);
  await identity(admin);
  expect(await complete([label])).toEqual({
    completed: 1,
    already_completed: 0,
    skipped: 0,
  });
  expect(await complete([label, label])).toEqual({
    completed: 0,
    already_completed: 1,
    skipped: 0,
  });
  expect(
    (
      await row("select status from public.fulfillment_requests where id=$1", [
        order.id,
      ])
    ).status,
  ).toBe("completed");
  expect(
    await row(
      "select stock,committed,shipped from public.product_variants where id=$1",
      [f.variant],
    ),
  ).toEqual({ stock: 18, committed: 3, shipped: 2 });
  expect(
    await row(
      "select available,reserved,consumed from public.credit_balances where variant_id=$1",
      [f.variant],
    ),
  ).toEqual({ available: 3, reserved: 0, consumed: 2 });
});
it("completes uncredited orders without touching credit balances or debt", async () => {
  const f = await fixture();
  const order = await rpc("submit_fulfillment", f.payload);
  const label = await orderLabel(order.id);
  await identity(admin);
  await complete([label]);
  await unchanged(f.variant);
  expect(
    await row(
      "select stock,committed,shipped from public.product_variants where id=$1",
      [f.variant],
    ),
  ).toEqual({ stock: 18, committed: 5, shipped: 2 });
  expect(
    (await row("select count(*)::int n from public.credit_requests")).n,
  ).toBe(0);
});
it("leaves partial orders open until every attached label is downloaded", async () => {
  const f = await fixture();
  const order = await rpc("submit_fulfillment", f.payload);
  const label = await orderLabel(order.id);
  const second = (
    await row(
      "insert into public.shipping_labels(request_id,path,name) values($1,$2,'second.pdf') returning id",
      [order.id, randomUUID()],
    )
  ).id;
  await identity(admin);
  expect((await complete([label])).skipped).toBe(1);
  expect(
    (
      await row("select status from public.fulfillment_requests where id=$1", [
        order.id,
      ])
    ).status,
  ).toBe("pending_review");
  expect((await complete([label, second])).completed).toBe(1);
  await unchanged(f.variant);
});
it("preserves previously consumed credits and shipped stock", async () => {
  for (const phase of ["accepted", "packaging", "shipped"]) {
    const f = await fixture();
    const order = await rpc("submit_fulfillment", {
      ...f.payload,
      uncredited: false,
    });
    const label = await orderLabel(order.id);
    await identity(admin);
    await rpc("fulfillment_status", { id: order.id, status: "accepted" });
    if (phase === "packaging")
      await rpc("fulfillment_status", { id: order.id, status: "packaging" });
    if (phase === "shipped")
      await rpc("fulfillment_status", {
        id: order.id,
        status: "shipped",
        tracking: "TRACK",
      });
    await complete([label]);
    expect(
      await row(
        "select stock,committed,shipped from public.product_variants where id=$1",
        [f.variant],
      ),
    ).toEqual({ stock: 18, committed: 3, shipped: 2 });
    expect(
      (
        await row(
          "select consumed from public.credit_balances where variant_id=$1",
          [f.variant],
        )
      ).consumed,
    ).toBe(2);
  }
});
it("skips canceled and deleted orders and rejects seller attempts", async () => {
  const f = await fixture();
  const order = await rpc("submit_fulfillment", f.payload);
  const label = await orderLabel(order.id);
  await expect(complete([label])).rejects.toThrow("Administrator");
  await rpc("cancel_fulfillment", { id: order.id });
  await identity(admin);
  expect((await complete([label])).skipped).toBe(1);
  await unchanged(f.variant);
  const next = await fixture();
  const nextOrder = await rpc("submit_fulfillment", next.payload);
  const nextLabel = await orderLabel(nextOrder.id);
  await identity(admin);
  await rpc("delete_order", { id: nextOrder.id });
  expect((await complete([nextLabel])).skipped).toBe(1);
});
it("rejects unknown label IDs atomically", async () => {
  const f = await fixture();
  const order = await rpc("submit_fulfillment", f.payload);
  const label = await orderLabel(order.id);
  await identity(admin);
  await expect(complete([label, randomUUID()])).rejects.toThrow("not found");
  expect(
    (
      await row("select status from public.fulfillment_requests where id=$1", [
        order.id,
      ])
    ).status,
  ).toBe("pending_review");
  await unchanged(f.variant);
});

it("completes only the exported order and leaves unrelated orders and their stock unchanged", async () => {
  const included = await fixture();
  const includedOrder = await rpc("submit_fulfillment", included.payload);
  const includedLabel = await orderLabel(includedOrder.id);
  const excluded = await fixture();
  const excludedOrder = await rpc("submit_fulfillment", excluded.payload);
  await identity(admin);
  expect(await complete([includedLabel])).toEqual({ completed: 1, already_completed: 0, skipped: 0 });
  expect((await row("select status from public.fulfillment_requests where id=$1", [includedOrder.id])).status).toBe("completed");
  expect((await row("select status from public.fulfillment_requests where id=$1", [excludedOrder.id])).status).toBe("pending_review");
  expect(await row("select stock,committed,shipped from public.product_variants where id=$1", [excluded.variant])).toEqual({ stock: 20, committed: 7, shipped: 0 });
  await unchanged(excluded.variant);
});

async function bundle(payload:any){return (await pg.query<any>("select public.submit_fulfillment_bundle($1::jsonb) result",[JSON.stringify(payload)])).rows[0].result;}
it("submits two items as one bundle and completes both exactly once from one label",async()=>{
 const a=await fixture(),b=await fixture();
 const payload={...a.payload,items:[{...a.payload,uncredited:true},{...b.payload,uncredited:false}]};
 const result=await bundle(payload);
 expect((await row("select count(*)::int n from public.fulfillment_items where request_id=$1",[result.id])).n).toBe(2);
 expect((await row("select count(*)::int n from public.shipping_labels where request_id=$1",[result.id])).n).toBe(1);
 expect((await bundle(payload)).already_applied).toBe(true);
 await identity(admin);expect((await complete([await orderLabel(result.id)])).completed).toBe(1);
 await unchanged(a.variant);
 expect((await row("select consumed from public.credit_balances where variant_id=$1",[b.variant])).consumed).toBe(2);
 expect((await row("select stock from public.product_variants where id=$1",[a.variant])).stock).toBe(18);
 expect((await complete([await orderLabel(result.id)])).already_completed).toBe(1);
});
it("rolls the whole bundle back if one item exceeds availability",async()=>{
 const a=await fixture(),b=await fixture();
 await expect(bundle({...a.payload,items:[a.payload,{...b.payload,quantity:999}]})).rejects.toThrow('Insufficient');
 expect((await row("select stock,committed from public.product_variants where id=$1",[a.variant]))).toEqual({stock:20,committed:5});
 expect((await row("select count(*)::int n from public.fulfillment_requests where idempotency_key=$1",[a.payload.idempotency_key])).n).toBe(0);
});
it("rejects repeated items and enforces uncredited permission for bundles",async()=>{
 const a=await fixture();
 await expect(bundle({...a.payload,items:[a.payload,a.payload]})).rejects.toThrow('each item once');
 await pg.query("update public.profiles set allow_uncredited_items=false where id=$1",[seller]);
 try{await expect(bundle({...a.payload,items:[a.payload]})).rejects.toThrow('not enabled');}finally{await pg.query("update public.profiles set allow_uncredited_items=true where id=$1",[seller]);}
});

it("persists admin-only weekly item totals and counts known labels and orders once",async()=>{
 await pg.exec(sql('202612080001_catalog_names').replace(/do \$seed\$[\s\S]*?\$seed\$;/,''));
 await pg.exec('alter table public.products add column if not exists merged_into uuid references public.products');
 await pg.exec(sql('202612180002_weekly_sales'));
 const week='2026-12-14', key='a'.repeat(64), second='b'.repeat(64);
 const entry={key,sale_day:'2026-12-18',items:[{code:'B2',name:'Bracelet',quantity:3},{code:'N3',name:'Chain',quantity:1}]};
 const record=async(entries:any[])=>(await pg.query<any>('select public.record_weekly_sales($1::jsonb) result',[JSON.stringify(entries)])).rows[0].result;
 const report=async()=>(await pg.query<any>('select public.weekly_sales_report($1::date) result',[week])).rows[0].result;
 await identity(seller);await expect(record([entry])).rejects.toThrow('Administrator');await expect(report()).rejects.toThrow('Administrator');
 await identity(admin);expect((await record([entry])).added).toBe(1);expect((await record([entry])).added).toBe(0);
 const result=await report();expect(result.items).toContainEqual({code:'B2',name:'Bracelet',units:3});expect(result.items).toContainEqual({code:'N3',name:'Chain',units:1});
 await expect(record([{...entry,key:second,items:[{name:'Bad',quantity:-1}]}])).rejects.toThrow('Invalid item quantity');
 const f=await fixture(),order=await rpc('submit_fulfillment',f.payload),label=await orderLabel(order.id);await identity(admin);
 const before=(await row('select count(*)::int n from public.packing_sales')).n;
 expect((await record([{key:second,workspace_label_id:label}])).added).toBe(1);
 expect((await record([{key:'c'.repeat(64),workspace_label_id:label}])).added).toBe(0);
 expect((await record([{...entry,key:'c'.repeat(64)}])).added).toBe(0);
 expect((await row('select count(*)::int n from public.packing_sales')).n).toBe(before+1);
 await identity(seller);await pg.exec('set role authenticated');try{expect((await pg.query('select * from public.packing_sales')).rows).toEqual([]);}finally{await pg.exec('reset role');await identity(admin);}
 await pg.exec(sql('202612180003_sales_insights'));
 const insights=async()=>(await pg.query<any>('select public.weekly_sales_insights($1::date) result',[week])).rows[0].result;
 await record([{key:'d'.repeat(64),sale_day:'2026-12-09',items:[{code:'B2',name:'Bracelet',quantity:10}]}]);
 await pg.query("update public.packing_sales set sold_on='2026-12-18' where label_key=$1",['order:'+order.id]);
 const extra=await insights();expect(extra.weeks).toHaveLength(12);
 expect(extra.weeks.at(-1).week_start).toBe(week);
 expect(extra.weeks.at(-2).units).toBeGreaterThanOrEqual(10);
 expect(extra.sellers.find((s:any)=>s.id===seller).units).toBeGreaterThanOrEqual(f.payload.quantity);
 expect(extra.unassigned_orders).toBeGreaterThanOrEqual(1);
 const raw=await row("select coalesce(sum((i->>'quantity')::int),0)::int units from public.packing_sales s cross join lateral jsonb_array_elements(s.items)i where sold_on>='2026-12-14' and sold_on<'2026-12-21'");
 expect(extra.weeks.at(-1).units).toBe(raw.units);
 await identity(seller);await expect(insights()).rejects.toThrow('Administrator');await identity(admin);
});
it('defaults all variants to untracked stock and preserves credit accounting when unlimited orders ship',async()=>{
 await pg.exec(sql('202612180005_optional_stock'));
 const f=await fixture();
 expect((await row('select track_stock from public.product_variants where id=$1',[f.variant])).track_stock).toBe(false);
 await pg.query('update public.product_variants set stock=0 where id=$1',[f.variant]);
 const order=await rpc('submit_fulfillment',{...f.payload,quantity:100});const label=await orderLabel(order.id);
 await identity(admin);expect((await complete([label])).completed).toBe(1);
 expect(await row('select stock,committed,shipped from public.product_variants where id=$1',[f.variant])).toEqual({stock:0,committed:5,shipped:100});
 await unchanged(f.variant);
 expect((await row('select coalesce(sum(stock_delta),0)::int delta from public.inventory_ledger where variant_id=$1',[f.variant])).delta).toBe(0);
 await expect(pg.query('select public.configure_stock_tracking($1,true,0)',[f.variant])).rejects.toThrow('committed');
 await pg.query('select public.configure_stock_tracking($1,true,10)',[f.variant]);
 await identity(seller);await expect(pg.query('select public.configure_stock_tracking($1,false,null)',[f.variant])).rejects.toThrow('Administrator');
 await expect(rpc('submit_fulfillment',{...f.payload,idempotency_key:randomUUID(),quantity:100})).rejects.toThrow('Insufficient');
 await identity(admin);await pg.query('select public.configure_stock_tracking($1,false,null)',[f.variant]);
 const a=await fixture(),b=await fixture();await pg.query('update public.product_variants set stock=0 where id=any($1::uuid[])',[[a.variant,b.variant]]);
 expect((await bundle({...a.payload,items:[{...a.payload,quantity:100},{...b.payload,quantity:100}]})).id).toBeTruthy();
});
it('removes seller access, invitations and suspension history while preserving financial and fulfillment records',async()=>{
 await pg.exec(sql('202612180006_remove_sellers'));
 const before=await row('select (select count(*) from public.fulfillment_requests where seller_id=$1)::int orders,(select count(*) from public.credit_balances where seller_id=$1)::int balances,(select count(*) from public.credit_requests where seller_id=$1)::int purchases',[seller]);
 await identity(seller);await expect(pg.query('select public.remove_seller($1)',[other])).rejects.toThrow('Administrator');
 await identity(admin);await expect(pg.query('select public.remove_seller($1)',[admin])).rejects.toThrow('Seller account not found');
 await pg.query("insert into public.administrator_audit_logs(actor_id,action,reference_id) values($1,'suspend_seller',$2)",[admin,seller]);
 await rpc('suspend_seller',{id:seller,suspended:true});
 const removed=await row('select suspended,removed_at,invitation_id from public.profiles where id=$1',[seller]);
 expect(removed.suspended).toBe(true);expect(removed.removed_at).toBeTruthy();expect(removed.invitation_id).toBeNull();
 expect((await row("select count(*)::int n from public.invitations where email='seller@example.test'")).n).toBe(0);
 expect((await row("select count(*)::int n from public.administrator_audit_logs where action='suspend_seller' and reference_id=$1",[seller])).n).toBe(0);
 expect(await row('select (select count(*) from public.fulfillment_requests where seller_id=$1)::int orders,(select count(*) from public.credit_balances where seller_id=$1)::int balances,(select count(*) from public.credit_requests where seller_id=$1)::int purchases',[seller])).toEqual(before);
 await pg.query('select public.remove_seller($1)',[seller]);
 await expect(rpc('suspend_seller',{id:seller,suspended:false})).rejects.toThrow('removed');
 await identity(seller);expect((await row('select public.active_user() active')).active).toBe(false);await identity(admin);
 await expect(pg.query("delete from public.administrator_audit_logs where action='remove_seller' and reference_id=$1",[seller])).rejects.toThrow('immutable');
 await expect(pg.query('update public.credit_ledger set reason=reason where seller_id=$1',[seller])).rejects.toThrow('immutable');
});
