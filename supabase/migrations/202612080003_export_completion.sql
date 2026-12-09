-- Complete fully exported fulfillment orders. Existing accounting is applied once, under row locks.
begin;
create or replace function public.complete_exported_fulfillment(label_ids uuid[]) returns jsonb
language plpgsql security definer set search_path='' as $$
declare fr public.fulfillment_requests; item public.fulfillment_items; changed uuid[]:='{}'; skipped uuid[]:='{}'; already uuid[]:='{}';
begin
 if not public.is_admin() then raise exception 'Administrator access required';end if;
 if label_ids is null or cardinality(label_ids)<1 or cardinality(label_ids)>1000 or array_position(label_ids,null) is not null then raise exception 'Choose 1–1000 exported labels';end if;
 if exists(select 1 from unnest(label_ids) selected(label_id) where not exists(select 1 from public.shipping_labels l where l.id=selected.label_id)) then raise exception 'An exported label was not found';end if;
 for fr in select f.* from public.fulfillment_requests f where exists(select 1 from public.shipping_labels l where l.request_id=f.id and l.id=any(label_ids)) order by f.id for update loop
  if fr.deleted_at is not null or fr.status in ('canceled','rejected') or exists(select 1 from public.shipping_labels l where l.request_id=fr.id and not(l.id=any(label_ids))) then
   skipped:=array_append(skipped,fr.id);continue;
  end if;
  if fr.status='completed' then already:=array_append(already,fr.id);continue;end if;
  if fr.status not in ('pending_review','accepted','packaging','shipped') then raise exception 'Order cannot be completed';end if;
  if not exists(select 1 from public.fulfillment_items where request_id=fr.id) then raise exception 'Order items are missing';end if;
  if fr.status<>'shipped' then
   for item in select * from public.fulfillment_items where request_id=fr.id order by variant_id,id loop
    if item.variant_id is not null then
     perform 1 from public.product_variants where id=item.variant_id for update;
     if not item.uncredited and fr.status='pending_review' then
      perform 1 from public.credit_balances where seller_id=fr.seller_id and variant_id=item.variant_id for update;
      update public.credit_balances set reserved=reserved-item.quantity,consumed=consumed+item.quantity where seller_id=fr.seller_id and variant_id=item.variant_id;
      if not found then raise exception 'Credit balance missing';end if;
      insert into public.credit_ledger(seller_id,variant_id,event,available_delta,reserved_delta,consumed_delta,reference_id,reason,actor_id)
       values(fr.seller_id,item.variant_id,'consumed',0,-item.quantity,item.quantity,fr.id,'Fulfillment completed by label download',auth.uid());
     end if;
     update public.product_variants set stock=stock-item.quantity,committed=committed-item.quantity,shipped=shipped+item.quantity where id=item.variant_id;
     insert into public.inventory_ledger(variant_id,stock_delta,commitment_delta,reference_id,reason,actor_id)
      values(item.variant_id,-item.quantity,-item.quantity,fr.id,'Fulfillment completed by label download',auth.uid());
     insert into public.notifications(user_id,message) select p.id,'Low inventory: '||v.sku from public.profiles p cross join public.product_variants v where p.role='admin' and not p.suspended and v.id=item.variant_id and v.stock-v.committed<=v.low_stock;
    end if;
   end loop;
  end if;
  update public.fulfillment_requests set status='completed',shipped_at=coalesce(shipped_at,now()) where id=fr.id;
  insert into public.order_status_history(request_id,status,actor_id,note) values(fr.id,'completed',auth.uid(),'Completed automatically when all order labels were downloaded in Depop Tools.');
  insert into public.notifications(user_id,message) values(fr.seller_id,'Order '||fr.reference||' completed by your administrator.');
  changed:=array_append(changed,fr.id);
 end loop;
 if cardinality(changed)>0 then insert into public.administrator_audit_logs(actor_id,action,details) values(auth.uid(),'complete_exported_fulfillment',jsonb_build_object('order_ids',changed));end if;
 return jsonb_build_object('completed',cardinality(changed),'already_completed',cardinality(already),'skipped',cardinality(skipped));
end;$$;
revoke all on function public.complete_exported_fulfillment(uuid[]) from public,anon;
grant execute on function public.complete_exported_fulfillment(uuid[]) to authenticated;
commit;
