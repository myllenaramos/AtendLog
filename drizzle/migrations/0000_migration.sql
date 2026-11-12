create type public.app_role as enum ('admin', 'viewer', 'transporter');

create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade not null unique,
  role app_role not null,
  created_at timestamptz not null default now()
);
grant select on public.user_roles to authenticated;
grant all on public.user_roles to service_role;
alter table public.user_roles enable row level security;

create or replace function public.has_role(_user_id uuid, _role app_role)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.user_roles where user_id = _user_id and role = _role)
$$;

create or replace function public.my_role()
returns app_role language sql stable security definer set search_path = public as $$
  select role from public.user_roles where user_id = auth.uid()
$$;

create or replace function public.has_any_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.user_roles where role = 'admin')
$$;
grant execute on function public.has_any_admin() to anon, authenticated;
grant execute on function public.my_role() to authenticated;

create policy "Own role readable" on public.user_roles for select to authenticated
  using (user_id = auth.uid() or public.has_role(auth.uid(), 'admin'));

-- Shared app state (bookings, settings, blocks, vehicles)
create table public.app_state (
  key text primary key,
  value jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);
grant select, insert, update on public.app_state to authenticated;
grant all on public.app_state to service_role;
alter table public.app_state enable row level security;

create policy "Staff read all state" on public.app_state for select to authenticated
  using (public.has_role(auth.uid(),'admin') or public.has_role(auth.uid(),'viewer')
     or (key <> 'data' and public.has_role(auth.uid(),'transporter')));
create policy "Admin insert state" on public.app_state for insert to authenticated
  with check (public.has_role(auth.uid(),'admin'));
create policy "Admin update state" on public.app_state for update to authenticated
  using (public.has_role(auth.uid(),'admin')) with check (public.has_role(auth.uid(),'admin'));

-- Transporters only see occupied time + dock
create or replace function public.busy_slots()
returns jsonb language sql stable security definer set search_path = public as $$
  select case when auth.uid() is null or public.my_role() is null then '[]'::jsonb else
    coalesce((select jsonb_agg(jsonb_build_object('id', e->>'id','date', e->>'date','start', e->>'start','end', e->>'end','dock', e->>'dock'))
      from public.app_state s, jsonb_array_elements(s.value) e where s.key = 'data'), '[]'::jsonb) end
$$;
grant execute on function public.busy_slots() to authenticated;

-- First account becomes admin; afterwards only admin-created accounts allowed
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.user_roles where role = 'admin') then
    insert into public.user_roles(user_id, role) values (new.id, 'admin');
  elsif coalesce(new.raw_app_meta_data->>'created_by_admin','') <> 'true' then
    raise exception 'Cadastro público desativado';
  end if;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();