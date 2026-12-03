begin;

create function public.run_roster_tick(clock_time timestamptz default now()) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  local_day date := (clock_time at time zone 'Asia/Kuala_Lumpur')::date;
  generated integer;
  made_available integer;
  marked_overdue integer;
begin
  perform pg_advisory_xact_lock(hashtext('jjs-roster-tick'));
  with added as (
    insert into public.cleaning_tasks (
      schedule_id, assignment_id, session_id, service_date, property_id, client_id, area_id, employee_id,
      title, property_name, building_name, floor_name, area_name, instructions, sensitive, starts_at, ends_at, reminder_minutes
    )
    select s.id, a.id, sess.id, d.day, p.id, c.client_id, area.id, a.employee_id, s.title, p.name, b.name, f.name, area.name,
      coalesce(s.instructions, area.instructions), area.sensitive,
      (d.day + sess.starts_at) at time zone 'Asia/Kuala_Lumpur',
      (d.day + sess.ends_at) at time zone 'Asia/Kuala_Lumpur', s.reminder_minutes
    from public.schedule_templates s
    join public.schedule_assignments a on a.schedule_id = s.id and a.active
    join public.schedule_sessions sess on sess.schedule_id = s.id and sess.active
    join public.employees e on e.id = a.employee_id and e.active
    join public.cleaning_areas area on area.id = s.area_id and area.active
    join public.properties p on p.id = area.property_id and p.active
    join public.contracts c on c.id = p.contract_id and c.active
    join public.clients cl on cl.id = c.client_id and cl.active
    left join public.floors f on f.id = area.floor_id
    left join public.buildings b on b.id = coalesce(area.building_id, f.building_id)
    cross join lateral (select local_day + series.offset_day as day from generate_series(0, 7) series(offset_day)) d
    where s.active and d.day >= s.starts_on and d.day between c.starts_on and c.ends_on
      and extract(dow from d.day)::smallint = any(s.weekdays)
    on conflict (assignment_id, session_id, service_date) do nothing
    returning id
  )
  insert into public.task_status_history(task_id, status, created_at) select id,'Scheduled',clock_time from added;
  get diagnostics generated = row_count;

  with available as (
    update public.cleaning_tasks set status = 'Available', updated_at = clock_time
    where status = 'Scheduled' and starts_at <= clock_time returning id
  )
  insert into public.task_status_history(task_id, status, created_at) select id,'Available',clock_time from available;
  get diagnostics made_available = row_count;

  with overdue as (
    update public.cleaning_tasks set overdue = true, updated_at = clock_time
    where status in ('Available','In Progress') and ends_at < clock_time and not overdue returning id, status
  )
  insert into public.task_status_history(task_id, status, note, created_at)
    select id, status, 'Cleaning deadline missed', clock_time from overdue;
  get diagnostics marked_overdue = row_count;

  insert into public.notifications(profile_id, dedupe_key, title, detail, task_id)
  select pr.id, t.id || ':overdue-admin', 'Cleaning duty overdue', t.property_name || ' · ' || t.area_name, t.id
  from public.cleaning_tasks t cross join public.profiles pr
  where t.overdue and t.status in ('Available','In Progress')
    and t.ends_at >= clock_time - interval '7 days' and pr.role = 'admin' and pr.active
  on conflict (profile_id, dedupe_key) do nothing;

  insert into public.notifications(profile_id, dedupe_key, title, detail, task_id)
  select pr.id, t.id || ':' || v.key, v.title, t.property_name || ' · ' || t.area_name, t.id
  from public.cleaning_tasks t join public.employees e on e.id = t.employee_id and e.active
  join public.profiles pr on pr.id = e.profile_id and pr.active and pr.role = 'worker'
  cross join lateral (values
    ('upcoming', 'Cleaning duty coming up', clock_time >= t.starts_at - interval '15 minutes' and clock_time < t.starts_at),
    ('starting', 'Cleaning duty is available', clock_time >= t.starts_at and clock_time < t.ends_at),
    ('deadline', 'Cleaning deadline approaching', t.reminder_minutes > 0 and clock_time >= greatest(t.starts_at,t.ends_at - make_interval(mins => t.reminder_minutes)) and clock_time < t.ends_at),
    ('overdue', 'Cleaning duty overdue', t.overdue and t.ends_at >= clock_time - interval '7 days')
  ) v(key,title,should_send)
  where v.should_send and t.status in ('Scheduled','Available','In Progress')
  on conflict (profile_id, dedupe_key) do nothing;

  return jsonb_build_object('generated',generated,'available',made_available,'overdue',marked_overdue);
end $$;

create function jjs_private.photo_held(photo uuid) returns boolean
language sql stable set search_path = '' as $$
  select
    coalesce((select hold_unresolved_complaints from public.retention_settings where singleton),false)
    and exists (
      select 1 from public.evidence_photos p
      left join public.task_submissions s on s.id = p.submission_id
      join public.complaints c on c.id = p.complaint_id or c.related_task_id = s.task_id or c.corrective_task_id = s.task_id
      where p.id = photo and c.status not in ('Closed','Resolved')
    )
$$;
revoke all on function jjs_private.photo_held(uuid) from public;

create function public.claim_photo_cleanup(batch_size integer default 25)
returns table(id uuid, storage_path text, token uuid)
language plpgsql security definer set search_path = '' as $$
declare batch_token uuid := gen_random_uuid();
begin
  return query
  with chosen as (
    select p.id from public.evidence_photos p
    where p.expired_at is null and p.expires_at <= now() and coalesce(p.cleanup_lease_until, '-infinity') <= now()
      and not jjs_private.photo_held(p.id)
    order by p.expires_at,p.id limit greatest(1,least(batch_size,100)) for update skip locked
  )
  update public.evidence_photos p set cleanup_token = batch_token, cleanup_lease_until = now() + interval '10 minutes'
  from chosen c where p.id = c.id returning p.id, p.storage_path, p.cleanup_token;
end $$;

create function public.can_delete_claimed_photo(photo uuid, token uuid) returns boolean
language sql security definer set search_path = '' as $$
  select exists (select 1 from public.evidence_photos p where p.id = photo and p.cleanup_token = token and p.cleanup_lease_until > now() and not jjs_private.photo_held(photo))
$$;

create function public.finish_photo_cleanup(photo uuid, token uuid, outcome text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if outcome not in ('expired','retry','held') then raise exception 'Invalid cleanup outcome'; end if;
  update public.evidence_photos p set
    expired_at = case when outcome = 'expired' then now() else p.expired_at end,
    cleanup_token = null,
    cleanup_lease_until = case when outcome = 'retry' then now() + interval '15 minutes' else null end
  where p.id = photo and p.cleanup_token = token and p.expired_at is null;
  if not found then return false; end if;
  insert into public.storage_cleanup_logs(photo_id,outcome) values(photo,outcome);
  return true;
end $$;

create function jjs_private.enqueue_push() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.push_deliveries(notification_id, subscription_id)
    select new.id, id from public.push_subscriptions where profile_id = new.profile_id
    on conflict do nothing;
  return new;
end $$;
revoke all on function jjs_private.enqueue_push() from public;
create trigger enqueue_push after insert on public.notifications for each row execute function jjs_private.enqueue_push();

create function public.register_push_subscription(owner uuid, destination text, public_key text, auth_value text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.push_subscriptions(profile_id,endpoint,p256dh,auth_key) values(owner,destination,public_key,auth_value)
  on conflict (endpoint) do update set p256dh = excluded.p256dh, auth_key = excluded.auth_key
  where push_subscriptions.profile_id = owner;
  if not found then raise unique_violation; end if;
end $$;

create function public.claim_push_batch(batch_size integer default 30)
returns table(notification_id uuid, subscription_id uuid, token uuid, tries integer, endpoint text, p256dh text, auth_key text)
language plpgsql security definer set search_path = '' as $$
declare batch_token uuid := gen_random_uuid();
begin
  update public.push_deliveries d set result = 'abandoned', lease_token = null
  where d.result = 'pending' and d.attempts >= 5 and d.retry_at <= now();
  return query
  with chosen as (
    select d.notification_id,d.subscription_id from public.push_deliveries d
    where d.result = 'pending' and d.retry_at <= now() and d.attempts < 5
    order by d.retry_at limit greatest(1,least(batch_size,100)) for update skip locked
  ), leased as (
    update public.push_deliveries d set lease_token = batch_token, attempts = d.attempts + 1, retry_at = now() + interval '10 minutes'
    from chosen c where d.notification_id = c.notification_id and d.subscription_id = c.subscription_id
    returning d.notification_id,d.subscription_id,d.lease_token,d.attempts
  )
  select l.notification_id,l.subscription_id,l.lease_token,l.attempts,s.endpoint,s.p256dh,s.auth_key
  from leased l join public.push_subscriptions s on s.id = l.subscription_id
  join public.profiles p on p.id = s.profile_id and p.active;
end $$;

revoke all on function public.run_roster_tick(timestamptz), public.claim_photo_cleanup(integer), public.can_delete_claimed_photo(uuid,uuid),
  public.finish_photo_cleanup(uuid,uuid,text), public.claim_push_batch(integer), public.register_push_subscription(uuid,text,text,text) from public, anon, authenticated;
grant execute on function public.run_roster_tick(timestamptz), public.claim_photo_cleanup(integer), public.can_delete_claimed_photo(uuid,uuid),
  public.finish_photo_cleanup(uuid,uuid,text), public.claim_push_batch(integer), public.register_push_subscription(uuid,text,text,text) to service_role;

commit;
