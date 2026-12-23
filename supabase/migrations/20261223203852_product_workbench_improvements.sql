begin;
alter table public.products add column if not exists tags text[] not null default '{}';
alter table public.products add column if not exists attributes jsonb not null default '{}';

create table public.product_revisions(
 id uuid primary key default gen_random_uuid(), product_id uuid not null references public.products(id),
 actor_id uuid references public.profiles(id), created_at timestamptz not null default now(),
 fields jsonb not null, photos jsonb not null
);
create index product_revisions_recent on public.product_revisions(product_id,created_at desc);
alter table public.product_revisions enable row level security;
revoke all on public.product_revisions from anon,authenticated;
grant select on public.product_revisions to authenticated;
create policy admin_product_revisions on public.product_revisions for select to authenticated using(public.is_admin());
create schema if not exists gpop_private;
revoke all on schema gpop_private from public,anon,authenticated;
create function gpop_private.snapshot_product(pid uuid) returns void language plpgsql security definer set search_path='' as $$
begin
 insert into public.product_revisions(product_id,actor_id,fields,photos)
 select p.id,auth.uid(),to_jsonb(p),coalesce((select jsonb_agg(jsonb_build_object('path',i.path,'position',i.position) order by i.position,i.id) from public.product_images i where i.product_id=p.id),'[]'::jsonb)
 from public.products p where p.id=pid;
 -- A small bounded edit history, rather than an unbounded copy of the catalog.
 delete from public.product_revisions where product_id=pid and id not in
 (select id from public.product_revisions where product_id=pid order by created_at desc,id desc limit 20);
end;$$;
revoke all on function gpop_private.snapshot_product(uuid) from public,anon,authenticated;
create function gpop_private.product_revision_trigger() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if (to_jsonb(old)-'archived'-'merged_into') is distinct from (to_jsonb(new)-'archived'-'merged_into') then
   perform gpop_private.snapshot_product(old.id);
 end if;
 return new;
end;$$;
revoke all on function gpop_private.product_revision_trigger() from public,anon,authenticated;
create trigger product_revision_before_update before update on public.products for each row execute function gpop_private.product_revision_trigger();

create function public.save_product_details(payload jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb; labels text[]; props jsonb;
begin
 if auth.uid() is null or not public.is_admin() then raise exception 'Administrator access required';end if;
 if jsonb_typeof(coalesce(payload->'tags','[]'::jsonb))<>'array' or jsonb_array_length(coalesce(payload->'tags','[]'::jsonb))>20 then raise exception 'Use up to 20 tags';end if;
 select coalesce(array_agg(distinct trim(value)) filter(where trim(value)<>''),'{}'::text[]) into labels from jsonb_array_elements_text(coalesce(payload->'tags','[]'::jsonb));
 if exists(select 1 from unnest(labels) label where length(label)>40) then raise exception 'Keep tags to 40 characters each';end if;
 props:=coalesce(payload->'attributes','{}'::jsonb);
 if jsonb_typeof(props)<>'object' or octet_length(props::text)>4000 then raise exception 'Product details are too long';end if;
 if exists(select 1 from jsonb_each_text(props) item where item.key not in ('movement','material','length','width','size','color','finish','closure') or length(item.value)>160) then raise exception 'Unsupported product detail';end if;
 result:=public.save_catalog_product(payload);
 update public.products set tags=labels,attributes=props where id=(result->>'id')::uuid and (tags is distinct from labels or attributes is distinct from props);
 return result;
end;$$;
revoke all on function public.save_product_details(jsonb) from public,anon;
grant execute on function public.save_product_details(jsonb) to authenticated;

create function public.set_product_media(pid uuid,photos jsonb,expected_paths text[]) returns void language plpgsql security definer set search_path='' as $$
declare paths text[]; prior text[];
begin
 if auth.uid() is null or not public.is_admin() then raise exception 'Administrator access required';end if;
 if jsonb_typeof(photos)<>'array' or jsonb_array_length(photos)>50 then raise exception 'Use up to 50 product photos';end if;
 perform 1 from public.products where id=pid and merged_into is null for update;
 if not found then raise exception 'Refresh this product before editing its photos';end if;
 select coalesce(array_agg(value order by ord),'{}'::text[]) into paths from jsonb_array_elements_text(photos) with ordinality p(value,ord);
 if exists(select 1 from unnest(paths) path where length(path)>1024 or trim(path)='') or cardinality(paths)<>(select count(distinct path) from unnest(paths) path) then raise exception 'Each photo must be a unique valid file';end if;
 select coalesce(array_agg(path order by position,id),'{}'::text[]) into prior from public.product_images where product_id=pid;
 if paths=prior then return;end if;
 if (select array_agg(path order by path) from unnest(prior) path) is distinct from (select array_agg(path order by path) from unnest(coalesce(expected_paths,'{}')) path) then raise exception 'Product photos changed in another session. Refresh before saving';end if;
 if exists(select 1 from unnest(paths) p(path) where not exists(select 1 from public.product_images image where image.path=p.path) and not exists(select 1 from storage.objects object where object.bucket_id='product-assets' and object.name=p.path)) then raise exception 'Upload each photo before saving it';end if;
 perform gpop_private.snapshot_product(pid);
 delete from public.product_images where product_id=pid and not(path=any(paths));
 insert into public.product_images(product_id,path,position)
 select pid,path,(ord-1)::integer from unnest(paths) with ordinality p(path,ord) where not exists(select 1 from public.product_images image where image.product_id=pid and image.path=p.path);
 update public.product_images image set position=(p.ord-1)::integer from unnest(paths) with ordinality p(path,ord) where image.product_id=pid and image.path=p.path;
 insert into public.administrator_audit_logs(actor_id,action,reference_id,details) values(auth.uid(),'set_product_media',pid,jsonb_build_object('photo_count',cardinality(paths)));
end;$$;
revoke all on function public.set_product_media(uuid,jsonb,text[]) from public,anon;
grant execute on function public.set_product_media(uuid,jsonb,text[]) to authenticated;

create function public.bulk_product_category(ids uuid[],category_name text) returns void language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or not public.is_admin() then raise exception 'Administrator access required';end if;
 if ids is null or cardinality(ids) not between 1 and 100 or array_position(ids,null) is not null then raise exception 'Choose 1 to 100 products';end if;
 if length(trim(category_name)) not between 1 and 80 then raise exception 'Enter a category up to 80 characters';end if;
 update public.products set category=trim(category_name) where id=any(ids) and merged_into is null;
 insert into public.administrator_audit_logs(actor_id,action,details) values(auth.uid(),'bulk_product_category',jsonb_build_object('ids',ids,'category',trim(category_name)));
end;$$;
revoke all on function public.bulk_product_category(uuid[],text) from public,anon;
grant execute on function public.bulk_product_category(uuid[],text) to authenticated;
notify pgrst,'reload schema';
commit;
