begin;
create table if not exists public.packing_sales (
 label_key text primary key,
 sold_on date not null,
 items jsonb not null,
 identities text[] not null default '{}',
 recorded_at timestamptz not null default now(),
 recorded_by uuid not null references public.profiles(id)
);
create index if not exists packing_sales_identities on public.packing_sales using gin(identities);
create index if not exists packing_sales_date on public.packing_sales(sold_on);
alter table public.packing_sales enable row level security;
revoke all on public.packing_sales from public,anon,authenticated;
grant select on public.packing_sales to authenticated;
drop policy if exists admins_read_packing_sales on public.packing_sales;
create policy admins_read_packing_sales on public.packing_sales for select to authenticated using(public.is_admin());
create or replace function public.record_weekly_sales(entries jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare entry jsonb; lines jsonb; item jsonb; v_label_key text; day date; request public.fulfillment_requests; added integer:=0; count_changed integer; existing_key text; aliases text[];
begin
 if not public.is_admin() then raise exception 'Administrator access required';end if;
 perform pg_advisory_xact_lock(hashtextextended('gpop-weekly-sales',0));
 if jsonb_typeof(entries) is distinct from 'array' or jsonb_array_length(entries) not between 1 and 1000 then raise exception 'Choose 1 to 1000 labels';end if;
 for entry in select value from jsonb_array_elements(entries) loop
  if coalesce(entry->>'key','') !~ '^[a-f0-9]{64}$' then raise exception 'Invalid label identity';end if;
  if nullif(entry->>'workspace_label_id','') is not null then
   select f.* into request from public.shipping_labels l join public.fulfillment_requests f on f.id=l.request_id where l.id=(entry->>'workspace_label_id')::uuid;
   if not found then raise exception 'Order label not found';end if;
   if request.deleted_at is not null or request.status in ('rejected','canceled') then continue;end if;
   v_label_key:='order:'||request.id::text;
   day:=(request.created_at at time zone 'America/Chicago')::date;
   select jsonb_agg(jsonb_build_object('code',coalesce(c.code,''),'name',p.name,'product_id',p.id,'quantity',i.quantity)) into lines
    from public.fulfillment_items i join public.products p on p.id=i.product_id
    left join lateral (select m.code from public.product_catalog_codes m where m.product_id=p.id order by regexp_replace(m.code,'[0-9]','','g'),regexp_replace(m.code,'[^0-9]','','g')::integer limit 1)c on true
    where i.request_id=request.id;
  else
   v_label_key:=entry->>'key';
   if v_label_key is null or v_label_key !~ '^[a-f0-9]{64}$' then raise exception 'Invalid label identity';end if;
   day:=coalesce(nullif(entry->>'sale_day','')::date,(now() at time zone 'America/Chicago')::date);
   lines:=entry->'items';
  end if;
  aliases:=array[v_label_key,entry->>'key'];
  select s.label_key into existing_key from public.packing_sales s where s.label_key=v_label_key or s.identities && aliases limit 1;
  if found then
   update public.packing_sales s set identities=(select array_agg(distinct value) from unnest(s.identities||aliases) value) where s.label_key=existing_key and not(s.identities @> aliases);
   continue;
  end if;
  if day<date '2000-01-01' or day>(now() at time zone 'America/Chicago')::date+1 then raise exception 'Invalid sale date';end if;
  if jsonb_typeof(lines) is distinct from 'array' or jsonb_array_length(lines) not between 1 and 100 then raise exception 'Invalid report items';end if;
  for item in select value from jsonb_array_elements(lines) loop
   if jsonb_typeof(item->'quantity') is distinct from 'number' or (item->>'quantity')::numeric<>trunc((item->>'quantity')::numeric) or (item->>'quantity')::numeric not between 1 and 100000 then raise exception 'Invalid item quantity';end if;
   if length(coalesce(item->>'name','')) not between 1 and 200 or length(coalesce(item->>'code',''))>12 then raise exception 'Invalid item name or code';end if;
  end loop;
  if nullif(entry->>'workspace_label_id','') is null then
   select jsonb_agg(jsonb_build_object('code',coalesce(value->>'code',''),'name',value->>'name','quantity',value->'quantity')) into lines from jsonb_array_elements(lines);
  end if;
  insert into public.packing_sales(label_key,sold_on,items,identities,recorded_by) values(v_label_key,day,lines,aliases,auth.uid()) on conflict do nothing;
  get diagnostics count_changed=row_count;added:=added+count_changed;
 end loop;
 return jsonb_build_object('added',added);
end;$$;
create or replace function public.weekly_sales_report(week_start date) returns jsonb language plpgsql security definer set search_path='' as $$
declare monday date; result jsonb; orders_count integer;
begin
 if not public.is_admin() then raise exception 'Administrator access required';end if;
 monday:=date_trunc('week',coalesce(week_start,(now() at time zone 'America/Chicago')::date)::timestamp)::date;
 select count(*) into orders_count from public.packing_sales where sold_on>=monday and sold_on<monday+7;
 with lines as (
  select coalesce(primary_code.code,nullif(item->>'code',''),'') code,coalesce(p.name,item->>'name') name,(item->>'quantity')::bigint quantity
  from public.packing_sales s cross join lateral jsonb_array_elements(s.items) item
  left join public.product_catalog_codes original_code on original_code.code=item->>'code'
  left join public.products original_product on original_product.id=coalesce(original_code.product_id,nullif(item->>'product_id','')::uuid)
  left join public.products p on p.id=coalesce(original_product.merged_into,original_product.id)
  left join lateral (select m.code from public.product_catalog_codes m where m.product_id=p.id order by regexp_replace(m.code,'[0-9]','','g'),regexp_replace(m.code,'[^0-9]','','g')::integer limit 1)primary_code on true
  where s.sold_on>=monday and s.sold_on<monday+7
 ), totals as (select code,name,sum(quantity) units from lines group by code,name)
 select coalesce(jsonb_agg(jsonb_build_object('code',code,'name',name,'units',units) order by units desc,code,name),'[]'::jsonb) into result from totals;
 return jsonb_build_object('week_start',monday,'week_end',monday+6,'orders',orders_count,'items',result);
end;$$;
revoke all on function public.record_weekly_sales(jsonb) from public,anon;
revoke all on function public.weekly_sales_report(date) from public,anon;
grant execute on function public.record_weekly_sales(jsonb) to authenticated;
grant execute on function public.weekly_sales_report(date) to authenticated;
-- Historical GPOP sales can be recovered from completed orders without storing label files.
insert into public.packing_sales(label_key,sold_on,items,identities,recorded_by)
select 'order:'||f.id::text,(f.created_at at time zone 'America/Chicago')::date,lines.items,array['order:'||f.id::text],f.seller_id
from public.fulfillment_requests f cross join lateral (
 select jsonb_agg(jsonb_build_object('code',coalesce(c.code,''),'name',p.name,'product_id',p.id,'quantity',i.quantity)) items
 from public.fulfillment_items i join public.products p on p.id=i.product_id
 left join lateral (select m.code from public.product_catalog_codes m where m.product_id=p.id order by regexp_replace(m.code,'[0-9]','','g'),regexp_replace(m.code,'[^0-9]','','g')::integer limit 1)c on true where i.request_id=f.id
) lines where f.status='completed' and f.deleted_at is null and lines.items is not null
on conflict do nothing;
commit;
