-- iPhone sharing only creates private, temporary drafts. It never creates orders or credits.
begin;
create table public.label_share_keys (
 user_id uuid primary key references public.profiles(id) on delete cascade,
 token_hash text not null unique,
 expires_at timestamptz not null default now()+interval '90 days',
 usage_date date not null default current_date,
 uploads_today integer not null default 0 check(uploads_today>=0)
);
create table public.label_share_drafts (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references public.profiles(id) on delete cascade,
 path text not null unique,
 name text not null,
 mime text not null check(mime in ('application/pdf','image/png','image/jpeg')),
 bytes integer not null check(bytes between 1 and 10485760),
 ready boolean not null default false,
 created_at timestamptz not null default now(),
 expires_at timestamptz not null default now()+interval '24 hours'
);
create index label_share_drafts_expiry on public.label_share_drafts(expires_at);
alter table public.label_share_keys enable row level security;
alter table public.label_share_drafts enable row level security;
revoke all on public.label_share_keys,public.label_share_drafts from anon,authenticated;
grant all on public.label_share_keys,public.label_share_drafts to service_role;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('label-share-drafts','label-share-drafts',false,10485760,array['application/pdf','image/png','image/jpeg'])
on conflict(id) do nothing;
create function public.label_share_settings(action text default 'status') returns jsonb
language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); token text; expiry timestamptz;
begin
 if not public.active_user() or not exists(select 1 from public.profiles where id=uid and role='seller') then raise exception 'Use an active seller account to set up iPhone sharing';end if;
 if action='enable' then
  token:='gpop_share_'||replace(gen_random_uuid()::text,'-','')||replace(gen_random_uuid()::text,'-','');
  insert into public.label_share_keys(user_id,token_hash) values(uid,encode(sha256(convert_to(token,'UTF8')),'hex'))
  on conflict(user_id) do update set token_hash=excluded.token_hash,expires_at=now()+interval '90 days';
  return jsonb_build_object('key',token,'expires_at',now()+interval '90 days');
 elsif action='disable' then
  delete from public.label_share_keys where user_id=uid;
  return jsonb_build_object('enabled',false);
 elsif action<>'status' then raise exception 'Unknown sharing action';end if;
 select expires_at into expiry from public.label_share_keys where user_id=uid and expires_at>now();
 return jsonb_build_object('enabled',expiry is not null,'expires_at',expiry);
end $$;
revoke all on function public.label_share_settings(text) from public,anon;
grant execute on function public.label_share_settings(text) to authenticated;
create function public.reserve_label_share(hash text,filename text,file_mime text,file_bytes integer) returns public.label_share_drafts
language plpgsql security definer set search_path='' as $$
declare k public.label_share_keys; draft public.label_share_drafts; draft_id uuid:=gen_random_uuid(); ext text;
begin
 select * into k from public.label_share_keys where token_hash=hash and expires_at>now() for update;
 if not found or not exists(select 1 from public.profiles p join auth.users u on u.id=p.id where p.id=k.user_id and p.role='seller' and not p.suspended and u.email_confirmed_at is not null) then raise exception 'Sharing key is expired or disabled. Generate a new key in GPOP Settings';end if;
 if k.usage_date=current_date and k.uploads_today>=60 then raise exception 'Daily sharing limit reached (60 labels)';end if;
 if (select count(*) from public.label_share_drafts where user_id=k.user_id and expires_at>now())>=20 then raise exception 'Open your pending shared labels before sending more (20 draft limit)';end if;
 if file_bytes not between 1 and 10485760 or length(filename) not between 1 and 180 or file_mime not in ('application/pdf','image/png','image/jpeg') then raise exception 'Choose a PDF, PNG or JPG up to 10 MB';end if;
 ext:=case file_mime when 'application/pdf' then 'pdf' when 'image/png' then 'png' else 'jpg' end;
 update public.label_share_keys set usage_date=current_date,uploads_today=case when usage_date=current_date then uploads_today+1 else 1 end where user_id=k.user_id;
 insert into public.label_share_drafts(id,user_id,path,name,mime,bytes) values(draft_id,k.user_id,k.user_id::text||'/'||draft_id::text||'.'||ext,filename,file_mime,file_bytes) returning * into draft;
 return draft;
end $$;
revoke all on function public.reserve_label_share(text,text,text,integer) from public,anon,authenticated;
grant execute on function public.reserve_label_share(text,text,text,integer) to service_role;
commit;
