-- LEADFLOW BETA — Supabase PostgreSQL schema
-- Run this file in Supabase SQL Editor on a NEW project.
-- IMPORTANT: create your first auth user only after running this script.
create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  full_name text,
  role text not null default 'rep' check (role in ('admin','rep')),
  created_at timestamptz not null default now()
);

create table if not exists public.leads (
  id uuid primary key default gen_random_uuid(),
  company text not null,
  contact_name text not null,
  email text,
  phone text,
  service text not null default 'Site vitrine',
  estimated_value numeric(12,2) not null default 0 check (estimated_value >= 0),
  source text not null default 'Autre',
  status text not null default 'new' check (status in ('new','contacted','qualified','handed_off','won','lost')),
  notes text,
  assigned_to uuid not null references public.profiles(id),
  created_by uuid not null default auth.uid() references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.activity_log (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid references public.leads(id) on delete set null,
  actor_id uuid references public.profiles(id) on delete set null,
  description text not null,
  created_at timestamptz not null default now()
);

create or replace function public.is_admin()
returns boolean language sql stable security definer
set search_path = public
as $$ select exists(select 1 from public.profiles where id = auth.uid() and role = 'admin') $$;

create or replace function public.touch_updated_at()
returns trigger language plpgsql
as $$ begin new.updated_at = now(); return new; end $$;

drop trigger if exists leads_touch_updated_at on public.leads;
create trigger leads_touch_updated_at before update on public.leads
for each row execute function public.touch_updated_at();

create or replace function public.create_profile_for_new_user()
returns trigger language plpgsql security definer
set search_path = public
as $$
begin
  insert into public.profiles(id,email,full_name,role)
  values(new.id,new.email,coalesce(new.raw_user_meta_data->>'full_name',''), 'rep')
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
for each row execute function public.create_profile_for_new_user();

alter table public.profiles enable row level security;
alter table public.leads enable row level security;
alter table public.activity_log enable row level security;

drop policy if exists "profiles read self or admin" on public.profiles;
create policy "profiles read self or admin" on public.profiles
for select to authenticated using (id = auth.uid() or public.is_admin());

drop policy if exists "admin update profiles" on public.profiles;
create policy "admin update profiles" on public.profiles
for update to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "lead read assigned or admin" on public.leads;
create policy "lead read assigned or admin" on public.leads
for select to authenticated using (assigned_to = auth.uid() or public.is_admin());

drop policy if exists "rep create own lead or admin" on public.leads;
create policy "rep create own lead or admin" on public.leads
for insert to authenticated with check (
  (assigned_to = auth.uid() and created_by = auth.uid()) or public.is_admin()
);

-- Representatives may update only their own leads and cannot confirm wins/losses.
drop policy if exists "rep update own nonfinal lead" on public.leads;
create policy "rep update own nonfinal lead" on public.leads
for update to authenticated using (
  assigned_to = auth.uid() and status not in ('won','lost')
) with check (
  assigned_to = auth.uid() and status in ('new','contacted','qualified','handed_off')
);

drop policy if exists "admin update all leads" on public.leads;
create policy "admin update all leads" on public.leads
for update to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "activity read relevant" on public.activity_log;
create policy "activity read relevant" on public.activity_log
for select to authenticated using (
  public.is_admin() or actor_id = auth.uid() or exists (
    select 1 from public.leads l where l.id = lead_id and l.assigned_to = auth.uid()
  )
);

drop policy if exists "activity insert self" on public.activity_log;
create policy "activity insert self" on public.activity_log
for insert to authenticated with check (actor_id = auth.uid() or public.is_admin());

-- Add a log entry when a lead is created or updated.
create or replace function public.log_lead_activity()
returns trigger language plpgsql security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.activity_log(lead_id,actor_id,description)
    values(new.id,auth.uid(),'Nouveau prospect : ' || new.company);
  elsif old.status is distinct from new.status then
    insert into public.activity_log(lead_id,actor_id,description)
    values(new.id,auth.uid(),'Statut modifié : ' || old.status || ' → ' || new.status);
  elsif old.assigned_to is distinct from new.assigned_to then
    insert into public.activity_log(lead_id,actor_id,description)
    values(new.id,auth.uid(),'Prospect réattribué : ' || new.company);
  end if;
  return new;
end $$;

drop trigger if exists leads_activity on public.leads;
create trigger leads_activity after insert or update on public.leads
for each row execute function public.log_lead_activity();

grant usage on schema public to authenticated;
grant select, update on public.profiles to authenticated;
grant select, insert on public.leads to authenticated;
grant select, insert on public.activity_log to authenticated;

-- Status changes are performed through narrowly-scoped RPC functions.
-- This prevents representatives from changing lead ownership or deal values
-- through direct table updates.
revoke update on public.leads from authenticated;

create or replace function public.update_lead_status(p_lead_id uuid, p_status text)
returns void language plpgsql security definer
set search_path = public
as $$
declare
  v_assigned_to uuid;
begin
  if p_status not in ('new','contacted','qualified','handed_off','won','lost') then
    raise exception 'Statut invalide';
  end if;
  select assigned_to into v_assigned_to from public.leads where id = p_lead_id;
  if not found then raise exception 'Prospect introuvable'; end if;

  if public.is_admin() then
    update public.leads set status = p_status where id = p_lead_id;
  else
    if v_assigned_to <> auth.uid() then raise exception 'Accès refusé'; end if;
    if p_status not in ('new','contacted','qualified','handed_off') then
      raise exception 'Seul l’administrateur peut clôturer une vente';
    end if;
    update public.leads set status = p_status
    where id = p_lead_id and assigned_to = auth.uid()
      and status not in ('won','lost');
  end if;
end $$;

create or replace function public.assign_lead(p_lead_id uuid, p_assigned_to uuid)
returns void language plpgsql security definer
set search_path = public
as $$
begin
  if not public.is_admin() then raise exception 'Accès réservé à l’administrateur'; end if;
  if not exists(select 1 from public.profiles where id = p_assigned_to and role = 'rep') then
    raise exception 'Apporteur introuvable';
  end if;
  update public.leads set assigned_to = p_assigned_to where id = p_lead_id;
  if not found then raise exception 'Prospect introuvable'; end if;
end $$;

grant execute on function public.update_lead_status(uuid,text) to authenticated;
grant execute on function public.assign_lead(uuid,uuid) to authenticated;

-- BOOTSTRAP ADMIN:
-- 1) Create your own user in Supabase Authentication > Users > Add user.
-- 2) Replace the email below and run this query once:
-- update public.profiles set role='admin', full_name='Ton nom' where email='TON_EMAIL';
-- Never make this update available to representatives.
