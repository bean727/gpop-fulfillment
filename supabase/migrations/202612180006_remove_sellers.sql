begin;
alter table public.profiles add column if not exists removed_at timestamptz;
create or replace function public.protect_administrator_audit() returns trigger language plpgsql set search_path='' as $$
begin
 if tg_op='DELETE' and old.action='suspend_seller' and public.is_admin()
  and exists(select 1 from public.profiles where id=old.reference_id and role='seller' and removed_at is not null)
  and exists(select 1 from public.administrator_audit_logs where action='remove_seller' and reference_id=old.reference_id)
 then return old;end if;
 raise exception 'Audit records are immutable';
end;$$;
drop trigger if exists immutable on public.administrator_audit_logs;
create trigger immutable before update or delete on public.administrator_audit_logs for each row execute function public.protect_administrator_audit();
create or replace function public.remove_seller(seller_id uuid) returns void language plpgsql security definer set search_path='' as $$
declare target public.profiles;
begin
 if not coalesce(public.is_admin(),false) then raise exception 'Administrator access required';end if;
 select * into target from public.profiles where id=seller_id and role='seller' for update;
 if not found then raise exception 'Seller account not found';end if;
 if target.removed_at is not null then return;end if;
 update public.profiles set suspended=true,removed_at=now(),invitation_id=null where id=target.id;
 insert into public.administrator_audit_logs(actor_id,action,reference_id) values(auth.uid(),'remove_seller',target.id);
 delete from public.invitations where lower(email)=lower(target.email);
 delete from public.administrator_audit_logs where action='suspend_seller' and reference_id=target.id;
 if to_regclass('public.label_share_keys') is not null then
  execute 'update public.label_share_keys set expires_at=now() where user_id=$1' using target.id;
 end if;
end;$$;
revoke all on function public.remove_seller(uuid) from public,anon;
grant execute on function public.remove_seller(uuid) to authenticated;
-- Older app sessions must use the same removal rules rather than recreating suspension history.
do $migration$
declare definition text;
begin
 definition:=pg_get_functiondef('public.workspace_command(text,jsonb)'::regprocedure);
 definition:=replace(definition,'update public.profiles set suspended=(payload->>''suspended'')::boolean where id=rid and role=''seller'';',
 'if (payload->>''suspended'')::boolean then perform public.remove_seller(rid);return jsonb_build_object(''id'',rid);else if exists(select 1 from public.profiles where id=rid and removed_at is not null) then raise exception ''This seller has been removed'';end if;update public.profiles set suspended=false where id=rid and role=''seller'';end if;');
 execute definition;
end;$migration$;
commit;
