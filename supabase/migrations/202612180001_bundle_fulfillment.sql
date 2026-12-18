-- One bundle, one order, one set of labels; all reservations are atomic.
begin;
create or replace function public.submit_fulfillment_bundle(payload jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); rid uuid; line jsonb; label jsonb; vid uuid; item_product uuid; q integer; uncredited boolean; v public.product_variants; b public.credit_balances;
begin
 if not public.active_user() then raise exception 'Active account required'; end if;
 perform pg_advisory_xact_lock(hashtextextended(uid::text||coalesce(payload->>'idempotency_key',''),0));
 select id into rid from public.fulfillment_requests where seller_id=uid and idempotency_key=(payload->>'idempotency_key')::uuid;
 if found then return jsonb_build_object('id',rid,'already_applied',true);end if;
 if jsonb_typeof(payload->'items') is distinct from 'array' or jsonb_array_length(payload->'items') not between 1 and 20 then raise exception 'Choose 1 to 20 bundle items';end if;
 if exists(select 1 from jsonb_array_elements(payload->'items') e group by coalesce(nullif(e->>'variant_id',''),e->>'product_id')::uuid having count(*)>1) then raise exception 'Choose each item once and increase its quantity';end if;
 if length(trim(coalesce(payload->>'marketplace','')))=0 or length(payload->>'marketplace')>100 then raise exception 'Enter a marketplace';end if;
 if jsonb_typeof(payload->'labels') is distinct from 'array' or jsonb_array_length(payload->'labels') not between 1 and 10 then raise exception 'Upload 1 to 10 prepaid labels';end if;
 for label in select * from jsonb_array_elements(payload->'labels') loop
  if coalesce(split_part(label->>'path','/',1),'')<>uid::text or not exists(select 1 from storage.objects where bucket_id='shipping-labels' and name=label->>'path') then raise exception 'Invalid shipping label';end if;
 end loop;
 insert into public.fulfillment_requests(seller_id,idempotency_key,marketplace,marketplace_order_id,notes) values(uid,(payload->>'idempotency_key')::uuid,trim(payload->>'marketplace'),left(coalesce(payload->>'marketplace_order_id',''),200),left(coalesce(payload->>'notes',''),2000)) returning id into rid;
 -- Consistent lock order across simultaneous bundles.
 for line in select value from jsonb_array_elements(payload->'items') order by nullif(value->>'variant_id','')::uuid,nullif(value->>'product_id','')::uuid loop
  if line ? 'uncredited' and jsonb_typeof(line->'uncredited') is distinct from 'boolean' then raise exception 'Choose a valid fulfillment type';end if;
  uncredited:=coalesce((line->>'uncredited')::boolean,false);
  if uncredited then
   perform 1 from public.profiles where id=uid and allow_uncredited_items and not suspended for share;
   if not found then raise exception 'Uncredited items are not enabled for your account';end if;
  end if;
  vid:=nullif(line->>'variant_id','')::uuid;q:=(line->>'quantity')::integer;
  if q is null or q<1 or q>100000 then raise exception 'Invalid quantity';end if;
  if vid is not null then
   select * into v from public.product_variants where id=vid for update;
   if not found then raise exception 'Product unavailable';end if;
   item_product:=v.product_id;
  else
   item_product:=nullif(line->>'product_id','')::uuid;
   if not uncredited then raise exception 'Choose a credited variant';end if;
   if exists(select 1 from public.product_variants where product_id=item_product) then raise exception 'Choose a product variant';end if;
  end if;
  perform 1 from public.products where id=item_product and not archived for share;
  if not found then raise exception 'Product unavailable';end if;
  if uncredited then
   if vid is not null and v.stock-v.committed<q then raise exception 'Insufficient uncommitted stock';end if;
  else
  select * into b from public.credit_balances where seller_id=uid and variant_id=vid for update;
  if not found or b.available<q then raise exception 'Insufficient available credits';end if;
  end if;
  insert into public.fulfillment_items(request_id,variant_id,product_id,quantity,uncredited) values(rid,vid,item_product,q,uncredited);
  if uncredited then
   if vid is not null then
    update public.product_variants set committed=committed+q where id=vid;
    insert into public.inventory_ledger(variant_id,commitment_delta,reference_id,reason,actor_id) values(vid,q,rid,'Uncredited fulfillment reserved',uid);
   end if;
  else
  update public.credit_balances set available=available-q,reserved=reserved+q where seller_id=uid and variant_id=vid;
  insert into public.credit_ledger(seller_id,variant_id,event,available_delta,reserved_delta,consumed_delta,reference_id,reason,actor_id) values(uid,vid,'reserved',-q,q,0,rid,'Fulfillment submitted',uid);
  end if;
 end loop;
 insert into public.shipping_labels(request_id,path,name) select rid,e->>'path',left(coalesce(e->>'name','Label'),200) from jsonb_array_elements(payload->'labels') e;
 insert into public.order_status_history(request_id,status,actor_id) values(rid,'pending_review',uid);
 insert into public.notifications(user_id,message) values(uid,'Bundle shipping label submitted.');
 insert into public.notifications(user_id,message) select id,'New fulfillment request' from public.profiles where role='admin' and not suspended;
 return jsonb_build_object('id',rid);
end;$$;
revoke all on function public.submit_fulfillment_bundle(jsonb) from public,anon;
grant execute on function public.submit_fulfillment_bundle(jsonb) to authenticated;
commit;
