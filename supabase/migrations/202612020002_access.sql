begin;

create schema if not exists jjs_private;
revoke all on schema jjs_private from public;
grant usage on schema jjs_private to authenticated;

create function jjs_private.role() returns text
language sql stable security definer set search_path = '' as $$
  select role from public.profiles where id = (select auth.uid()) and active
$$;
create function jjs_private.employee() returns uuid
language sql stable security definer set search_path = '' as $$
  select id from public.employees where profile_id = (select auth.uid()) and active and (select jjs_private.role()) = 'worker'
$$;
create function jjs_private.client() returns uuid
language sql stable security definer set search_path = '' as $$
  select u.client_id from public.client_users u join public.clients c on c.id = u.client_id
  where u.profile_id = (select auth.uid()) and c.active and (select jjs_private.role()) = 'client'
$$;
create function jjs_private.admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select jjs_private.role()) = 'admin', false)
$$;
create function jjs_private.site(target uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select (select jjs_private.admin())
    or exists (select 1 from public.properties p join public.contracts c on c.id = p.contract_id where p.id = target and c.client_id = (select jjs_private.client()))
    or exists (select 1 from public.employee_property_assignments where property_id = target and employee_id = (select jjs_private.employee()))
    or exists (select 1 from public.cleaning_tasks where property_id = target and employee_id = (select jjs_private.employee()))
$$;
create function jjs_private.can_read_photo(target uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.evidence_photos p
    left join public.task_submissions s on s.id = p.submission_id
    left join public.cleaning_tasks t on t.id = s.task_id
    left join public.task_reviews r on r.submission_id = s.id
    left join public.complaints c on c.id = p.complaint_id
    where p.id = target and ((select jjs_private.admin())
      or (s.employee_id = (select jjs_private.employee()) and t.employee_id = s.employee_id)
      or (t.client_id = (select jjs_private.client()) and r.verdict = 'Verified')
      or c.client_id = (select jjs_private.client()))
  )
$$;
revoke all on all functions in schema jjs_private from public;
grant execute on all functions in schema jjs_private to authenticated;

do $$
declare row_name text;
begin
  foreach row_name in array array[
    'roles','profiles','employees','clients','client_users','property_categories','contracts','properties','buildings','floors','cleaning_areas',
    'employee_property_assignments','employee_area_assignments','schedule_templates','schedule_assignments','schedule_sessions','cleaning_tasks',
    'task_submissions','task_reviews','task_status_history','complaints','complaint_updates','evidence_photos','notifications','push_subscriptions',
    'push_deliveries','retention_settings','storage_cleanup_logs','application_settings','audit_logs'
  ] loop
    execute format('alter table public.%I enable row level security', row_name);
    execute format('revoke all on public.%I from public, anon, authenticated', row_name);
    execute format('grant select, insert, update, delete on public.%I to service_role', row_name);
  end loop;
end $$;

grant select on public.roles, public.profiles, public.employees, public.clients, public.client_users, public.property_categories, public.contracts,
public.properties, public.buildings, public.floors, public.cleaning_areas, public.employee_property_assignments, public.employee_area_assignments,
public.schedule_templates, public.schedule_assignments, public.schedule_sessions, public.cleaning_tasks, public.task_submissions, public.task_reviews,
public.task_status_history, public.complaints, public.complaint_updates, public.notifications, public.retention_settings, public.storage_cleanup_logs,
public.application_settings, public.audit_logs to authenticated;
grant select (id,submission_id,complaint_id,kind,file_bytes,captured_at,uploaded_at,expires_at,expired_at) on public.evidence_photos to authenticated;

create policy roles_read on public.roles for select to authenticated using ((select jjs_private.admin()));
create policy profiles_read on public.profiles for select to authenticated using (id = (select auth.uid()) or (select jjs_private.admin()));
create policy employee_read on public.employees for select to authenticated using (id = (select jjs_private.employee()) or (select jjs_private.admin()));
create policy client_read on public.clients for select to authenticated using (id = (select jjs_private.client()) or (select jjs_private.admin()));
create policy client_users_read on public.client_users for select to authenticated using (profile_id = (select auth.uid()) or (select jjs_private.admin()));
create policy category_read on public.property_categories for select to authenticated using ((select jjs_private.role()) in ('admin','worker','client'));
create policy contract_read on public.contracts for select to authenticated using (client_id = (select jjs_private.client()) or (select jjs_private.admin()));
create policy property_read on public.properties for select to authenticated using (jjs_private.site(id));
create policy building_read on public.buildings for select to authenticated using (jjs_private.site(property_id));
create policy floor_read on public.floors for select to authenticated using (jjs_private.site(property_id));
create policy area_read on public.cleaning_areas for select to authenticated using ((select jjs_private.admin()) or ((select jjs_private.role()) = 'worker' and jjs_private.site(property_id)));
create policy employee_property_read on public.employee_property_assignments for select to authenticated using (employee_id = (select jjs_private.employee()) or (select jjs_private.admin()));
create policy employee_area_read on public.employee_area_assignments for select to authenticated using (employee_id = (select jjs_private.employee()) or (select jjs_private.admin()));
create policy template_read on public.schedule_templates for select to authenticated using ((select jjs_private.admin()) or exists (
  select 1 from public.schedule_assignments a where a.schedule_id = schedule_templates.id and a.employee_id = (select jjs_private.employee())
));
create policy assignment_read on public.schedule_assignments for select to authenticated using ((select jjs_private.admin()) or employee_id = (select jjs_private.employee()));
create policy session_read on public.schedule_sessions for select to authenticated using ((select jjs_private.admin()) or exists (
  select 1 from public.schedule_assignments a where a.schedule_id = schedule_sessions.schedule_id and a.employee_id = (select jjs_private.employee())
));
create policy task_read on public.cleaning_tasks for select to authenticated using (employee_id = (select jjs_private.employee()) or (select jjs_private.admin()));
create policy submission_read on public.task_submissions for select to authenticated using ((select jjs_private.admin()) or (employee_id = (select jjs_private.employee()) and exists (select 1 from public.cleaning_tasks t where t.id = task_id)));
create policy review_read on public.task_reviews for select to authenticated using ((select jjs_private.admin()) or exists (select 1 from public.task_submissions s where s.id = submission_id));
create policy task_status_read on public.task_status_history for select to authenticated using ((select jjs_private.admin()) or exists (select 1 from public.cleaning_tasks t where t.id = task_id));
create policy complaints_read on public.complaints for select to authenticated using ((select jjs_private.admin()) or (corrective_task_id is not null and employee_id = (select jjs_private.employee())));
create policy complaint_updates_read on public.complaint_updates for select to authenticated using ((select jjs_private.admin()));
create policy photos_read on public.evidence_photos for select to authenticated using (jjs_private.can_read_photo(id));
create policy notices_read on public.notifications for select to authenticated using (profile_id = (select auth.uid()) and (select jjs_private.role()) in ('admin','worker','client'));
grant update(read_at) on public.notifications to authenticated;
create policy notices_mark_read on public.notifications for update to authenticated
  using (profile_id = (select auth.uid()) and (select jjs_private.role()) in ('admin','worker','client')) with check (profile_id = (select auth.uid()));
create policy retention_read on public.retention_settings for select to authenticated using ((select jjs_private.admin()));
create policy cleanup_read on public.storage_cleanup_logs for select to authenticated using ((select jjs_private.admin()));
create policy settings_read on public.application_settings for select to authenticated using ((select jjs_private.admin()));
create policy audit_read on public.audit_logs for select to authenticated using ((select jjs_private.admin()));

-- Client projections intentionally omit workers, internal notes, internal instructions and unreviewed attempts.
create function public.client_areas()
returns table(id uuid, property_id uuid, building_id uuid, floor_id uuid, name text, active boolean)
language sql stable security definer set search_path = '' as $$
  select a.id, a.property_id, a.building_id, a.floor_id, a.name, a.active from public.cleaning_areas a
  join public.properties p on p.id = a.property_id join public.contracts c on c.id = p.contract_id where c.client_id = (select jjs_private.client())
$$;

create function public.client_tasks(start_day date, end_day date)
returns table(id uuid, property_id uuid, area_id uuid, service_date date, title text, property_name text,
  building_name text, floor_name text, area_name text, starts_at timestamptz, ends_at timestamptz, status public.task_status, overdue boolean, late_minutes integer)
language sql stable security definer set search_path = '' as $$
  select t.id,t.property_id,t.area_id,t.service_date,t.title,t.property_name,t.building_name,t.floor_name,t.area_name,t.starts_at,t.ends_at,
   case when t.status in ('Rejected','Correction Required') then 'In Progress'::public.task_status else t.status end,t.overdue,t.late_minutes
  from public.cleaning_tasks t where t.client_id = (select jjs_private.client())
    and t.service_date between start_day and least(end_day, start_day + 92)
$$;

create function public.client_submissions(start_day date, end_day date)
returns table(id uuid, task_id uuid, property_id uuid, area_id uuid, submitted_at timestamptz, late_minutes integer, reviewed_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select s.id,s.task_id,t.property_id,t.area_id,s.submitted_at,s.late_minutes,r.created_at from public.task_submissions s
  join public.task_reviews r on r.submission_id = s.id and r.verdict = 'Verified'
  join public.cleaning_tasks t on t.id = s.task_id
  where t.client_id = (select jjs_private.client()) and t.service_date between start_day and least(end_day, start_day + 92)
$$;

create function public.client_complaints() returns table(id uuid, property_id uuid, area_id uuid, category text, description text,
  related_task_id uuid, corrective_task_id uuid, status public.complaint_status, created_at timestamptz, history jsonb)
language sql stable security definer set search_path = '' as $$
  select c.id,c.property_id,c.area_id,c.category,c.description,c.related_task_id,c.corrective_task_id,c.status,c.created_at,
    coalesce((select jsonb_agg(jsonb_build_object('at',u.created_at,'label',u.status,'note',u.public_message) order by u.created_at)
    from public.complaint_updates u where u.complaint_id = c.id),'[]'::jsonb)
  from public.complaints c where c.client_id = (select jjs_private.client())
$$;

create function public.authorized_evidence_path(photo uuid) returns text
language sql stable security definer set search_path = '' as $$
  select p.storage_path from public.evidence_photos p where id = photo and expired_at is null and jjs_private.can_read_photo(id)
$$;

create function public.current_workspace_account() returns table(role text, owner_id uuid, name text)
language sql stable security definer set search_path = '' as $$
  select p.role, case p.role when 'worker' then jjs_private.employee() when 'client' then jjs_private.client() when 'admin' then p.id end, p.full_name
  from public.profiles p where p.id = (select auth.uid()) and p.active and p.role in ('admin','worker','client')
$$;

revoke all on function public.client_areas(), public.client_tasks(date,date), public.client_submissions(date,date), public.client_complaints(),
  public.authorized_evidence_path(uuid), public.current_workspace_account() from public, anon;
grant execute on function public.client_areas(), public.client_tasks(date,date), public.client_submissions(date,date), public.client_complaints(),
  public.authorized_evidence_path(uuid), public.current_workspace_account() to authenticated;

commit;
