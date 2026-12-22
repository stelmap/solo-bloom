create extension if not exists pgcrypto;
do $$ begin create role anon; exception when others then null; end $$;
do $$ begin create role authenticated; exception when others then null; end $$;
do $$ begin create role service_role; exception when others then null; end $$;
create table clients(id uuid primary key default gen_random_uuid(), user_id uuid, status text default 'active');
create table groups(id uuid primary key default gen_random_uuid(), user_id uuid, name text, lifecycle_status text default 'active', deleted_at timestamptz, archived_at timestamptz);
create table group_members(id uuid primary key default gen_random_uuid(), group_id uuid, client_id uuid, user_id uuid, left_at timestamptz);
create table recurring_rules(id uuid primary key default gen_random_uuid(), user_id uuid not null, client_id uuid not null, service_id uuid not null, time text not null default '09:00', duration_minutes int not null default 60, price numeric not null default 0, notes text, recurrence_type text default 'weekly', interval_weeks int not null default 1, days_of_week int[] not null default '{1}', start_date date not null, end_date date, created_at timestamptz default now());
create table appointments(id uuid primary key default gen_random_uuid(), user_id uuid, client_id uuid, service_id uuid, scheduled_at timestamptz, duration_minutes int default 60, price numeric default 0, status text default 'scheduled', notes text, payment_status text default 'unpaid', recurring_rule_id uuid, group_session_id uuid, is_demo boolean default false);
create table group_sessions(id uuid primary key default gen_random_uuid(), group_id uuid not null, appointment_id uuid not null unique, user_id uuid not null, notes text default '', is_demo boolean not null default false);
create table group_attendance(id uuid primary key default gen_random_uuid(), group_session_id uuid not null, client_id uuid not null, user_id uuid not null, status text not null default 'attended', unique(group_session_id, client_id));
create table gcal_queue(source_id uuid primary key, n int default 1);
create table income(id uuid primary key default gen_random_uuid(), appointment_id uuid);
create table expected_payments(id uuid primary key default gen_random_uuid(), appointment_id uuid);
create table invoices(id uuid primary key default gen_random_uuid(), appointment_id uuid);
create table blocked_owners(user_id uuid primary key);
-- stand-in for the live write-access trigger on series
create function aa() returns trigger language plpgsql as $$ begin if exists(select 1 from blocked_owners b where b.user_id=new.user_id) then raise exception 'SUBSCRIPTION_REQUIRED'; end if; return new; end $$;
create trigger aa_practice_write_access before insert or update on recurring_rules for each row execute function aa();
create table no_pro_owners(user_id uuid primary key);
create function practice_access_state(p uuid) returns jsonb language sql stable as $$ select jsonb_build_object('policy_version',2,'can_write', not exists(select 1 from blocked_owners b where b.user_id=p), 'has_pro', not exists(select 1 from no_pro_owners b where b.user_id=p)) $$;
-- stand-in for the Google export queue trigger: one queue row per meeting
create function q() returns trigger language plpgsql as $$ begin insert into gcal_queue(source_id) values (new.id) on conflict (source_id) do update set n = gcal_queue.n + 1; return null; end $$;
create trigger q after insert on appointments for each row execute function q();
