import {PGlite} from '@electric-sql/pglite';
import {readFileSync} from 'node:fs';
import {beforeAll,afterAll,expect,it} from 'vitest';
let pg:PGlite;
const admin='10000000-0000-0000-0000-000000000001',seller='10000000-0000-0000-0000-000000000002';
const identity=(id:string)=>pg.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);
const rename=async(name:string,expected:string,target=seller)=>(await pg.query<any>('select public.rename_seller($1::uuid,$2,$3) result',[target,name,expected])).rows[0].result;
beforeAll(async()=>{
 pg=new PGlite();await pg.exec(`create role anon;create role authenticated;create schema auth;
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
 create table public.profiles(id uuid primary key,email text not null,name text not null default '',role text not null,suspended boolean not null default false);
 create table public.administrator_audit_logs(id uuid primary key default gen_random_uuid(),actor_id uuid,action text,reference_id uuid,details jsonb default '{}');
 create function public.is_admin() returns boolean language sql stable security definer set search_path='' as $$select exists(select 1 from public.profiles where id=auth.uid() and role='admin' and not suspended)$$;
 insert into public.profiles(id,email,name,role) values('${admin}','admin@example.test','Admin','admin'),('${seller}','seller@example.test','Original','seller');`);
 await pg.exec(readFileSync(new URL('../supabase/migrations/202612180004_seller_names.sql',import.meta.url),'utf8'));
});
afterAll(async()=>pg?.close());
it('rejects seller, unauthenticated, and suspended administrator changes',async()=>{
 await identity(seller);await expect(rename('Changed','Original')).rejects.toThrow('Administrator');
 await identity('');await expect(rename('Changed','Original')).rejects.toThrow('Administrator');
 await identity(admin);await pg.query('update public.profiles set suspended=true where id=$1',[admin]);
 await expect(rename('Changed','Original')).rejects.toThrow('Administrator');await pg.query('update public.profiles set suspended=false where id=$1',[admin]);
});
it('changes only the seller name, leaves identity and permissions intact, and avoids duplicate audit entries',async()=>{
 await identity(admin);expect(await rename('  New   Seller  ','Original')).toEqual({id:seller,name:'New Seller'});
 expect((await pg.query('select email,role,suspended from public.profiles where id=$1',[seller])).rows[0]).toEqual({email:'seller@example.test',role:'seller',suspended:false});
 await rename('New Seller','New Seller');expect((await pg.query('select count(*)::int n from public.administrator_audit_logs')).rows[0]).toEqual({n:1});
 await expect(rename('Admin changed','Admin',admin)).rejects.toThrow('Seller account not found');
});
it('protects concurrent edits, enforces length, and permits blank names and suspended sellers',async()=>{
 await identity(admin);await expect(rename('Overwrite','Original')).rejects.toThrow('This name changed');
 await expect(rename('x'.repeat(161),'New Seller')).rejects.toThrow('160');
 await pg.query('update public.profiles set suspended=true where id=$1',[seller]);
 expect(await rename('','New Seller')).toEqual({id:seller,name:''});
});
