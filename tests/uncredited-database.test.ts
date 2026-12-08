import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { beforeAll, afterAll, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
let pg: PGlite;
const admin="10000000-0000-0000-0000-000000000001", seller="10000000-0000-0000-0000-000000000002", other="10000000-0000-0000-0000-000000000003";
const sql=(name:string)=>readFileSync(new URL(`../supabase/migrations/${name}.sql`,import.meta.url),'utf8').replace('create extension if not exists pgcrypto with schema extensions;','');
async function identity(id:string){await pg.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);}
async function rpc(action:string,payload:Record<string,unknown>={}){return (await pg.query<any>('select public.workspace_command($1,$2::jsonb) result',[action,JSON.stringify(payload)])).rows[0].result;}
async function row(query:string,params:any[]=[]){return (await pg.query<any>(query,params)).rows[0];}
async function fixture(){
 const product=(await row("insert into public.products(name) values('Test item') returning id")).id;
 const variant=(await row("insert into public.product_variants(product_id,sku,wholesale_cents,resale_cents,stock,committed) values($1,$2,499,999,20,5) returning id",[product,randomUUID()])).id;
 await pg.query('insert into public.credit_balances(seller_id,variant_id,issued,available) values($1,$2,5,5)',[seller,variant]);
 await identity(seller);
 const path=`${seller}/${randomUUID()}.pdf`;
 await pg.query("insert into storage.objects(bucket_id,name) values('shipping-labels',$1)",[path]);
 return {variant, product, payload:{variant_id:variant,uncredited:true,quantity:2,labels:[{path,name:'Label.pdf'}],marketplace:'Depop',idempotency_key:randomUUID()}};
}
async function unchanged(variant:string){expect(await row('select issued,available,reserved,consumed from public.credit_balances where seller_id=$1 and variant_id=$2',[seller,variant])).toEqual({issued:5,available:5,reserved:0,consumed:0});expect((await row('select count(*)::int n from public.credit_ledger where variant_id=$1',[variant])).n).toBe(0);}
beforeAll(async()=>{
 pg=new PGlite();
 await pg.exec(`create role anon;create role authenticated;create schema auth;create schema storage;create schema extensions;
 create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz);
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
 create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
 create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text,name text,metadata jsonb);
 create function storage.foldername(text) returns text[] language sql immutable as $$select string_to_array($1,'/')$$;
 grant usage on schema public,auth,storage to authenticated,anon;grant select,insert on storage.objects to authenticated;`);
 for(const migration of ['202611020001_workspace','202611020002_internal_notes','202611030001_payment_terms','202611030002_order_management','202611030003_account_controls','202611030004_auto_approval']) await pg.exec(sql(migration));
 for(const [id,email] of [[admin,'admin@example.test'],[seller,'seller@example.test'],[other,'other@example.test']]){
  await pg.query("insert into public.invitations(email,expires_at) values($1,now()+interval '1 day')",[email]);
  await pg.query('insert into auth.users(id,email,email_confirmed_at) values($1,$2,now())',[id,email]);
 }
 await pg.query("update public.profiles set role='admin' where id=$1",[admin]);
 // Migrate a genuine existing credited order.
 const f=await fixture(); const old=await rpc('submit_fulfillment',{...f.payload,uncredited:false});
 await pg.exec(sql('202612080002_uncredited_fulfillment'));
 expect(await row('select product_id,uncredited from public.fulfillment_items where request_id=$1',[old.id])).toEqual({product_id:f.product,uncredited:false});
},30000);
afterAll(async()=>await pg.close());
it('defaults permission on, restricts changing it to admins and enforces it at submission',async()=>{
 const f=await fixture(); expect((await row('select allow_uncredited_items enabled from public.profiles where id=$1',[seller])).enabled).toBe(true);
 await expect(rpc('set_uncredited_permission',{seller_id:seller,enabled:false})).rejects.toThrow('Administrator');
 await identity(admin);await rpc('set_uncredited_permission',{seller_id:seller,enabled:false});
 await identity(seller);await expect(rpc('submit_fulfillment',f.payload)).rejects.toThrow('not enabled');
 await identity(admin);await rpc('set_uncredited_permission',{seller_id:seller,enabled:true});
 await unchanged(f.variant);
});
it('reserves and ships stock exactly once without credits or debt',async()=>{
 const f=await fixture();const order=await rpc('submit_fulfillment',f.payload);
 expect((await rpc('submit_fulfillment',f.payload)).already_applied).toBe(true);
 expect(await row('select stock,committed,shipped from public.product_variants where id=$1',[f.variant])).toEqual({stock:20,committed:7,shipped:0});
 await unchanged(f.variant);
 await identity(admin);
 for(const status of ['accepted','packaging','shipped','completed']) await rpc('fulfillment_status',{id:order.id,status,tracking:'TRACK'});
 expect((await rpc('fulfillment_status',{id:order.id,status:'completed'})).already_applied).toBe(true);
 expect(await row('select stock,committed,shipped from public.product_variants where id=$1',[f.variant])).toEqual({stock:18,committed:5,shipped:2});
 await unchanged(f.variant);
 expect((await row('select count(*)::int n from public.credit_requests')).n).toBe(0);
 expect((await row('select coalesce(sum(manual_cents),0)::int n from public.seller_billing')).n).toBe(0);
});
it('releases reservations on cancel and reject without credit refunds',async()=>{
 for(const reject of [false,true]){const f=await fixture();const order=await rpc('submit_fulfillment',f.payload);
 if(reject){await identity(admin);await rpc('fulfillment_status',{id:order.id,status:'rejected'});}else await rpc('cancel_fulfillment',{id:order.id});
 expect(await row('select stock,committed from public.product_variants where id=$1',[f.variant])).toEqual({stock:20,committed:5});await unchanged(f.variant);}
});
it('deletes pending and accepted orders once, restores visibility only, preserves shipped inventory',async()=>{
 for(const phase of ['pending_review','accepted','packaging','shipped']){
  const f=await fixture();const order=await rpc('submit_fulfillment',f.payload);await identity(admin);
  if(phase!=='pending_review') await rpc('fulfillment_status',{id:order.id,status:'accepted'});
  if(phase==='packaging')await rpc('fulfillment_status',{id:order.id,status:'packaging'});
  if(phase==='shipped')await rpc('fulfillment_status',{id:order.id,status:'shipped',tracking:'TRACK'});
  await rpc('delete_order',{id:order.id});await rpc('delete_order',{id:order.id});await rpc('restore_order',{id:order.id});
  expect(await row('select stock,committed from public.product_variants where id=$1',[f.variant])).toEqual({stock:phase==='shipped'?18:20,committed:5});await unchanged(f.variant);
 }
});
it('supports products without variants but prevents bypassing tracked stock',async()=>{
 const f=await fixture();const product=(await row("insert into public.products(name,condition) values('No variant yet','') returning id")).id;
 await expect(rpc('submit_fulfillment',{...f.payload,variant_id:null,product_id:f.product})).rejects.toThrow('Choose a product variant');
 const order=await rpc('submit_fulfillment',{...f.payload,variant_id:null,product_id:product});
 expect(await row('select variant_id,product_id,uncredited from public.fulfillment_items where request_id=$1',[order.id])).toEqual({variant_id:null,product_id:product,uncredited:true});
 await identity(admin);await rpc('fulfillment_status',{id:order.id,status:'accepted'});await rpc('fulfillment_status',{id:order.id,status:'shipped',tracking:'TRACK'});await unchanged(f.variant);
});
it('rejects overselling, archived products, invalid quantities, foreign labels and unauthorized order changes',async()=>{
 const f=await fixture();
 await expect(rpc('submit_fulfillment',{...f.payload,quantity:16})).rejects.toThrow('stock');
 await expect(rpc('submit_fulfillment',{...f.payload,quantity:0})).rejects.toThrow('quantity');
 await expect(rpc('submit_fulfillment',{...f.payload,labels:[{path:`${other}/foreign.pdf`}]})).rejects.toThrow('label');
 await pg.query('update public.products set archived=true where id=$1',[f.product]);await expect(rpc('submit_fulfillment',f.payload)).rejects.toThrow('unavailable');
 await pg.query('update public.products set archived=false where id=$1',[f.product]);
 const order=await rpc('submit_fulfillment',f.payload);await identity(other);await expect(rpc('cancel_fulfillment',{id:order.id})).rejects.toThrow('not found');await expect(rpc('fulfillment_status',{id:order.id,status:'accepted'})).rejects.toThrow('Administrator');await unchanged(f.variant);
});
it('keeps credited fulfillment reserving and consuming credits as before',async()=>{
 const f=await fixture();const order=await rpc('submit_fulfillment',{...f.payload,uncredited:false});
 expect(await row('select available,reserved,consumed from public.credit_balances where variant_id=$1',[f.variant])).toEqual({available:3,reserved:2,consumed:0});
 await identity(admin);await rpc('fulfillment_status',{id:order.id,status:'accepted'});await rpc('fulfillment_status',{id:order.id,status:'shipped',tracking:'TRACK'});
 expect(await row('select available,reserved,consumed from public.credit_balances where variant_id=$1',[f.variant])).toEqual({available:3,reserved:0,consumed:2});
 expect(await row('select stock,committed from public.product_variants where id=$1',[f.variant])).toEqual({stock:18,committed:3});
});
it('does not allow direct permission edits or anonymous execution',async()=>{
 await pg.exec('set role authenticated');await expect(pg.query('update public.profiles set allow_uncredited_items=false')).rejects.toThrow('permission denied');await pg.exec('reset role');
 await identity('');await expect(rpc('submit_fulfillment',{})).rejects.toThrow('not active');
});

it('works without any credits and preserves permission revocation for future requests',async()=>{
 const f=await fixture();await pg.query('delete from public.credit_balances where variant_id=$1',[f.variant]);
 const order=await rpc('submit_fulfillment',f.payload);
 await identity(admin);await rpc('set_uncredited_permission',{seller_id:seller,enabled:false});
 await rpc('fulfillment_status',{id:order.id,status:'accepted'});
 await expect(rpc('stock_set',{variant_id:f.variant,stock:6})).rejects.toThrow('committed');
 await rpc('delete_order',{id:order.id});
 expect((await row('select count(*)::int n from public.credit_balances where variant_id=$1',[f.variant])).n).toBe(0);
 expect((await row('select count(*)::int n from public.credit_ledger where variant_id=$1',[f.variant])).n).toBe(0);
 await rpc('set_uncredited_permission',{seller_id:seller,enabled:true});
});
