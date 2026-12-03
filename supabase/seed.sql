-- Optional fictional database fixtures for local Supabase. Account linking is explicit.
begin;
insert into public.clients(id,name,contact_name,contact_email) values
  ('11111111-0000-4000-8000-000000000001','Meridian Education Group','Nadia Lim','client@jjs.example'),
  ('11111111-0000-4000-8000-000000000002','Arcfield Property Services','Daniel Lee','daniel@arcfield.example')
on conflict do nothing;

insert into public.contracts(id,client_id,name,starts_on,ends_on) values
  ('22222222-0000-4000-8000-000000000001','11111111-0000-4000-8000-000000000001','Campus hygiene services',current_date-30,current_date+365),
  ('22222222-0000-4000-8000-000000000002','11111111-0000-4000-8000-000000000002','Commercial facilities',current_date-30,current_date+365)
on conflict do nothing;

insert into public.properties(id,contract_id,category_id,name,address,site_contact)
select '33333333-0000-4000-8000-000000000001'::uuid,'22222222-0000-4000-8000-000000000001'::uuid,id,'Meridian University','Persiaran Ilmu, Kuala Lumpur','Nadia Lim'
from public.property_categories where name = 'Universities and educational institutions'
union all
select '33333333-0000-4000-8000-000000000002','22222222-0000-4000-8000-000000000002',id,'Northbank Corporate Tower','Jalan Utara, Petaling Jaya','Daniel Lee'
from public.property_categories where name = 'Corporate offices'
on conflict do nothing;

insert into public.buildings(id,property_id,name) values
  ('44444444-0000-4000-8000-000000000001','33333333-0000-4000-8000-000000000001','Block A')
on conflict do nothing;
insert into public.floors(id,property_id,building_id,name) values
  ('55555555-0000-4000-8000-000000000001','33333333-0000-4000-8000-000000000001','44444444-0000-4000-8000-000000000001','Ground Floor')
on conflict do nothing;
insert into public.cleaning_areas(id,property_id,building_id,floor_id,name,instructions,sensitive) values
  ('66666666-0000-4000-8000-000000000001','33333333-0000-4000-8000-000000000001','44444444-0000-4000-8000-000000000001','55555555-0000-4000-8000-000000000001','Main Lobby','Sweep and mop the lobby.',false),
  ('66666666-0000-4000-8000-000000000002','33333333-0000-4000-8000-000000000002',null,null,'Reception','Wipe surfaces and empty bins.',false)
on conflict do nothing;
insert into public.employees(id,employee_code,name) values
  ('77777777-0000-4000-8000-000000000001','JJS-001','Amir Hakim'),
  ('77777777-0000-4000-8000-000000000002','JJS-002','Siti Aishah')
on conflict do nothing;
insert into public.employee_property_assignments(employee_id,property_id) values
  ('77777777-0000-4000-8000-000000000001','33333333-0000-4000-8000-000000000001'),
  ('77777777-0000-4000-8000-000000000002','33333333-0000-4000-8000-000000000002')
on conflict do nothing;
insert into public.employee_area_assignments(employee_id,area_id) values
  ('77777777-0000-4000-8000-000000000001','66666666-0000-4000-8000-000000000001'),
  ('77777777-0000-4000-8000-000000000002','66666666-0000-4000-8000-000000000002')
on conflict do nothing;
insert into public.schedule_templates(id,area_id,title,weekdays,starts_on) values
  ('88888888-0000-4000-8000-000000000001','66666666-0000-4000-8000-000000000001','Main lobby cleaning',array[1,2,3,4,5]::smallint[],current_date),
  ('88888888-0000-4000-8000-000000000002','66666666-0000-4000-8000-000000000002','Reception cleaning',array[1,2,3,4,5]::smallint[],current_date)
on conflict do nothing;
insert into public.schedule_assignments(schedule_id,employee_id) values
  ('88888888-0000-4000-8000-000000000001','77777777-0000-4000-8000-000000000001'),
  ('88888888-0000-4000-8000-000000000002','77777777-0000-4000-8000-000000000002')
on conflict do nothing;
insert into public.schedule_sessions(schedule_id,starts_at,ends_at) values
  ('88888888-0000-4000-8000-000000000001','08:00','09:30'),
  ('88888888-0000-4000-8000-000000000001','14:00','14:50'),
  ('88888888-0000-4000-8000-000000000002','08:00','08:50')
on conflict do nothing;
select public.run_roster_tick();
commit;
