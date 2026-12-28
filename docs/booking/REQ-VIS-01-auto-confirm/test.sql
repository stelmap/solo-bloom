\set ON_ERROR_STOP on
-- owners: A auto+service, B auto no service, C manual+service
insert into profiles values ('a0000000-0000-4000-8000-000000000001',50,'UTC'),('b0000000-0000-4000-8000-000000000001',50,'UTC'),('c0000000-0000-4000-8000-000000000001',50,'UTC');
insert into booking_links(user_id,token,slug,mode) values ('a0000000-0000-4000-8000-000000000001','tokA','a','auto'),('b0000000-0000-4000-8000-000000000001','tokB','b','auto'),('c0000000-0000-4000-8000-000000000001','tokC','c','manual');
insert into working_schedule select u, d, '09:00','18:00', true from (values ('a0000000-0000-4000-8000-000000000001'::uuid),('b0000000-0000-4000-8000-000000000001'),('c0000000-0000-4000-8000-000000000001')) x(u), generate_series(1,7) d;
insert into clients(user_id,status,email) select user_id,'active','known@example.test' from profiles;
insert into services(user_id,price) values ('a0000000-0000-4000-8000-000000000001',70),('c0000000-0000-4000-8000-000000000001',70);
create temp table r(k text, request_id uuid, status text, requires_approval bool);
insert into r select 'A_known',* from public_create_booking_base('tokA','2030-01-07 09:00+00','Syn','T','known@example.test',null,null,true,null);
insert into r select 'A_new',* from public_create_booking_base('tokA','2030-01-07 10:40+00','Syn','T','new@example.test',null,null,true,null);
insert into r select 'B_known',* from public_create_booking_base('tokB','2030-01-07 09:00+00','Syn','T','known@example.test',null,null,true,null);
insert into r select 'C_known',* from public_create_booking_base('tokC','2030-01-07 09:00+00','Syn','T','known@example.test',null,null,true,null);
select r.k, r.status, r.requires_approval, (s.appointment_id is not null) has_appt,
  (select count(*) from appointments a where a.user_id=s.user_id) appts,
  (select price from appointments a where a.id=s.appointment_id) price
from r join session_booking_requests s on s.id=r.request_id order by k;
select 'confirmed_without_meeting' chk, count(*) from session_booking_requests where status='confirmed' and appointment_id is null;
-- the same slot cannot be taken twice (unchanged rule)
do $$ begin perform * from public_create_booking_base('tokA','2030-01-07 09:00+00','Syn','T','known@example.test',null,null,true,null); raise exception 'should have failed'; exception when others then if sqlerrm <> 'Slot no longer available' then raise; end if; end $$;
select 'double_booking_refused' chk, 1;
