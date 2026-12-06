begin;

create table public.employee_document_expiries (
  employee_id uuid not null references public.employees(id) on delete cascade,
  kind text not null check (kind in ('passport', 'permit')),
  expires_on date not null,
  primary key (employee_id, kind)
);
create index employee_document_expiry_date on public.employee_document_expiries(expires_on);
alter table public.employee_document_expiries enable row level security;
revoke all on public.employee_document_expiries from public, anon, authenticated;
grant select on public.employee_document_expiries to authenticated;
grant select, insert, update, delete on public.employee_document_expiries to service_role;
create policy admin_document_expiries on public.employee_document_expiries for select to authenticated
  using ((select jjs_private.admin()));

alter table public.notifications add column document_employee_id uuid references public.employees(id) on delete cascade;
alter table public.notifications add column document_kind text check (document_kind in ('passport', 'permit'));
alter table public.notifications add column document_expires_on date;
create index document_expiry_notifications on public.notifications(document_employee_id, document_kind)
  where document_employee_id is not null;

alter policy notices_read on public.notifications using (
  profile_id = (select auth.uid()) and (select jjs_private.role()) in ('admin','supervisor','worker','client')
  and (document_employee_id is null or (select jjs_private.role()) in ('admin','supervisor'))
);
alter policy notices_mark_read on public.notifications using (
  profile_id = (select auth.uid()) and (select jjs_private.role()) in ('admin','supervisor','worker','client')
  and (document_employee_id is null or (select jjs_private.role()) in ('admin','supervisor'))
);

create or replace function public.current_workspace_account() returns table(role text, owner_id uuid, name text)
language sql stable security definer set search_path = '' as $$
  select p.role, case p.role
    when 'worker' then jjs_private.employee()
    when 'client' then jjs_private.client()
    else p.id
  end, p.full_name
  from public.profiles p where p.id = (select auth.uid()) and p.active
    and p.role in ('admin','supervisor','worker','client')
$$;

create function public.enqueue_document_expiry_reminders(clock_time timestamptz default now()) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  local_day date := (clock_time at time zone 'Asia/Kuala_Lumpur')::date;
  queued integer;
begin
  delete from public.notifications n
    where n.document_employee_id is not null and (
      not exists (
        select 1 from public.employee_document_expiries d
        join public.employees e on e.id = d.employee_id and e.active
        where d.employee_id = n.document_employee_id
          and d.kind = n.document_kind and d.expires_on = n.document_expires_on
      )
      or not exists (select 1 from public.profiles p where p.id = n.profile_id and p.active and p.role in ('admin','supervisor'))
    );

  insert into public.notifications (
    profile_id, dedupe_key, title, detail, document_employee_id, document_kind, document_expires_on
  )
  select p.id, concat_ws(':', 'document-expiry',d.employee_id,d.kind,d.expires_on),
    case d.kind when 'passport' then 'Passport expiring' else 'Work permit expiring' end,
    e.name || ' · Expires ' || to_char(d.expires_on, 'DD Mon YYYY'),
    d.employee_id,d.kind,d.expires_on
  from public.employee_document_expiries d
  join public.employees e on e.id = d.employee_id and e.active
  cross join public.profiles p
  where p.active and p.role in ('admin','supervisor') and d.expires_on between local_day and local_day + 14
  on conflict (profile_id, dedupe_key) do nothing;
  get diagnostics queued = row_count;
  return queued;
end $$;

revoke all on function public.enqueue_document_expiry_reminders(timestamptz) from public, anon, authenticated;
grant execute on function public.enqueue_document_expiry_reminders(timestamptz) to service_role;

commit;
