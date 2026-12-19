BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET LOCAL search_path = public, extensions;
SELECT plan(15);

-- Synthetic fixtures only, within a rolled-back local test transaction.
INSERT INTO auth.users(id, email, raw_user_meta_data)
VALUES
 ('10000000-0000-4000-8000-000000000001','ci-worker-a@example.invalid','{"username":"ci-worker-a"}'),
 ('10000000-0000-4000-8000-000000000002','ci-worker-b@example.invalid','{"username":"ci-worker-b"}'),
 ('10000000-0000-4000-8000-000000000003','ci-manager@example.invalid','{"username":"ci-manager"}'),
 ('10000000-0000-4000-8000-000000000004','ci-admin@example.invalid','{"username":"ci-admin"}');
INSERT INTO public.user_roles(user_id,role) VALUES
 ('10000000-0000-4000-8000-000000000003','osztalyvezeto'),
 ('10000000-0000-4000-8000-000000000004','admin');
INSERT INTO public.departments(id,name) VALUES
 ('20000000-0000-4000-8000-000000000001','ci-dept-a'),
 ('20000000-0000-4000-8000-000000000002','ci-dept-b');
INSERT INTO public.user_departments(user_id,department_id) VALUES
 ('10000000-0000-4000-8000-000000000003','20000000-0000-4000-8000-000000000001');
INSERT INTO public.ideas(id,title,description,user_id) VALUES
 ('30000000-0000-4000-8000-000000000001','ci-idea-a','fixture','10000000-0000-4000-8000-000000000001'),
 ('30000000-0000-4000-8000-000000000002','ci-idea-b','fixture','10000000-0000-4000-8000-000000000002');
INSERT INTO public.idea_departments VALUES
 ('30000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001'),
 ('30000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000002');
INSERT INTO public.comments(user_id,content,idea_id) VALUES
 ('10000000-0000-4000-8000-000000000001','ci-comment-a','30000000-0000-4000-8000-000000000001'),
 ('10000000-0000-4000-8000-000000000002','ci-comment-b','30000000-0000-4000-8000-000000000002');

SELECT ok(NOT has_function_privilege('anon','public.submit_idea(text,text,boolean,uuid[])','EXECUTE'),'anonymous RPC unavailable');
SELECT ok(NOT has_function_privilege('anon','public.admin_set_user_assignments(uuid,public.app_role[],uuid[])','EXECUTE'),'anonymous assignment RPC unavailable');

SET LOCAL ROLE anon;
SELECT set_config('request.jwt.claims','{"role":"anon"}',true);
SELECT is((SELECT count(*) FROM profiles WHERE username LIKE 'ci-%'),0::bigint,'anonymous cannot read profiles');
RESET ROLE;

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims','{"sub":"10000000-0000-4000-8000-000000000001","role":"authenticated"}',true);
SELECT set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
SELECT set_config('request.jwt.claim.role','authenticated',true);
SELECT is((SELECT count(*) FROM ideas WHERE title LIKE 'ci-idea-%'),1::bigint,'worker sees only own idea');
SELECT is((SELECT count(*) FROM comments WHERE content LIKE 'ci-comment-%'),1::bigint,'worker sees only visible comments');
SELECT throws_ok($q$SELECT admin_set_user_assignments('10000000-0000-4000-8000-000000000001', ARRAY['admin'::app_role], ARRAY[]::uuid[])$q$,'42501','Administrator required','worker cannot assign admin');
SELECT lives_ok($q$SELECT submit_idea('ci-anonymous','fixture',true,ARRAY['20000000-0000-4000-8000-000000000001'::uuid])$q$,'authenticated worker can submit anonymously');
RESET ROLE;
SELECT is((SELECT count(*) FROM ideas WHERE title='ci-anonymous' AND user_id IS NULL AND is_anonymous),1::bigint,'anonymous idea has no author');
SELECT is((SELECT count(*) FROM idea_departments WHERE idea_id=(SELECT id FROM ideas WHERE title='ci-anonymous')),1::bigint,'anonymous association created');

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims','{"sub":"10000000-0000-4000-8000-000000000003","role":"authenticated"}',true);
SELECT set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000003',true);
SELECT is((SELECT count(*) FROM ideas WHERE title LIKE 'ci-idea-%'),1::bigint,'manager sees only assigned department');
SELECT is((SELECT count(*) FROM comments WHERE content LIKE 'ci-comment-%'),1::bigint,'manager cannot read other department comments');
RESET ROLE;

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims','{"sub":"10000000-0000-4000-8000-000000000004","role":"authenticated"}',true);
SELECT set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000004',true);
SELECT is((SELECT count(*) FROM ideas WHERE title LIKE 'ci-idea-%'),2::bigint,'admin sees all attributed fixture ideas');
SELECT lives_ok($q$SELECT admin_set_user_assignments('10000000-0000-4000-8000-000000000002',ARRAY['osztalyvezeto'::app_role],ARRAY['20000000-0000-4000-8000-000000000002'::uuid])$q$,'admin can replace roles and departments');
SELECT throws_ok($q$SELECT admin_set_user_assignments('10000000-0000-4000-8000-000000000004',ARRAY['dolgozo'::app_role],ARRAY[]::uuid[])$q$,'42501','Administrators cannot remove their own administrator role','admin cannot remove own admin role');
SELECT throws_ok($q$SELECT admin_set_user_assignments('10000000-0000-4000-8000-000000000002',ARRAY['karbantartas'::app_role],ARRAY['20000000-0000-4000-8000-000000000099'::uuid])$q$,'23503',NULL,'invalid department rolls back assignment transaction');

RESET ROLE;
SELECT * FROM finish();
ROLLBACK;
