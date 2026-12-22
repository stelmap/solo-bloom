\set ON_ERROR_STOP on
\pset format unaligned
\pset tuples_only on
create or replace function ok(cond boolean, label text) returns text language sql as $$ select case when cond then 'PASS ' else 'FAIL ' end || label $$;
-- helper: a rule plus its meetings exactly as the OLD app made them (capped at 31 Dec of the start year)
create or replace function mk(p_owner uuid, p_days int[], p_interval int, p_time text, p_start date, p_end date default null, p_group uuid default null) returns uuid language plpgsql as $$
declare v_rule uuid; v_client uuid; d date; wk date; cap date; a uuid; gs uuid;
begin
  insert into clients(user_id) values (p_owner) returning id into v_client;
  insert into recurring_rules(user_id, client_id, service_id, time, interval_weeks, days_of_week, start_date, end_date, price, duration_minutes)
  values (p_owner, v_client, gen_random_uuid(), p_time, p_interval, p_days, p_start, p_end, 180, 50) returning id into v_rule;
  cap := coalesce(p_end, make_date(extract(year from p_start)::int, 12, 31));
  wk := date_trunc('week', p_start)::date;
  while wk <= cap loop
    foreach d in array (select array_agg(wk + (x-1)) from unnest(p_days) x) loop
      if d >= p_start and d <= cap then
        insert into appointments(user_id, client_id, service_id, scheduled_at, duration_minutes, price, recurring_rule_id)
        values (p_owner, v_client, gen_random_uuid(), (d + p_time::time) at time zone 'UTC', 50, 180, v_rule) returning id into a;
        if p_group is not null then
          insert into group_sessions(group_id, appointment_id, user_id) values (p_group, a, p_owner) returning id into gs;
          update appointments set group_session_id = gs where id = a;
        end if;
      end if;
    end loop;
    wk := wk + p_interval * 7;
  end loop;
  return v_rule;
end $$;
create temp table t(k text primary key, id uuid);
insert into t values ('A', gen_random_uuid()), ('B', gen_random_uuid());           -- two owners (tenants)
insert into groups(id, user_id, name) select gen_random_uuid(), id, 'Synthetic group' from t where k='A';
insert into group_members(group_id, client_id, user_id) select g.id, gen_random_uuid(), g.user_id from groups g, generate_series(1,3);
update group_members set left_at = now() where id = (select id from group_members limit 1);  -- one member left
insert into t select 'weekly',   mk((select id from t where k='A'), '{1}', 1, '10:00', '2026-09-07');
insert into t select 'twodays',  mk((select id from t where k='A'), '{2,5}', 1, '18:30', '2026-10-06');
insert into t select 'biweekly', mk((select id from t where k='A'), '{3}', 2, '09:00', '2026-09-09');
insert into t select 'monthly4', mk((select id from t where k='A'), '{4}', 4, '12:00', '2026-09-10');
insert into t select 'enddate',  mk((select id from t where k='A'), '{1}', 1, '11:00', '2026-09-07', '2026-12-14');
insert into t select 'stopped',  mk((select id from t where k='A'), '{1}', 1, '13:00', '2026-09-07');
insert into t select 'cancelled',mk((select id from t where k='A'), '{1}', 1, '14:00', '2026-09-07');
insert into t select 'archived', mk((select id from t where k='A'), '{1}', 1, '15:00', '2026-09-07');
insert into t select 'moved',    mk((select id from t where k='A'), '{1}', 1, '16:00', '2026-09-07');
insert into t select 'group',    mk((select id from t where k='A'), '{4}', 1, '19:00', '2026-09-10', null, (select id from groups limit 1));
insert into t select 'preexist', mk((select id from t where k='A'), '{1}', 1, '08:00', '2026-09-07');
insert into t select 'tenantB',  mk((select id from t where k='B'), '{1}', 1, '10:00', '2026-09-07');
insert into t select 'blocked',  mk(gen_random_uuid(), '{1}', 1, '10:00', '2026-09-07');
insert into t select 'holiday',  mk((select id from t where k='A'), '{2}', 1, '17:00', '2026-09-08');
insert into t select 'longgap',  mk((select id from t where k='A'), '{3}', 1, '17:00', '2026-09-09');
insert into t values ('C', gen_random_uuid());
insert into groups(id, user_id, name) select gen_random_uuid(), id, 'Group without Pro' from t where k='C';
insert into t select 'nopro',    mk((select id from t where k='C'), '{4}', 1, '19:00', '2026-09-10', null, (select g.id from groups g where g.name='Group without Pro'));
insert into no_pro_owners select id from t where k='C';
-- holiday: only the last December week cancelled (holiday break), series otherwise alive
update appointments set status='cancelled' where recurring_rule_id=(select id from t where k='holiday') and scheduled_at::date='2026-12-29';
insert into blocked_owners select user_id from recurring_rules where id=(select id from t where k='blocked');
-- stopped: owner deleted "this and following" from 30 Nov (old app: no end date written)
delete from appointments where recurring_rule_id=(select id from t where k='stopped') and scheduled_at >= '2026-11-30';
-- cancelled: last meetings of the year cancelled
update appointments set status='cancelled' where recurring_rule_id=(select id from t where k='cancelled') and scheduled_at >= '2026-12-01';
update clients set status='archived' where id=(select client_id from recurring_rules where id=(select id from t where k='archived'));
-- moved: whole series shifted to 17:00 by the old app, rule still says 16:00
update appointments set scheduled_at = scheduled_at + interval '1 hour' where recurring_rule_id=(select id from t where k='moved') and scheduled_at >= '2026-12-01';
-- preexist: owner already added 11 Jan 2027 by hand to the series; weekly: one skipped (deleted) and one cancelled December meeting
insert into appointments(user_id, client_id, service_id, scheduled_at, recurring_rule_id) select user_id, client_id, service_id, '2027-01-11 08:00+00', id from recurring_rules where id=(select id from t where k='preexist');
delete from appointments where recurring_rule_id=(select id from t where k='weekly') and scheduled_at='2026-12-07 10:00+00';
update appointments set status='cancelled' where recurring_rule_id=(select id from t where k='weekly') and scheduled_at='2026-12-14 10:00+00';
\i migration.sql
-- longgap: marked as filled far beyond its last meeting (more than a holiday break is missing)
update recurring_rules set generated_until='2027-03-31' where id=(select id from t where k='longgap');
create temp table before as select * from appointments;
select ok((select generated_until from recurring_rules where id=(select id from t where k='blocked'))='2026-12-31' and (select tgenabled from pg_trigger where tgname='aa_practice_write_access')='O', 'database change succeeds with an owner without access; write-access trigger is on again afterwards');

select ok(recurring_series_horizon('2026-12-22')='2027-12-31', 'horizon on 22 Dec 2026 is 31 Dec 2027 (full next year)');
select ok(recurring_series_horizon('2027-01-15')='2028-01-15', 'horizon on 15 Jan 2027 is 15 Jan 2028 (12 months)');
select ok(recurring_series_horizon('2027-10-01')='2028-12-31', 'horizon from October covers next calendar year');
select ok(recurring_series_horizon('2028-02-29')='2029-02-28', 'leap day handled');

-- DRY RUN
create temp table dry as select extend_recurring_series(true, null, '2026-12-22') j;
select 'dry-run: ' || j::text from dry;
select ok((select count(*) from appointments)=(select count(*) from before) and not exists(select 1 from recurring_rules where generated_until > '2026-12-31' and id <> (select id from t where k='longgap')), 'dry run writes nothing');

-- REAL RUN
create temp table run1 as select extend_recurring_series(false, null, '2026-12-22') j;
select 'run 1:   ' || j::text from run1;
select ok((select j->>'meetings_created' from run1)=(select j->>'meetings_created' from dry), 'real run creates exactly what the dry run announced');
select ok(not exists(select 1 from before b join appointments a using(id) where a is distinct from b) and (select count(*) from before)=(select count(*) from before b join appointments a using(id)), 'no existing meeting changed or removed');
create or replace function n27(p text) returns int language sql as $$ select count(*)::int from appointments where recurring_rule_id=(select id from t where k=p) and scheduled_at >= '2027-01-01' $$;
select ok(n27('weekly')=52 and (select min(scheduled_at) from appointments where recurring_rule_id=(select id from t where k='weekly') and scheduled_at>='2027-01-01')='2027-01-04 10:00+00', 'weekly Monday: 52 meetings in 2027, first 4 Jan 10:00');
select ok((select max(scheduled_at) from appointments where recurring_rule_id=(select id from t where k='weekly'))='2027-12-27 10:00+00', 'weekly runs to 27 Dec 2027');
select ok(n27('twodays')=105 and (select min(scheduled_at) from appointments where recurring_rule_id=(select id from t where k='twodays') and scheduled_at>='2027-01-01')='2027-01-01 18:30+00', 'Tue+Fri: Friday 1 Jan 2027 (same week as the old limit) is included');
select ok((select array_agg(distinct (scheduled_at::date - date '2026-09-09') % 14) from appointments where recurring_rule_id=(select id from t where k='biweekly'))='{0}' and n27('biweekly')=26, 'every 2 weeks keeps its rhythm across the year (26 meetings)');
select ok((select array_agg(distinct (scheduled_at::date - date '2026-09-10') % 28) from appointments where recurring_rule_id=(select id from t where k='monthly4'))='{0}' and n27('monthly4')=13, 'every 4 weeks keeps its rhythm (13 meetings)');
select ok(n27('enddate')=0, 'series with a chosen end date is not extended');
select ok(n27('stopped')=0 and n27('cancelled')=0, 'stopped (deleted or cancelled tail) series are not extended');
select ok(n27('archived')=0, 'archived client is not extended');
select ok(n27('moved')=0, 'series whose meetings differ from the rule waits for a decision');
select ok(n27('holiday')=52 and (select min(scheduled_at) from appointments where recurring_rule_id=(select id from t where k='holiday') and scheduled_at>='2027-01-01')='2027-01-05 17:00+00' and (select count(*) from appointments where recurring_rule_id=(select id from t where k='holiday') and scheduled_at::date='2026-12-29' and status='cancelled')=1 and (select count(*) from appointments where recurring_rule_id=(select id from t where k='holiday') and scheduled_at::date='2026-12-29')=1, 'holiday break: continues from 5 Jan 2027, cancelled 29 Dec stays cancelled and is not re-created');
select ok(n27('longgap')=0 and (select (j->'not_extended'->>'last_meetings_removed_needs_decision')::int from run1)=1, 'gap longer than a holiday break waits for a decision');
select ok(n27('nopro')=0 and (select (j->'not_extended'->>'owner_without_group_access')::int from run1)=1, 'group series of an owner without group access is skipped, run does not fail');
select ok(n27('blocked')=0, 'owner without write access is skipped, run does not fail');
select ok(n27('preexist')=52 and (select count(*) from appointments where recurring_rule_id=(select id from t where k='preexist') and scheduled_at::date='2027-01-11')=1, 'pre-existing 11 Jan 2027 meeting kept, not duplicated');
select ok(n27('tenantB')=52 and not exists(select 1 from appointments a join recurring_rules r on r.id=a.recurring_rule_id where a.user_id<>r.user_id or a.client_id<>r.client_id), 'second owner extended; every meeting belongs to its own owner and client');
select ok((select count(*) from appointments where recurring_rule_id=(select id from t where k='weekly') and scheduled_at::date in ('2026-12-07','2026-12-14') and status<>'cancelled')=0, 'skipped and cancelled December meetings not re-created');
select ok(n27('group')=52 and (select count(*) from appointments a join group_sessions gs on gs.appointment_id=a.id and gs.id=a.group_session_id where a.recurring_rule_id=(select id from t where k='group') and a.scheduled_at>='2027-01-01')=52, 'group series: 52 meetings, each linked to the group');
select ok((select count(*) from group_attendance ga join group_sessions gs on gs.id=ga.group_session_id join appointments a on a.id=gs.appointment_id where a.scheduled_at>='2027-01-01')=104, 'group attendance only for the 2 current members');
select ok(not exists(select 1 from appointments where scheduled_at>='2027-01-01' and id not in (select id from before) and (status<>'scheduled' or payment_status<>'unpaid' or price<>180 or duration_minutes<>50)), 'new meetings: scheduled, unpaid, rule price and duration');
select ok((select count(*) from income)+(select count(*) from expected_payments)+(select count(*) from invoices)=0, 'no income, debt or invoice rows created');
select ok(not exists(select 1 from appointments where recurring_rule_id is not null group by recurring_rule_id, scheduled_at having count(*)>1), 'no duplicate occurrences');
select ok((select max(n) from gcal_queue)=1 and (select count(*) from appointments a where id not in (select id from before) and not exists(select 1 from gcal_queue q where q.source_id=a.id))=0, 'calendar export queue: exactly one entry per new meeting');

-- RETRY
create temp table run2 as select extend_recurring_series(false, null, '2026-12-22') j;
select ok((select (j->>'meetings_created')::int from run2)=0, 'immediate retry creates nothing');
-- exception after the backfill: owner deletes one and moves another 2027 meeting, then the job runs for a week
delete from appointments where recurring_rule_id=(select id from t where k='weekly') and scheduled_at='2027-03-01 10:00+00';
update appointments set scheduled_at='2027-03-10 15:00+00' where recurring_rule_id=(select id from t where k='weekly') and scheduled_at='2027-03-08 10:00+00';
select extend_recurring_series(false, null, d::date) is not null from generate_series('2026-12-23'::date, '2027-01-05', '1 day') d \g /dev/null
select ok((select count(*) from appointments where recurring_rule_id=(select id from t where k='weekly') and scheduled_at::date in ('2027-03-01','2027-03-08'))=0, 'deleted and moved 2027 meetings are not brought back by later runs');
select ok((select max(scheduled_at) from appointments where recurring_rule_id=(select id from t where k='weekly'))='2028-01-03 10:00+00', 'daily runs roll forward: on 5 Jan 2027 the series reaches 3 Jan 2028');
-- owner regains write access on 6 Jan 2027: series resumes from that day, nothing in the past
delete from blocked_owners;
-- a year of daily runs
select extend_recurring_series(false, null, d::date) is not null from generate_series('2027-01-06'::date, '2028-01-10', '1 day') d \g /dev/null
select ok((select max(scheduled_at) from appointments where recurring_rule_id=(select id from t where k='weekly'))='2029-01-08 10:00+00', 'after a year of daily runs (to 10 Jan 2028) the series reaches 8 Jan 2029');
select ok(not exists(select 1 from appointments where recurring_rule_id is not null and id not in (select id from before) group by recurring_rule_id, scheduled_at::date having count(*)>1), 'still no duplicates after 385 runs');
select ok((select count(*) from (select scheduled_at::date - lag(scheduled_at::date) over (order by scheduled_at) g from appointments where recurring_rule_id=(select id from t where k='biweekly') and scheduled_at>='2027-01-01') x where g is not null and g<>14)=0, 'every-2-weeks rhythm unbroken through 2028');
select ok((select min(scheduled_at) from appointments where recurring_rule_id=(select id from t where k='blocked') and scheduled_at>='2027-01-01')='2027-01-11 10:00+00', 'access regained on 6 Jan 2027: resumes 11 Jan, the missed 4 Jan is not created in the past');
-- a series with nothing for over six weeks never restarts on its own
insert into t select 'lapsed', mk((select id from t where k='A'), '{1}', 1, '07:00', '2026-09-07');
select extend_recurring_series(false, null, '2028-01-10') \g /dev/null
select ok((select count(*) from appointments where recurring_rule_id=(select id from t where k='lapsed') and scheduled_at>='2027-01-01')=0, 'series idle for over six weeks is not restarted');
-- series saved without a watermark (app published before the database change): falls back to its last meeting
update recurring_rules set generated_until=null where id=(select id from t where k='twodays');
delete from appointments where recurring_rule_id=(select id from t where k='twodays') and scheduled_at::date='2028-05-02';
create temp table c2 as select count(*) c from appointments where recurring_rule_id=(select id from t where k='twodays');
select extend_recurring_series(false, null, '2028-01-10') \g /dev/null
select ok((select count(*) from appointments where recurring_rule_id=(select id from t where k='twodays'))=(select c from c2), 'series without a watermark: nothing re-created, nothing duplicated');
-- owner ends the series (new app writes an end date)
update recurring_rules set end_date='2028-06-30' where id=(select id from t where k='tenantB');
create temp table cnt as select count(*) c from appointments where recurring_rule_id=(select id from t where k='tenantB');
select extend_recurring_series(false, null, '2028-03-01') \g /dev/null
select ok((select count(*) from appointments where recurring_rule_id=(select id from t where k='tenantB'))=(select c from cnt), 'series given an end date later is no longer extended');
select ok(not has_function_privilege('anon','extend_recurring_series(boolean,uuid,date)','execute') and not has_function_privilege('authenticated','extend_recurring_series(boolean,uuid,date)','execute'), 'visitors and signed-in users cannot run the job');
