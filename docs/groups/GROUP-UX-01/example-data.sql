-- GROUP-UX-01: invented example rows for manual review in the draft's own database only.
-- Never run against the app's database. Addresses use example.test; nothing is sent.
-- Owners are the draft's two demo accounts.
-- Groups need the Pro plan: the two example accounts get an example Pro grant in the draft only.
INSERT INTO legacy_plan_grants (user_id, plan_code, legacy_customer, expires_at, reason) VALUES
 ('00000000-0000-4000-8000-000000000001','pro',false, now()+interval '1 year','draft example'),
 ('00000000-0000-4000-8000-000000000002','pro',false, now()+interval '1 year','draft example')
ON CONFLICT (user_id) DO NOTHING;
INSERT INTO clients (id, user_id, name, email, status) VALUES
 ('a0000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000001','Марія Приклад','maria@example.test','active'),
 ('a0000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000001','Ірина Зразок','iryna@example.test','active'),
 ('a0000000-0000-4000-8000-000000000003','00000000-0000-4000-8000-000000000001','Олег Тестовий','oleh@example.test','active'),
 ('a0000000-0000-4000-8000-000000000004','00000000-0000-4000-8000-000000000001','Дарина Без-Пошти',NULL,'active'),
 ('a0000000-0000-4000-8000-000000000005','00000000-0000-4000-8000-000000000001','Петро Давній','petro@example.test','active'),
 ('b0000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000002','Інша Практика Клієнт','other@example.test','active')
ON CONFLICT (id) DO NOTHING;
INSERT INTO groups (id, user_id, name, description, capacity, publication_status, participant_instructions) VALUES
 ('a1000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000001','Група підтримки (приклад)','Приклад для перевірки',8,'published','Зустрічі онлайн.'),
 ('a1000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000001','Друга група (приклад)','',NULL,'unpublished',NULL),
 ('b1000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000002','Група іншої практики (приклад)','',NULL,'unpublished',NULL)
ON CONFLICT (id) DO NOTHING;
INSERT INTO group_registrations (id, user_id, group_id, person_name, email, client_id, status, submitted_at, decision_at, answers) VALUES
 ('a2000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000001','a1000000-0000-4000-8000-000000000001','Марія Приклад','maria@example.test','a0000000-0000-4000-8000-000000000001','confirmed', now()-interval '3 days', now()-interval '2 days', '[{"id":"q1","label":"Чому хочете приєднатися?","type":"text","value":"Приклад відповіді"}]'),
 ('a2000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000001','a1000000-0000-4000-8000-000000000001','Новий Заявник','new@example.test',NULL,'pending', now()-interval '2 hours', NULL, '[]'),
 ('a2000000-0000-4000-8000-000000000003','00000000-0000-4000-8000-000000000001','a1000000-0000-4000-8000-000000000001','Очікує Місця','wait@example.test',NULL,'waitlisted', now()-interval '1 day', now()-interval '20 hours', '[]'),
 ('a2000000-0000-4000-8000-000000000004','00000000-0000-4000-8000-000000000001','a1000000-0000-4000-8000-000000000001','Петро Давній','petro@example.test','a0000000-0000-4000-8000-000000000005','confirmed', now()-interval '40 days', now()-interval '39 days', '[]'),
 ('b2000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000002','b1000000-0000-4000-8000-000000000001','Інша Практика Клієнт','other@example.test','b0000000-0000-4000-8000-000000000001','confirmed', now()-interval '1 day', now()-interval '23 hours', '[]')
ON CONFLICT (id) DO NOTHING;
INSERT INTO group_members (id, group_id, client_id, user_id, registration_id) VALUES
 ('a3000000-0000-4000-8000-000000000001','a1000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000001','a2000000-0000-4000-8000-000000000001'),
 ('a3000000-0000-4000-8000-000000000002','a1000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000001',NULL),
 ('a3000000-0000-4000-8000-000000000003','a1000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000004','00000000-0000-4000-8000-000000000001',NULL),
 ('a3000000-0000-4000-8000-000000000004','a1000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000005','00000000-0000-4000-8000-000000000001','a2000000-0000-4000-8000-000000000004'),
 ('a3000000-0000-4000-8000-000000000005','a1000000-0000-4000-8000-000000000002','a0000000-0000-4000-8000-000000000003','00000000-0000-4000-8000-000000000001',NULL),
 ('b3000000-0000-4000-8000-000000000001','b1000000-0000-4000-8000-000000000001','b0000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000002','b2000000-0000-4000-8000-000000000001')
ON CONFLICT (id) DO NOTHING;
-- Email records as the updated functions will write them (typed, linked to the application).
INSERT INTO email_send_log (id, message_id, template_name, recipient_email, status, error_message, metadata, created_at) VALUES
 ('a4000000-0000-4000-8000-000000000001','ex-1','group-message','maria@example.test','sent',NULL,'{"event_type":"application_received","recipient_role":"applicant","owner_id":"00000000-0000-4000-8000-000000000001","group_id":"a1000000-0000-4000-8000-000000000001","registration_id":"a2000000-0000-4000-8000-000000000001"}', now()-interval '3 days'+interval '5 seconds'),
 ('a4000000-0000-4000-8000-000000000002','ex-2','group-application-notification','demo@example.com','sent',NULL,'{"event_type":"organizer_notification","recipient_role":"organizer","owner_id":"00000000-0000-4000-8000-000000000001","group_id":"a1000000-0000-4000-8000-000000000001","registration_id":"a2000000-0000-4000-8000-000000000001"}', now()-interval '3 days'+interval '6 seconds'),
 ('a4000000-0000-4000-8000-000000000003','ex-3','group-message','maria@example.test','failed','example provider text that must never be shown','{"event_type":"participation_confirmed","recipient_role":"applicant","owner_id":"00000000-0000-4000-8000-000000000001","group_id":"a1000000-0000-4000-8000-000000000001","registration_id":"a2000000-0000-4000-8000-000000000001","error_code":"not_completed"}', now()-interval '2 days'+interval '3 seconds'),
 ('a4000000-0000-4000-8000-000000000004','ex-4','group-message','maria@example.test','sent',NULL,'{"event_type":"participation_confirmed","recipient_role":"applicant","owner_id":"00000000-0000-4000-8000-000000000001","group_id":"a1000000-0000-4000-8000-000000000001","registration_id":"a2000000-0000-4000-8000-000000000001"}', now()-interval '2 days'+interval '2 minutes'),
 ('a4000000-0000-4000-8000-000000000005','ex-5','group-message','maria@example.test','sent',NULL,'{"event_type":"group_message","recipient_role":"participant","owner_id":"00000000-0000-4000-8000-000000000001","group_id":"a1000000-0000-4000-8000-000000000001","client_id":"a0000000-0000-4000-8000-000000000001","registration_id":"a2000000-0000-4000-8000-000000000001","subject":"Зміна часу зустрічі"}', now()-interval '1 day'),
 ('a4000000-0000-4000-8000-000000000006','ex-6','group-message','wait@example.test','suppressed','Recipient is suppressed','{"event_type":"application_waitlisted","recipient_role":"applicant","owner_id":"00000000-0000-4000-8000-000000000001","group_id":"a1000000-0000-4000-8000-000000000001","registration_id":"a2000000-0000-4000-8000-000000000003"}', now()-interval '20 hours'+interval '4 seconds'),
 -- older-style record without a link: must not appear in any history
 ('a4000000-0000-4000-8000-000000000007','ex-7','group-message','petro@example.test','sent',NULL,NULL, now()-interval '39 days'),
 -- records of the other practice, and a mismatched owner: must never appear for the first practice
 ('b4000000-0000-4000-8000-000000000001','ex-b1','group-message','other@example.test','sent',NULL,'{"event_type":"participation_confirmed","recipient_role":"applicant","owner_id":"00000000-0000-4000-8000-000000000002","group_id":"b1000000-0000-4000-8000-000000000001","registration_id":"b2000000-0000-4000-8000-000000000001"}', now()-interval '23 hours'),
 ('b4000000-0000-4000-8000-000000000002','ex-b2','group-message','other@example.test','sent',NULL,'{"event_type":"group_message","recipient_role":"participant","owner_id":"00000000-0000-4000-8000-000000000002","group_id":"b1000000-0000-4000-8000-000000000001","registration_id":"a2000000-0000-4000-8000-000000000001","subject":"Чужий запис"}', now()-interval '5 hours')
ON CONFLICT (id) DO NOTHING;
