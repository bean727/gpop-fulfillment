create or replace function public.weekly_sales_insights(week_start date) returns jsonb
language plpgsql security definer set search_path='' as $$
declare monday date; weeks jsonb; sellers jsonb; unknown_orders integer;
begin
 if not public.is_admin() then raise exception 'Administrator access required';end if;
 monday:=date_trunc('week',coalesce(week_start,(now() at time zone 'America/Chicago')::date)::timestamp)::date;
 with facts as (
  select s.sold_on,(select sum((i->>'quantity')::bigint) from jsonb_array_elements(s.items)i) units
  from public.packing_sales s where s.sold_on>=monday-77 and s.sold_on<monday+7
 ), periods as (
  select monday-77+n*7 bucket_date from generate_series(0,11)n
 ), totals as (
  select p.bucket_date,count(f.sold_on) orders,coalesce(sum(f.units),0) units
  from periods p left join facts f on f.sold_on>=p.bucket_date and f.sold_on<p.bucket_date+7 group by p.bucket_date
 ) select jsonb_agg(jsonb_build_object('week_start',bucket_date,'orders',orders,'units',units) order by bucket_date) into weeks from totals;
 with totals as (
  select f.seller_id,count(*) orders,sum((select sum((i->>'quantity')::bigint) from jsonb_array_elements(s.items)i)) units
  from public.packing_sales s join public.fulfillment_requests f on s.label_key='order:'||f.id::text
  where s.sold_on>=monday and s.sold_on<monday+7 group by f.seller_id
 ), ranked as (
  select t.*,coalesce(nullif(p.name,''),p.email,'Unknown seller') name
  from totals t left join public.profiles p on p.id=t.seller_id order by units desc,orders desc,t.seller_id limit 10
 ) select coalesce(jsonb_agg(jsonb_build_object('id',seller_id,'name',name,'orders',orders,'units',units) order by units desc,orders desc,seller_id),'[]'::jsonb) into sellers from ranked;
 select count(*) into unknown_orders from public.packing_sales s
 where s.sold_on>=monday and s.sold_on<monday+7 and not exists(select 1 from public.fulfillment_requests f where s.label_key='order:'||f.id::text);
 return jsonb_build_object('weeks',weeks,'sellers',sellers,'unassigned_orders',unknown_orders);
end;$$;
revoke all on function public.weekly_sales_insights(date) from public,anon;
grant execute on function public.weekly_sales_insights(date) to authenticated;

