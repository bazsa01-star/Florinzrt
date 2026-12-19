-- Review and test on an isolated Supabase database before deployment.
BEGIN;

-- A permissive policy can never override this authenticated-user restriction.
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'profiles','user_roles','departments','ideas','idea_departments','bugs',
    'bug_departments','clothing_types','clothing_sizes','clothing_requests',
    'comments','change_logs','user_departments'
  ] LOOP
    EXECUTE format('CREATE POLICY require_signed_in_user ON public.%I AS RESTRICTIVE FOR ALL TO public USING (auth.uid() IS NOT NULL) WITH CHECK (auth.uid() IS NOT NULL)', t);
  END LOOP;
END $$;

-- Limit the role and department helper RPCs to the caller's own information
-- (or an administrator for department lookup). Policies always use auth.uid().
CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT auth.uid() IS NOT NULL AND _user_id = auth.uid() AND EXISTS (
    SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role
  );
$$;

CREATE OR REPLACE FUNCTION public.get_user_departments(_user_id uuid)
RETURNS TABLE(department_id uuid, department_name text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT d.id, d.name FROM public.departments d
    JOIN public.user_departments u ON u.department_id = d.id
    WHERE u.user_id = _user_id AND auth.uid() IS NOT NULL
      AND (_user_id = auth.uid() OR public.has_role(auth.uid(), 'admin'));
$$;
REVOKE ALL ON FUNCTION public.has_role(uuid,public.app_role) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_role(uuid,public.app_role) TO authenticated;
REVOKE ALL ON FUNCTION public.get_user_departments(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_user_departments(uuid) TO authenticated;

-- The department match is computed on the server, using the calling user's identity.
CREATE FUNCTION public.is_idea_department_manager(_idea_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT auth.uid() IS NOT NULL
    AND public.has_role(auth.uid(), 'osztalyvezeto'::public.app_role)
    AND EXISTS (
      SELECT 1 FROM public.idea_departments i
      JOIN public.user_departments u ON u.department_id = i.department_id
      WHERE i.idea_id = _idea_id AND u.user_id = auth.uid()
    );
$$;
REVOKE ALL ON FUNCTION public.is_idea_department_manager(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_idea_department_manager(uuid) TO authenticated;

DROP POLICY "Osztályvezetők can view department ideas" ON public.ideas;
CREATE POLICY "Department managers can view assigned ideas" ON public.ideas
  FOR SELECT TO authenticated USING (public.is_idea_department_manager(id));
DROP POLICY "Authorized users can update idea status" ON public.ideas;
CREATE POLICY "Authorized users can update assigned ideas" ON public.ideas
  FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'igazgato') OR public.has_role(auth.uid(), 'admin')
    OR public.is_idea_department_manager(id))
  WITH CHECK (public.has_role(auth.uid(), 'igazgato') OR public.has_role(auth.uid(), 'admin')
    OR public.is_idea_department_manager(id));

DROP POLICY "Everyone can view user_departments" ON public.user_departments;
CREATE POLICY "Users can view own departments" ON public.user_departments
  FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.has_role(auth.uid(), 'admin'));

-- Associations are only readable when the caller can read the parent.
DROP POLICY "Everyone can view idea departments" ON public.idea_departments;
DROP POLICY "Users can insert idea departments" ON public.idea_departments;
DROP POLICY "Users can delete idea departments" ON public.idea_departments;
CREATE POLICY "Read visible idea departments" ON public.idea_departments
  FOR SELECT TO authenticated USING (EXISTS (SELECT 1 FROM public.ideas i WHERE i.id = idea_id));
CREATE POLICY "Manage owned idea departments" ON public.idea_departments
  FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.ideas i WHERE i.id = idea_id AND i.user_id = auth.uid()) OR public.has_role(auth.uid(), 'admin'))
  WITH CHECK (EXISTS (SELECT 1 FROM public.ideas i WHERE i.id = idea_id AND i.user_id = auth.uid()) OR public.has_role(auth.uid(), 'admin'));

DROP POLICY "Everyone can view bug departments" ON public.bug_departments;
DROP POLICY "Users can insert bug departments" ON public.bug_departments;
DROP POLICY "Users can delete bug departments" ON public.bug_departments;
CREATE POLICY "Read visible bug departments" ON public.bug_departments
  FOR SELECT TO authenticated USING (EXISTS (SELECT 1 FROM public.bugs b WHERE b.id = bug_id));
CREATE POLICY "Manage owned bug departments" ON public.bug_departments
  FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.bugs b WHERE b.id = bug_id AND b.user_id = auth.uid()) OR public.has_role(auth.uid(), 'admin'))
  WITH CHECK (EXISTS (SELECT 1 FROM public.bugs b WHERE b.id = bug_id AND b.user_id = auth.uid()) OR public.has_role(auth.uid(), 'admin'));

-- Existing broad comment visibility is narrowed to the linked record's RLS access.
CREATE POLICY comments_require_visible_parent ON public.comments AS RESTRICTIVE FOR ALL TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.ideas i WHERE i.id = idea_id)
    OR EXISTS (SELECT 1 FROM public.bugs b WHERE b.id = bug_id)
    OR EXISTS (SELECT 1 FROM public.clothing_requests c WHERE c.id = clothing_request_id)
  )
  WITH CHECK (
    EXISTS (SELECT 1 FROM public.ideas i WHERE i.id = idea_id)
    OR EXISTS (SELECT 1 FROM public.bugs b WHERE b.id = bug_id)
    OR EXISTS (SELECT 1 FROM public.clothing_requests c WHERE c.id = clothing_request_id)
  );

-- Clients cannot create arbitrary audit entries; trusted server operations use service role.
DROP POLICY "System can insert change logs" ON public.change_logs;

-- Preserve anonymous submission without exposing its author or requiring SELECT on the new row.
-- The idea and its departments are committed atomically.
CREATE FUNCTION public.submit_idea(
  _title text, _description text, _anonymous boolean, _departments uuid[]
)
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE new_id uuid;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501'; END IF;
  IF _anonymous IS NULL OR _title IS NULL OR _description IS NULL
      OR length(btrim(_title)) = 0 OR length(btrim(_description)) = 0
      OR length(_title) > 500 OR length(_description) > 20000 THEN
    RAISE EXCEPTION 'Invalid idea';
  END IF;
  INSERT INTO public.ideas(title, description, user_id, is_anonymous, status)
  VALUES (_title, _description, CASE WHEN _anonymous THEN NULL ELSE auth.uid() END, _anonymous, 'bekuldve')
  RETURNING id INTO new_id;
  INSERT INTO public.idea_departments(idea_id, department_id)
  SELECT new_id, d FROM unnest(coalesce(_departments, ARRAY[]::uuid[])) AS d
  ON CONFLICT DO NOTHING;
  RETURN new_id;
END;
$$;
REVOKE ALL ON FUNCTION public.submit_idea(text,text,boolean,uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.submit_idea(text,text,boolean,uuid[]) TO authenticated;

-- Prohibit direct anonymous inserts; anonymous submissions use the authenticated RPC.
DROP POLICY "Users can insert ideas" ON public.ideas;
CREATE POLICY "Users can insert own attributed ideas" ON public.ideas
  FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid() AND is_anonymous IS FALSE AND status = 'bekuldve');

COMMIT;
