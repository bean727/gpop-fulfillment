import{PGlite}from'@electric-sql/pglite';import{readFileSync}from'node:fs';import{beforeAll,afterAll,it,expect}from'vitest';
import{catalogNames,catalogEntries,catalogListings,primaryCatalogCode}from'../src/catalog';import{shippingChoices}from'../src/shippingChoices';
let pg:PGlite;let saved:any;
const admin='10000000-0000-0000-0000-000000000001',seller='10000000-0000-0000-0000-000000000002';
const sql=(name:string)=>readFileSync(new URL('../supabase/migrations/'+name,import.meta.url),'utf8').replace('create extension if not exists pgcrypto with schema extensions;','');
async function identity(id:string){await pg.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);}
async function save(payload:any){return(await pg.query<any>('select public.save_catalog_product($1::jsonb) result',[JSON.stringify(payload)])).rows[0].result;}
beforeAll(async()=>{
 pg=new PGlite();await pg.exec(`create role anon;create role authenticated;create schema auth;create schema storage;create schema extensions;
 create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz);
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
 create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
 create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text,name text,metadata jsonb);
 create function storage.foldername(text)returns text[] language sql immutable as $$select string_to_array($1,'/')$$;
 grant usage on schema public,auth,storage to authenticated,anon;`);
 await pg.exec(sql('202611020001_workspace.sql'));
 for(const [id,email]of[[admin,'admin@example.test'],[seller,'seller@example.test']]){await pg.query("insert into public.invitations(email,expires_at) values($1,now()+interval '1 day')",[email]);await pg.query('insert into auth.users(id,email,email_confirmed_at) values($1,$2,now())',[id,email]);}
 await pg.query("update public.profiles set role='admin' where id=$1",[admin]);
 await pg.exec("insert into public.products(name) values('Silver Digital Watch'),('John Pork Chain')");
 await pg.exec(sql('202612080001_catalog_names.sql'));await pg.exec('alter table public.products add column merged_into uuid references public.products(id)');
 await pg.exec(sql('20261223042802_centralized_products.sql'));await pg.exec(sql('20261223203852_product_workbench_improvements.sql'));await pg.exec(sql('20261224020717_category_code_prefix_fix.sql'));await identity(admin);
},30000);afterAll(async()=>pg.close());
it('creates one shared identity with a price while leaving unknown fulfillment prices unset',async()=>{
 saved=await save({name:"No Brand Women's Gold Watch",category:'Watches',condition:'Brand new',depop_listing_url:'https://www.depop.com/products/gold-watch-test',suggested_resale_cents:1999});expect(saved.code).toBe('W40');
 const product=(await pg.query<any>('select * from public.products where id=$1',[saved.id])).rows[0];
 const codes=(await pg.query<any>('select * from public.product_catalog_codes where product_id=$1',[saved.id])).rows;
 expect(product.listing_title).toBe(product.name);expect(product.suggested_resale_cents).toBe(1999);expect(product.dimensions).toBe('');
 expect((await pg.query<any>('select * from public.product_variants where product_id=$1',[saved.id])).rows).toEqual([]);
 expect(catalogNames([product],codes)).toEqual({W40:product.name});expect(catalogEntries([product],codes)[0].name).toBe(product.name);
 expect(catalogListings([product],codes)).toEqual({'gold-watch-test':'W40'});expect(primaryCatalogCode(product.id,codes)).toBe('W40');
 const choices=shippingChoices([product],[],[],codes,true,'W40');expect(choices).toHaveLength(1);expect(choices[0].name).toContain('W40');
});
it('propagates edits without changing codes, creating duplicates, or overwriting newer names',async()=>{
 await save({id:saved.id,name:'Gold bracelet watch',category:'Watches',code:'W40',expected_name:"No Brand Women's Gold Watch",depop_listing_url:'https://www.depop.com/products/gold-watch-test/',suggested_resale_cents:1999});
 expect((await pg.query<any>('select listing_title from public.products where id=$1',[saved.id])).rows[0].listing_title).toBe('Gold bracelet watch');
 await expect(save({id:saved.id,name:'Outdated',expected_name:"No Brand Women's Gold Watch"})).rejects.toThrow('name changed');
 await expect(save({id:saved.id,name:'New',code:'W41'})).rejects.toThrow('existing item code');
 await expect(save({name:'Duplicate',code:'W40'})).rejects.toThrow('already assigned');
 await expect(save({name:'Duplicate source',depop_listing_url:'https://depop.com/products/gold-watch-test'})).rejects.toThrow('already in Products');
});
it('denies sellers and anonymous callers and validates fields on the server',async()=>{
 await identity(seller);await expect(save({name:'Unauthorized'})).rejects.toThrow('Administrator');await identity('');await expect(save({name:'Anonymous'})).rejects.toThrow('Administrator');await identity(admin);
 for(const payload of [{name:''},{name:'A',code:'bad-code'},{name:'A',depop_listing_url:'https://evil.test/products/x'},{name:'A',suggested_resale_cents:-1}])await expect(save(payload)).rejects.toThrow();
});

it('imports the prepared Depop listing once with three photos and no invented wholesale price',async()=>{
 await pg.query("update public.profiles set email='fakeacount77787@gmail.com' where id=$1",[admin]);
 await pg.query("update public.product_catalog_codes set code='W50' where code='W40'");
 const source=readFileSync(new URL('../deployment/imports/john-pork-gold-watch.sql',import.meta.url),'utf8');
 await pg.exec(source);await pg.exec(source);
 const row=(await pg.query<any>(`select p.*, (select count(*)::int from public.product_images i where i.product_id=p.id) photos,(select count(*)::int from public.product_variants v where v.product_id=p.id) variants from public.products p join public.product_catalog_codes c on c.product_id=p.id where c.code='W40'`)).rows[0];
 expect(row.name).toBe("No Brand Women's Gold Watch");expect(row.photos).toBe(3);expect(row.variants).toBe(0);expect(row.suggested_resale_cents).toBe(1999);expect(row.weight).toBe('');
});

it('saves tags and category-specific details without changing code, credits or inventory',async()=>{
 await identity(admin);
 const result=(await pg.query<any>('select public.save_product_details($1::jsonb) result',[JSON.stringify({name:'Tagged watch',category:'Watches',tags:['gold','gold','classic'],attributes:{movement:'Quartz'},suggested_resale_cents:null})])).rows[0].result;
 const product=(await pg.query<any>('select * from public.products where id=$1',[result.id])).rows[0];
 expect(product.tags.sort()).toEqual(['classic','gold']);expect(product.attributes).toEqual({movement:'Quartz'});
 expect((await pg.query<any>('select * from public.product_variants where product_id=$1',[result.id])).rows).toHaveLength(0);
 await expect(pg.query('select public.save_product_details($1::jsonb)',[JSON.stringify({name:'Bad',attributes:{unexpected:'x'}})])).rejects.toThrow('Unsupported');
});
it('reorders covers, replaces photos, preserves image IDs and rejects unknown paths or stale edits',async()=>{
 await identity(admin);const result=await save({name:'Media watch',category:'Watches'});
 await pg.exec("insert into storage.objects(bucket_id,name) values('product-assets','photo-a.jpg'),('product-assets','photo-b.jpg'),('product-assets','photo-c.jpg')");
 const media=(photos:string[],expected:string[])=>pg.query('select public.set_product_media($1,$2::jsonb,$3::text[])',[result.id,JSON.stringify(photos),expected]);
 await media(['photo-a.jpg','photo-b.jpg'],[]);
 const before=(await pg.query<any>('select * from public.product_images where product_id=$1 order by position',[result.id])).rows;
 await media(['photo-b.jpg','photo-a.jpg'],['photo-a.jpg','photo-b.jpg']);
 const after=(await pg.query<any>('select * from public.product_images where product_id=$1 order by position',[result.id])).rows;
 expect(after.map(image=>image.path)).toEqual(['photo-b.jpg','photo-a.jpg']);expect(after[0].id).toBe(before[1].id);
 await expect(media(['photo-c.jpg'],[])).rejects.toThrow('another session');
 await expect(media(['missing.jpg'],['photo-a.jpg','photo-b.jpg'])).rejects.toThrow('Upload each photo');
 await media(['photo-c.jpg'],['photo-a.jpg','photo-b.jpg']);await media(['photo-c.jpg'],['photo-a.jpg','photo-b.jpg']);
 expect((await pg.query<any>('select path from public.product_images where product_id=$1',[result.id])).rows).toEqual([{path:'photo-c.jpg'}]);
 await identity(seller);await expect(media([],['photo-c.jpg'])).rejects.toThrow('Administrator');
 await pg.exec('set role authenticated');try{expect((await pg.query<any>('select * from public.product_revisions')).rows).toEqual([]);}finally{await pg.exec('reset role');}await identity(admin);
});
it('retains at most 20 historical versions and updates categories in an explicit selected batch',async()=>{
 await identity(admin);const result=await save({name:'Revision watch',category:'Watches'});
 for(let index=0;index<24;index++)await save({id:result.id,name:'Revision watch '+index,category:'Watches'});
 expect((await pg.query<any>('select count(*)::int n from public.product_revisions where product_id=$1',[result.id])).rows[0].n).toBe(20);
 await pg.query('select public.bulk_product_category($1::uuid[],$2)',[[result.id],'Accessories']);
 expect((await pg.query<any>('select category from public.products where id=$1',[result.id])).rows[0].category).toBe('Accessories');
 await identity(seller);await expect(pg.query('select public.bulk_product_category($1::uuid[],$2)',[[result.id],'Bad'])).rejects.toThrow('Administrator');await identity(admin);
});
it('assigns the next code in the correct original category series and keeps existing codes stable',async()=>{
 await identity(admin);
 const cases=[['Bracelets and bangles','B'],['Necklaces and chains','N'],['Card holders and wallets','C'],['Shirts','S'],['Plush toys','P'],['Shoe charms','SC'],['Shoelaces','L'],['Multipacks and bundles','M'],['Unidentified and test listings','U']];
 for(const [category,prefix]of cases){
  const before=(await pg.query<any>("select coalesce(max(substring(code from '[0-9]+')::integer),0)::int n from public.product_catalog_codes where regexp_replace(code,'[0-9]','','g')=$1",[prefix])).rows[0].n;
  const result=await save({name:'Category code check '+category,category});expect(result.code).toBe(prefix+(before+1));
  const changed=await save({id:result.id,name:'Edited '+category,category:'Watches'});expect(changed.code).toBe(result.code);
 }
});
