begin;
create or replace function public.category_code_prefix(category_name text) returns text
language sql immutable set search_path='' as $$
 select case regexp_replace(lower(trim(coalesce(category_name,''))),'[[:space:]_-]+',' ','g')
 when 'watch' then 'W'
 when 'watches' then 'W'
 when 'bracelet' then 'B'
 when 'bracelets' then 'B'
 when 'bangle' then 'B'
 when 'bangles' then 'B'
 when 'bracelets and bangles' then 'B'
 when 'necklace' then 'N'
 when 'necklaces' then 'N'
 when 'chain' then 'N'
 when 'chains' then 'N'
 when 'necklaces and chains' then 'N'
 when 'ring' then 'R'
 when 'rings' then 'R'
 when 'belt' then 'BL'
 when 'belts' then 'BL'
 when 'keychain' then 'K'
 when 'keychains' then 'K'
 when 'hat' then 'H'
 when 'hats' then 'H'
 when 'card holders and wallets' then 'C'
 when 'card holders' then 'C'
 when 'wallets' then 'C'
 when 'shirt' then 'S'
 when 'shirts' then 'S'
 when 'plush toys' then 'P'
 when 'plush toy' then 'P'
 when 'shoe charms' then 'SC'
 when 'shoe charm' then 'SC'
 when 'shoelaces' then 'L'
 when 'multipacks and bundles' then 'M'
 when 'bundles' then 'M'
 when 'multipacks' then 'M'
 when 'unidentified and test listings' then 'U'
 else 'U' end;
$$;
revoke all on function public.category_code_prefix(text) from public,anon;
grant execute on function public.category_code_prefix(text) to authenticated;
create or replace function public.save_catalog_product(payload jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare pid uuid; item_code text; previous_code text; title text; category_name text; source_url text; resale integer; prefix text;
begin
 if auth.uid() is null or not public.is_admin() then raise exception 'Administrator access required';end if;
 if payload is null or jsonb_typeof(payload)<>'object' then raise exception 'Enter product details';end if;
 title:=trim(coalesce(payload->>'name',''));category_name:=trim(coalesce(nullif(payload->>'category',''),'General'));
 if length(title)<1 or length(title)>160 then raise exception 'Enter a product name with up to 160 characters';end if;
 if length(category_name)>80 or length(coalesce(payload->>'description',''))>10000 or length(coalesce(payload->>'specifications',''))>10000 or length(coalesce(payload->>'condition',''))>160 or length(coalesce(payload->>'dimensions',''))>400 or length(coalesce(payload->>'weight',''))>100 then raise exception 'One of the product details is too long';end if;
 source_url:=trim(coalesce(payload->>'depop_listing_url',''));
 if source_url<>'' then
  if length(source_url)>500 or source_url!~'^https://(www\.)?depop\.com/products/[A-Za-z0-9_-]+/?$' then raise exception 'Enter a direct Depop listing URL';end if;
  source_url:='https://www.depop.com/products/'||substring(source_url from '/products/([^/]+)')||'/';
 end if;
 if nullif(payload->>'suggested_resale_cents','') is not null then
  if (payload->>'suggested_resale_cents')!~'^[0-9]{1,9}$' then raise exception 'Enter a valid suggested resale price';end if;
  resale:=(payload->>'suggested_resale_cents')::integer;
 end if;
 perform pg_advisory_xact_lock(hashtextextended('gpop-product-catalog',0));
 pid:=nullif(payload->>'id','')::uuid;
 if pid is not null then
  perform 1 from public.products where id=pid and merged_into is null for update;
  if not found then raise exception 'Product changed or no longer exists. Refresh and try again';end if;
  if payload ? 'expected_name' and (select name from public.products where id=pid)<>payload->>'expected_name' then raise exception 'The product name changed. Refresh before saving';end if;
  select code into previous_code from public.product_catalog_codes where product_id=pid order by regexp_replace(code,'[0-9]','','g'),substring(code from '[0-9]+')::integer limit 1;
 end if;
 item_code:=upper(trim(coalesce(payload->>'code','')));
 if previous_code is not null then
  if item_code<>'' and item_code<>previous_code then raise exception 'Keep the existing item code; names and details can be edited';end if;
  item_code:=previous_code;
 elsif item_code='' then
  prefix:=public.category_code_prefix(category_name);
  select prefix||(coalesce(max(substring(code from '[0-9]+')::integer),0)+1)::text into item_code from public.product_catalog_codes where regexp_replace(code,'[0-9]','','g')=prefix;
 end if;
 if item_code!~'^[A-Z]{1,3}[0-9]{1,4}$' then raise exception 'Use an item code such as W40 or B25';end if;
 if exists(select 1 from public.product_catalog_codes where code=item_code and product_id is distinct from pid) then raise exception 'That item code is already assigned';end if;
 if source_url<>'' and exists(select 1 from public.products where depop_listing_url=source_url and id is distinct from pid) then raise exception 'This Depop listing is already in Products';end if;
 if pid is null then
  insert into public.products(name,listing_title,category,condition,description,specifications,dimensions,weight,depop_listing_url,suggested_resale_cents)
  values(title,title,category_name,coalesce(payload->>'condition',''),coalesce(payload->>'description',''),coalesce(payload->>'specifications',''),coalesce(payload->>'dimensions',''),coalesce(payload->>'weight',''),source_url,resale) returning id into pid;
 else
  update public.products set name=title,listing_title=title,category=category_name,condition=coalesce(payload->>'condition',''),description=coalesce(payload->>'description',''),specifications=coalesce(payload->>'specifications',''),dimensions=coalesce(payload->>'dimensions',''),weight=coalesce(payload->>'weight',''),depop_listing_url=source_url,suggested_resale_cents=resale where id=pid;
 end if;
 insert into public.product_catalog_codes(code,product_id) values(item_code,pid) on conflict(code) do nothing;
 insert into public.administrator_audit_logs(actor_id,action,reference_id,details) values(auth.uid(),'save_catalog_product',pid,jsonb_build_object('code',item_code));
 return jsonb_build_object('id',pid,'code',item_code);
end;
$$;
revoke all on function public.save_catalog_product(jsonb) from public,anon;
grant execute on function public.save_catalog_product(jsonb) to authenticated;
notify pgrst,'reload schema';
commit;
