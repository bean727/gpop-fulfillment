-- Preserve every variant, balance and ledger while unifying product identities.
begin;
alter table public.products add column if not exists merged_into uuid references public.products(id);
create or replace function public.merge_catalog_products(codes text[]) returns jsonb
language plpgsql security definer set search_path='' as $$
declare targets uuid[]; winner uuid; winner_code text; losers uuid[];
begin
 if not public.is_admin() then raise exception 'Administrator access required'; end if;
 if codes is null or cardinality(codes)<2 or cardinality(codes)>50 or array_position(codes,null) is not null then raise exception 'Choose 2 to 50 item codes'; end if;
 perform pg_advisory_xact_lock(hashtextextended('gpop-product-catalog',0));
 if exists(select 1 from unnest(codes) c where not exists(select 1 from public.product_catalog_codes m where m.code=c)) then raise exception 'Unknown item code'; end if;
 select array_agg(distinct product_id) into targets from public.product_catalog_codes where code=any(codes);
 if cardinality(targets)<2 then raise exception 'These codes already belong to one item'; end if;
 perform 1 from public.products where id=any(targets) order by id for update;
 if exists(select 1 from public.products where id=any(targets) and merged_into is not null) then raise exception 'An item changed. Refresh and try again'; end if;
 select m.product_id,m.code into winner,winner_code from public.product_catalog_codes m where m.product_id=any(targets)
 order by regexp_replace(m.code,'[0-9]','','g'),regexp_replace(m.code,'[^0-9]','','g')::integer,m.code limit 1;
 select array_agg(id) into losers from public.products where id=any(targets) and id<>winner;
 update public.products set archived=(select bool_and(archived) from public.products where id=any(targets)) where id=winner;
 -- IDs of variants stay intact: existing credits, orders and accounting remain attached.
 update public.product_variants set product_id=winner where product_id=any(losers);
 update public.fulfillment_items set product_id=winner where product_id=any(losers);
 update public.product_images set product_id=winner where product_id=any(losers);
 update public.listing_assets set product_id=winner where product_id=any(losers);
 update public.product_catalog_codes set product_id=winner where product_id=any(losers);
 update public.products set merged_into=winner,archived=true where id=any(losers) or merged_into=any(losers);
 insert into public.administrator_audit_logs(actor_id,action,details) values(auth.uid(),'merge_catalog_products',jsonb_build_object('kept_product_id',winner,'kept_code',winner_code,'merged_product_ids',losers));
 return jsonb_build_object('code',winner_code,'product_id',winner);
end;$$;
revoke all on function public.merge_catalog_products(text[]) from public,anon;
grant execute on function public.merge_catalog_products(text[]) to authenticated;
commit;
