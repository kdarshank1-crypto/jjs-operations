begin;

create type public.task_status as enum ('Scheduled','Available','In Progress','Pending Approval','Verified','Rejected','Correction Required','Cancelled');
create type public.complaint_status as enum ('Open','Under Review','Assigned','In Progress','Awaiting Verification','Resolved','Closed');
create type public.photo_kind as enum ('Before','After','Complaint');

create table public.roles (slug text primary key check (slug in ('admin','worker','client','supervisor')));
insert into public.roles values ('admin'),('worker'),('client'),('supervisor');
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role text not null references public.roles,
  full_name text not null, active boolean not null default true, created_at timestamptz not null default now()
);
create table public.employees (
  id uuid primary key default gen_random_uuid(), profile_id uuid unique references public.profiles on delete set null,
  employee_code text not null unique, name text not null, phone text, portrait_path text,
  active boolean not null default true, created_at timestamptz not null default now()
);
create table public.clients (
  id uuid primary key default gen_random_uuid(), name text not null, contact_name text, contact_email text,
  active boolean not null default true, created_at timestamptz not null default now()
);
create table public.client_users (
  client_id uuid not null references public.clients, profile_id uuid not null unique references public.profiles on delete cascade,
  primary key (client_id, profile_id)
);
create table public.property_categories (
  id uuid primary key default gen_random_uuid(), name text not null unique, active boolean not null default true
);
insert into public.property_categories(name) values ('Universities and educational institutions'),('Corporate offices'),('Shopping malls'),('Hospitals and clinics'),('Industrial facilities'),('Residential properties'),('Hotels'),('Other properties');
create table public.contracts (
  id uuid primary key default gen_random_uuid(), client_id uuid not null references public.clients, name text not null,
  starts_on date not null, ends_on date not null, active boolean not null default true, check (ends_on >= starts_on)
);
create table public.properties (
  id uuid primary key default gen_random_uuid(), contract_id uuid not null references public.contracts,
  category_id uuid not null references public.property_categories, name text not null, address text not null,
  site_contact text, active boolean not null default true
);
create table public.buildings (
  id uuid primary key default gen_random_uuid(), property_id uuid not null references public.properties, name text not null,
  active boolean not null default true, unique (id, property_id), unique(property_id, name)
);
create table public.floors (
  id uuid primary key default gen_random_uuid(), property_id uuid not null references public.properties,
  building_id uuid, name text not null, active boolean not null default true, unique (id, property_id),
  foreign key (building_id, property_id) references public.buildings(id, property_id),
  unique nulls not distinct (property_id, building_id, name)
);
create table public.cleaning_areas (
  id uuid primary key default gen_random_uuid(), property_id uuid not null references public.properties,
  building_id uuid, floor_id uuid, name text not null, instructions text not null, sensitive boolean not null default false,
  active boolean not null default true, unique (id, property_id),
  foreign key (building_id, property_id) references public.buildings(id, property_id),
  foreign key (floor_id, property_id) references public.floors(id, property_id),
  unique nulls not distinct (property_id, building_id, floor_id, name)
);
create table public.employee_property_assignments (
  employee_id uuid not null references public.employees, property_id uuid not null references public.properties,
  assigned_at timestamptz not null default now(), primary key (employee_id, property_id)
);
create table public.employee_area_assignments (
  employee_id uuid not null references public.employees, area_id uuid not null references public.cleaning_areas,
  assigned_at timestamptz not null default now(), primary key (employee_id, area_id)
);
create table public.schedule_templates (
  id uuid primary key default gen_random_uuid(), area_id uuid not null references public.cleaning_areas,
  title text not null, instructions text, weekdays smallint[] not null, starts_on date not null,
  reminder_minutes integer not null default 10 check (reminder_minutes between 0 and 120),
  active boolean not null default true, created_at timestamptz not null default now(),
  check (cardinality(weekdays) > 0 and weekdays <@ array[0,1,2,3,4,5,6]::smallint[])
);
create table public.schedule_assignments (
  id uuid primary key default gen_random_uuid(), schedule_id uuid not null references public.schedule_templates,
  employee_id uuid not null references public.employees, active boolean not null default true,
  unique(schedule_id, employee_id), unique(id, schedule_id)
);
create table public.schedule_sessions (
  id uuid primary key default gen_random_uuid(), schedule_id uuid not null references public.schedule_templates,
  starts_at time not null, ends_at time not null, active boolean not null default true,
  unique(schedule_id, starts_at), unique(id, schedule_id), check (ends_at > starts_at)
);
create table public.cleaning_tasks (
  id uuid primary key default gen_random_uuid(), schedule_id uuid references public.schedule_templates,
  assignment_id uuid, session_id uuid, service_date date not null, property_id uuid not null references public.properties,
  client_id uuid not null references public.clients, area_id uuid not null, employee_id uuid not null references public.employees,
  title text not null, property_name text not null, building_name text, floor_name text, area_name text not null,
  instructions text not null, sensitive boolean not null default false,
  starts_at timestamptz not null, ends_at timestamptz not null, status public.task_status not null default 'Scheduled',
  overdue boolean not null default false, late_minutes integer check (late_minutes >= 0),
  reminder_minutes integer not null default 10 check (reminder_minutes between 0 and 120),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  foreign key (area_id, property_id) references public.cleaning_areas(id, property_id),
  foreign key (assignment_id, schedule_id) references public.schedule_assignments(id, schedule_id),
  foreign key (session_id, schedule_id) references public.schedule_sessions(id, schedule_id),
  unique(assignment_id, session_id, service_date), unique(id, area_id), check (ends_at > starts_at),
  check ((schedule_id is null and assignment_id is null and session_id is null) or (schedule_id is not null and assignment_id is not null and session_id is not null))
);
create table public.task_submissions (
  id uuid primary key default gen_random_uuid(), task_id uuid not null references public.cleaning_tasks,
  employee_id uuid not null references public.employees, attempt integer not null check (attempt > 0),
  submitted_at timestamptz not null default now(), late_minutes integer not null default 0 check (late_minutes >= 0),
  unique(task_id, attempt)
);
create table public.task_reviews (
  submission_id uuid primary key references public.task_submissions, reviewer_id uuid not null references public.profiles,
  verdict public.task_status not null check (verdict in ('Verified','Rejected')), feedback text, created_at timestamptz not null default now(),
  check (verdict <> 'Rejected' or length(trim(feedback)) > 0 and feedback is not null)
);
create table public.task_status_history (
  id uuid primary key default gen_random_uuid(), task_id uuid not null references public.cleaning_tasks,
  actor_id uuid references public.profiles, status public.task_status not null, note text, created_at timestamptz not null default now()
);
create table public.complaints (
  id uuid primary key default gen_random_uuid(), client_id uuid not null references public.clients,
  property_id uuid not null references public.properties, area_id uuid not null, related_task_id uuid, corrective_task_id uuid unique,
  employee_id uuid references public.employees, category text not null, description text not null,
  status public.complaint_status not null default 'Open', created_at timestamptz not null default now(),
  foreign key (area_id, property_id) references public.cleaning_areas(id, property_id),
  foreign key (related_task_id, area_id) references public.cleaning_tasks(id, area_id),
  foreign key (corrective_task_id, area_id) references public.cleaning_tasks(id, area_id)
);
create table public.complaint_updates (
  id uuid primary key default gen_random_uuid(), complaint_id uuid not null references public.complaints, actor_id uuid references public.profiles,
  status public.complaint_status not null, public_message text, internal_note text, created_at timestamptz not null default now()
);
create function public.photo_expiry(uploaded timestamptz) returns timestamptz
language sql immutable strict set search_path = '' as $$
  select (((uploaded at time zone 'Asia/Kuala_Lumpur')::date + interval '1 month') at time zone 'Asia/Kuala_Lumpur');
$$;
create table public.evidence_photos (
  id uuid primary key default gen_random_uuid(), submission_id uuid references public.task_submissions,
  complaint_id uuid references public.complaints, kind public.photo_kind not null,
  storage_path text not null unique, sha256 text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  file_bytes integer not null check (file_bytes between 1 and 2000000),
  captured_at timestamptz not null, uploaded_at timestamptz not null default now(),
  expires_at timestamptz generated always as (public.photo_expiry(uploaded_at)) stored,
  latitude numeric check (latitude between -90 and 90), longitude numeric check (longitude between -180 and 180),
  expired_at timestamptz, cleanup_lease_until timestamptz, cleanup_token uuid,
  check ((kind = 'Complaint' and complaint_id is not null and submission_id is null) or
         (kind <> 'Complaint' and submission_id is not null and complaint_id is null)),
  check ((latitude is null) = (longitude is null)),
  unique (submission_id, sha256)
);
create table public.notifications (
  id uuid primary key default gen_random_uuid(), profile_id uuid not null references public.profiles on delete cascade,
  dedupe_key text not null, title text not null, detail text not null default '',
  task_id uuid references public.cleaning_tasks, complaint_id uuid references public.complaints,
  read_at timestamptz, created_at timestamptz not null default now(), unique (profile_id, dedupe_key)
);
create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(), profile_id uuid not null references public.profiles on delete cascade,
  endpoint text not null unique, p256dh text not null, auth_key text not null, created_at timestamptz not null default now()
);
create table public.push_deliveries (
  notification_id uuid not null references public.notifications on delete cascade,
  subscription_id uuid not null references public.push_subscriptions on delete cascade,
  attempts integer not null default 0, result text not null default 'pending' check (result in ('pending','sent','abandoned')),
  retry_at timestamptz not null default now(), lease_token uuid, primary key(notification_id, subscription_id)
);
create table public.retention_settings (
  singleton boolean primary key default true check(singleton), hold_unresolved_complaints boolean not null default false
);
insert into public.retention_settings default values;
create table public.storage_cleanup_logs (
  id uuid primary key default gen_random_uuid(), photo_id uuid references public.evidence_photos,
  outcome text not null check (outcome in ('expired','retry','held','none')), executed_at timestamptz not null default now()
);
create table public.application_settings (
  singleton boolean primary key default true check(singleton), default_deadline_reminder_minutes integer not null default 10 check (default_deadline_reminder_minutes between 0 and 120),
  gps_enabled boolean not null default false, timezone text not null default 'Asia/Kuala_Lumpur' check (timezone = 'Asia/Kuala_Lumpur')
);
insert into public.application_settings default values;
create table public.audit_logs (
  id uuid primary key default gen_random_uuid(), actor_id uuid references public.profiles on delete set null, action text not null,
  entity text not null, entity_id uuid, metadata jsonb not null default '{}', created_at timestamptz not null default now()
);

create index employee_profile on public.employees(profile_id);
create index property_contract on public.properties(contract_id);
create index contract_client on public.contracts(client_id);
create index task_employee_day on public.cleaning_tasks(employee_id, service_date);
create index task_client_day on public.cleaning_tasks(client_id, service_date);
create index task_property_day on public.cleaning_tasks(property_id, service_date);
create index task_queue on public.cleaning_tasks(status, updated_at desc) where status = 'Pending Approval';
create index task_open_deadline on public.cleaning_tasks(ends_at) where status in ('Available','In Progress','Scheduled') and not overdue;
create index complaint_property_status on public.complaints(property_id, status);
create index complaint_related_task on public.complaints(related_task_id);
create index complaint_update_timeline on public.complaint_updates(complaint_id, created_at);
create index submission_history on public.task_submissions(task_id, submitted_at);
create index task_timeline on public.task_status_history(task_id, created_at);
create index evidence_expiry on public.evidence_photos(expires_at) where expired_at is null;
create index evidence_complaint on public.evidence_photos(complaint_id);
create index notifications_inbox on public.notifications(profile_id, created_at desc);
create index push_retry on public.push_deliveries(retry_at) where result = 'pending';

insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
values ('jjs-evidence','jjs-evidence',false,2000000,array['image/jpeg'])
on conflict (id) do update set public = false, file_size_limit = 2000000, allowed_mime_types = array['image/jpeg'];

commit;
