-- Nali Web · esquema Supabase. Ejecuta completo en SQL Editor / migración.
create extension if not exists pgcrypto with schema extensions;

create table public.profiles(
  id uuid primary key references auth.users on delete cascade,
  username text unique not null, email text,
  beta boolean not null default false, early_access boolean not null default false,
  created_at timestamptz not null default now());
create table public.subscribers(
  id bigint generated always as identity primary key,
  email text not null unique check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  notify_push boolean not null default false, newsletter boolean not null default true,
  created_at timestamptz not null default now());
create table public.stats(id int primary key default 1 check (id=1), registered int not null default 0);
insert into public.stats values (1,0);
create table public.announcements(id bigint generated always as identity primary key, title text not null, body text, created_at timestamptz not null default now());
create table public.admin_secret(id int primary key default 1 check (id=1), pin_hash text not null);
create table public.admin_unlocks(user_id uuid primary key, until timestamptz not null default now(), fails int not null default 0, last_fail timestamptz);

alter table public.profiles enable row level security;
alter table public.subscribers enable row level security;
alter table public.stats enable row level security;
alter table public.announcements enable row level security;
alter table public.admin_secret enable row level security;
alter table public.admin_unlocks enable row level security;

create policy "perfil propio" on public.profiles for select to authenticated using (auth.uid()=id);
create policy "alta aviso" on public.subscribers for insert to anon, authenticated with check (true);
create policy "contador publico" on public.stats for select to anon, authenticated using (true);
create policy "novedades publicas" on public.announcements for select to anon, authenticated using (true);
-- Sin políticas de update/insert en profiles: los flags beta solo cambian vía admin_set_access().

alter publication supabase_realtime add table public.stats;

create function public.bump_stats() returns trigger language plpgsql security definer set search_path='' as $$
begin update public.stats set registered=registered+1 where id=1; return new; end $$;
create trigger t_sub after insert on public.subscribers for each row execute function public.bump_stats();
create trigger t_prof after insert on public.profiles for each row execute function public.bump_stats();

create function public.handle_new_user() returns trigger language plpgsql security definer set search_path='' as $$
declare u text := coalesce(nullif(new.raw_user_meta_data->>'username',''), split_part(new.email,'@',1));
begin
  begin insert into public.profiles(id,username,email) values (new.id,u,new.email);
  exception when unique_violation then
    insert into public.profiles(id,username,email) values (new.id,u||'_'||substr(new.id::text,1,4),new.email);
  end; return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

-- ===== Admin (email verificado + PIN) =====
create function public.is_admin() returns boolean language sql stable security definer set search_path='' as $$
  select exists(select 1 from auth.users u where u.id=auth.uid()
    and lower(u.email)=lower('Lunethos.dev@gmail.com') and u.email_confirmed_at is not null) $$;

create function public.admin_set_pin(p_pin text) returns void language sql security definer set search_path='' as $$
  insert into public.admin_secret(id,pin_hash) values (1, extensions.crypt(p_pin, extensions.gen_salt('bf')))
  on conflict (id) do update set pin_hash=excluded.pin_hash $$;

create function public.admin_unlock(p_pin text) returns boolean language plpgsql security definer set search_path='' as $$
declare r public.admin_unlocks; ok boolean;
begin
  if not public.is_admin() then return false; end if;
  select * into r from public.admin_unlocks where user_id=auth.uid();
  if found and r.fails>=5 and r.last_fail > now()-interval '15 minutes' then raise exception 'locked'; end if;
  select pin_hash = extensions.crypt(p_pin, pin_hash) into ok from public.admin_secret where id=1;
  if coalesce(ok,false) then
    insert into public.admin_unlocks(user_id,until,fails) values (auth.uid(), now()+interval '30 minutes', 0)
    on conflict (user_id) do update set until=excluded.until, fails=0;
    return true;
  end if;
  insert into public.admin_unlocks(user_id,until,fails,last_fail) values (auth.uid(), now(), 1, now())
  on conflict (user_id) do update set fails=public.admin_unlocks.fails+1, last_fail=now();
  return false;
end $$;

create function public.admin_ok() returns boolean language sql stable security definer set search_path='' as $$
  select public.is_admin() and exists(select 1 from public.admin_unlocks where user_id=auth.uid() and until>now()) $$;

create function public.admin_search(q text) returns table(id uuid, username text, email text, beta boolean, early_access boolean)
language plpgsql security definer set search_path='' as $$
begin
  if not public.admin_ok() then raise exception 'forbidden'; end if;
  return query select p.id,p.username,p.email,p.beta,p.early_access from public.profiles p
   where p.id::text=q or p.username ilike q||'%' or p.email ilike q||'%' order by p.created_at desc limit 20;
end $$;

create function public.admin_set_access(p_user uuid, p_beta boolean, p_early boolean) returns void
language plpgsql security definer set search_path='' as $$
begin
  if not public.admin_ok() then raise exception 'forbidden'; end if;
  update public.profiles set beta=p_beta, early_access=p_early where id=p_user;
end $$;

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.admin_unlock(text), public.admin_search(text), public.admin_set_access(uuid,boolean,boolean), public.is_admin() to authenticated;
-- Define tu PIN UNA vez desde el SQL Editor (no lo pongas en migraciones):
--   select public.admin_set_pin('TU_PIN');
