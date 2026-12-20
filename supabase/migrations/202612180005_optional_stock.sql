begin;
alter table public.product_variants add column if not exists track_stock boolean not null default false;
do $migration$
declare constraint_row record; fn record; definition text;
begin
 for constraint_row in select conname from pg_constraint where conrelid='public.product_variants'::regclass and contype='c' and pg_get_constraintdef(oid) like '%committed%' and pg_get_constraintdef(oid) like '%stock%' loop
  execute format('alter table public.product_variants drop constraint %I',constraint_row.conname);
 end loop;
 alter table public.product_variants add constraint product_variants_stock_capacity check(committed>=0 and (not track_stock or committed<=stock));
 for fn in select p.oid from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname in ('workspace_command','auto_issue_credit','submit_fulfillment_bundle','complete_exported_fulfillment') loop
  definition:=pg_get_functiondef(fn.oid);
  definition:=replace(definition,'v.stock-v.committed<','v.track_stock and v.stock-v.committed<');
  definition:=replace(definition,'stock=stock-item.quantity','stock=case when track_stock then stock-item.quantity else stock end');
  definition:=replace(definition,'pv.stock-pv.committed<=pv.low_stock','pv.track_stock and pv.stock-pv.committed<=pv.low_stock');
  definition:=replace(definition,'v.stock-v.committed<=v.low_stock','v.track_stock and v.stock-v.committed<=v.low_stock');
  definition:=replace(definition,'values(item.variant_id,-item.quantity','values(item.variant_id,case when (select track_stock from public.product_variants where id=item.variant_id) then -item.quantity else 0 end');
  execute definition;
 end loop;
end;$migration$;
create or replace function public.configure_stock_tracking(variant_id uuid, enabled boolean, physical_stock integer default null) returns void language plpgsql security definer set search_path='' as $$
declare v public.product_variants;
begin
 if not coalesce(public.is_admin(),false) then raise exception 'Administrator access required';end if;
 if enabled is null then raise exception 'Choose whether to track stock';end if;
 select * into v from public.product_variants where id=variant_id for update;
 if not found then raise exception 'Variant not found';end if;
 if enabled and (physical_stock is null or physical_stock<0 or physical_stock<v.committed) then raise exception 'Physical stock must cover the existing committed units';end if;
 update public.product_variants set track_stock=enabled,stock=case when enabled then physical_stock else stock end where id=v.id;
 if enabled and physical_stock<>v.stock then
  insert into public.inventory_ledger(variant_id,stock_delta,reason,actor_id) values(v.id,physical_stock-v.stock,'Stock tracking enabled with physical count',auth.uid());
 end if;
 if enabled is distinct from v.track_stock then
  insert into public.administrator_audit_logs(actor_id,action,reference_id,details) values(auth.uid(),'stock_tracking',v.id,jsonb_build_object('enabled',enabled));
 end if;
end;$$;
revoke all on function public.configure_stock_tracking(uuid,boolean,integer) from public,anon;
grant execute on function public.configure_stock_tracking(uuid,boolean,integer) to authenticated;
-- Existing products and newly created variants both start without a stock limit.
update public.product_variants set track_stock=false;
commit;
