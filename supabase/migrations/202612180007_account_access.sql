begin;
alter table public.profiles add column if not exists removed_at timestamptz;
create or replace function public.set_account_role(target_id uuid,new_role text,expected_role text) returns void language plpgsql security definer set search_path='' as $$
declare target public.profiles;
begin
 if not coalesce(public.is_admin(),false) then raise exception 'Administrator access required';end if;
 if new_role is null or new_role not in ('admin','seller') then raise exception 'Choose admin or seller';end if;
 perform pg_advisory_xact_lock(hashtextextended('gpop-account-access',0));
 if not coalesce(public.is_admin(),false) then raise exception 'Administrator access required';end if;
 select * into target from public.profiles where id=target_id for update;
 if not found or target.suspended or target.removed_at is not null then raise exception 'Choose an active account';end if;
 if target.role is distinct from expected_role then raise exception 'This role changed. Refresh before trying again';end if;
 if target.role=new_role then return;end if;
 if target_id=auth.uid() then raise exception 'You cannot change your own administrator role';end if;
 update public.profiles set role=new_role where id=target_id;
 insert into public.administrator_audit_logs(actor_id,action,reference_id,details) values(auth.uid(),'set_account_role',target_id,jsonb_build_object('old_role',target.role,'new_role',new_role));
end;$$;
revoke all on function public.set_account_role(uuid,text,text) from public,anon;
grant execute on function public.set_account_role(uuid,text,text) to authenticated;
create or replace function public.account_password_event(actor uuid,target_id uuid,event text) returns void language plpgsql security definer set search_path='' as $$
begin
 if event is null or event not in ('password_change_attempt','password_changed') then raise exception 'Invalid event';end if;
 if not exists(select 1 from public.profiles p join auth.users u on u.id=p.id where p.id=actor and p.role='admin' and not p.suspended and p.removed_at is null and u.email_confirmed_at is not null) then raise exception 'Administrator access required';end if;
 if actor=target_id or not exists(select 1 from public.profiles where id=target_id and not suspended and removed_at is null) then raise exception 'Choose another active account';end if;
 perform pg_advisory_xact_lock(hashtextextended('gpop-account-access',0));
 if event='password_change_attempt' and (select count(*) from public.administrator_audit_logs where actor_id=actor and action='password_change_attempt' and created_at>now()-interval '1 minute')>=5 then raise exception 'Please wait a minute before changing another password';end if;
 insert into public.administrator_audit_logs(actor_id,action,reference_id) values(actor,event,target_id);
end;$$;
revoke all on function public.account_password_event(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.account_password_event(uuid,uuid,text) to service_role;
create or replace function public.account_access_capabilities() returns jsonb language sql stable security definer set search_path='' as $$
 select case when public.is_admin() then jsonb_build_object('remove_sellers',to_regprocedure('public.remove_seller(uuid)') is not null) else '{}'::jsonb end;
$$;
revoke all on function public.account_access_capabilities() from public,anon;
grant execute on function public.account_access_capabilities() to authenticated;
commit;
