create or replace function public.rename_seller(seller_id uuid, display_name text, expected_name text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare target public.profiles; cleaned text;
begin
 if not coalesce(public.is_admin(),false) then raise exception 'Administrator access required';end if;
 if display_name is null then raise exception 'Enter a name, or leave it blank to use the email address';end if;
 cleaned:=trim(regexp_replace(display_name,'[[:space:]]+',' ','g'));
 if length(cleaned)>160 then raise exception 'Use a name with up to 160 characters';end if;
 select * into target from public.profiles p where p.id=seller_id and p.role='seller' for update;
 if not found then raise exception 'Seller account not found';end if;
 if target.name is distinct from expected_name then raise exception 'This name changed. Close the editor, refresh, and try again';end if;
 if target.name is distinct from cleaned then
  update public.profiles p set name=cleaned where p.id=target.id;
  insert into public.administrator_audit_logs(actor_id,action,reference_id) values(auth.uid(),'rename_seller',target.id);
 end if;
 return jsonb_build_object('id',target.id,'name',cleaned);
end;$$;
revoke all on function public.rename_seller(uuid,text,text) from public,anon;
grant execute on function public.rename_seller(uuid,text,text) to authenticated;
