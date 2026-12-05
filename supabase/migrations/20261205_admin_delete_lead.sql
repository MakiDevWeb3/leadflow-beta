-- LeadFlow: autoriser uniquement l'administrateur à supprimer un prospect.
-- À exécuter une seule fois dans Supabase > SQL Editor sur le projet existant.
create or replace function public.delete_lead(p_lead_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_company text;
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'Action réservée à l’administrateur';
  end if;

  select company into v_company
  from public.leads
  where id = p_lead_id;

  if not found then
    raise exception 'Prospect introuvable';
  end if;

  insert into public.activity_log(lead_id, actor_id, description)
  values (p_lead_id, auth.uid(), 'Prospect supprimé : ' || v_company);

  delete from public.leads where id = p_lead_id;
end;
$$;

revoke all on function public.delete_lead(uuid) from public;
grant execute on function public.delete_lead(uuid) to authenticated;
