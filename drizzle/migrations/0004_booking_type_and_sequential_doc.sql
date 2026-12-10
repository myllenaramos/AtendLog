create or replace function public.busy_slots()
returns jsonb language sql stable security definer set search_path = public as $$
  select case when auth.uid() is null or public.my_role() is null then '[]'::jsonb else
    coalesce((select jsonb_agg(case when e->>'createdBy' = auth.uid()::text then e || jsonb_build_object('mine', true)
      else jsonb_build_object('id', e->>'id','date', e->>'date','start', e->>'start','end', e->>'end','dock', e->>'dock','type', e->>'type') end)
      from public.app_state s, jsonb_array_elements(s.value) e where s.key = 'data'), '[]'::jsonb) end
$$;

create or replace function public.create_booking(b jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare cur jsonb; nb jsonb; seq bigint;
begin
  if auth.uid() is null or not (public.has_role(auth.uid(),'transporter') or public.has_role(auth.uid(),'admin')) then
    raise exception 'Sem permissão';
  end if;
  if coalesce(b->>'date','')='' or coalesce(b->>'start','')='' or coalesce(b->>'end','')='' or coalesce(trim(b->>'dock'),'')='' then
    raise exception 'Dados incompletos';
  end if;
  insert into public.app_state(key, value) values ('data','[]'::jsonb) on conflict (key) do nothing;
  select value into cur from public.app_state where key='data' for update;
  if exists (select 1 from jsonb_array_elements(coalesce(cur,'[]'::jsonb)) e
     where e->>'date' = b->>'date' and lower(coalesce(e->>'dock','')) = lower(trim(b->>'dock'))
       and (b->>'start') < (e->>'end') and (b->>'end') > (e->>'start')) then
    raise exception 'Já existe agendamento nessa doca e nesse horário.';
  end if;
  select coalesce(max(substring(e->>'doc' from '^DT-(\d+)$')::bigint), 0) + 1 into seq
    from jsonb_array_elements(coalesce(cur,'[]'::jsonb)) e;
  nb := (b - 'mine') || jsonb_build_object('id', 'ag' || floor(extract(epoch from clock_timestamp())*1000)::bigint::text || substr(md5(random()::text),1,4),
                               'createdBy', auth.uid()::text, 'doc', 'DT-' || lpad(seq::text, 6, '0'));
  update public.app_state set value = coalesce(cur,'[]'::jsonb) || jsonb_build_array(nb), updated_at = now() where key='data';
  return nb;
end $$;
revoke all on function public.create_booking(jsonb) from public, anon;
grant execute on function public.create_booking(jsonb) to authenticated;