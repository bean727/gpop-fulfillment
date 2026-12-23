begin;
select pg_advisory_xact_lock(hashtextextended('gpop-product-catalog',0));
do $import$
declare product uuid; actor uuid;
begin
 select id into actor from public.profiles where email='fakeacount77787@gmail.com' and role='admin' and not suspended;
 if actor is null then raise exception 'Workspace owner not found';end if;
 select id into product from public.products where depop_listing_url='https://www.depop.com/products/jo9n_anthony_pork-very-high-quality-high-end-4801/';
 if product is null then
  if exists(select 1 from public.product_catalog_codes where code='W40') or exists(select 1 from public.products where lower(name)=lower('No Brand Women''s Gold Watch')) then raise exception 'Review the existing watch before importing';end if;
  insert into public.products(name,listing_title,category,condition,description,specifications,dimensions,weight,depop_listing_url,suggested_resale_cents)
  values('No Brand Women''s Gold Watch','No Brand Women''s Gold Watch','Watches','Brand new',
   'Very high quality high end Women’s Gold plated analog bracelet watch with a round face accents #luxury #timepiece',
   E'Brand: No Brand\nColor: Gold\nMovement: Analog\nFace: Round\nFinish: Gold plated','','',
   'https://www.depop.com/products/jo9n_anthony_pork-very-high-quality-high-end-4801/',1999) returning id into product;
  insert into public.product_catalog_codes(code,product_id) values('W40',product);
  insert into public.administrator_audit_logs(actor_id,action,reference_id,details) values(actor,'import_depop_listing',product,jsonb_build_object('code','W40','source_listing_id','1051957704'));
 end if;
 insert into public.product_images(product_id,path,position)
 select product,'/catalog-products/w40/photo-'||n||'.jpg',n-1 from generate_series(1,3)n
 where not exists(select 1 from public.product_images i where i.product_id=product and i.path='/catalog-products/w40/photo-'||n||'.jpg');
end;
$import$;
commit;
