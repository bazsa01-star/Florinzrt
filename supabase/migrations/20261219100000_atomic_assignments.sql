BEGIN;

-- Role/department writes must go through the checked, atomic RPC instead of
-- separate browser requests. Read policies remain unchanged.
DROP POLICY "Admins can insert roles" ON public.user_roles;
DROP POLICY "Admins can update roles" ON public.user_roles;
DROP POLICY "Admins can delete roles" ON public.user_roles;
DROP POLICY "Admins can manage user_departments" ON public.user_departments;

CREATE FUNCTION public.admin_set_user_assignments(
  _user_id uuid, _roles public.app_role[], _departments uuid[]
)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  -- Serialize assignment changes, then check the current caller's privileges.
  PERFORM pg_catalog.pg_advisory_xact_lock(61743192);
  IF auth.role() IS DISTINCT FROM 'service_role'
    AND NOT coalesce(public.has_role(auth.uid(), 'admin'), false) THEN
    RAISE EXCEPTION 'Administrator required' USING ERRCODE = '42501';
  END IF;
  IF _user_id IS NULL OR _roles IS NULL OR _departments IS NULL
    OR pg_catalog.array_position(_roles, NULL) IS NOT NULL
    OR pg_catalog.array_position(_departments, NULL) IS NOT NULL THEN
    RAISE EXCEPTION 'Invalid assignments' USING ERRCODE = '22023';
  END IF;
  IF auth.uid() = _user_id AND NOT ('admin'::public.app_role = ANY(_roles)) THEN
    RAISE EXCEPTION 'Administrators cannot remove their own administrator role' USING ERRCODE = '42501';
  END IF;
  PERFORM 1 FROM public.profiles WHERE id = _user_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Unknown user' USING ERRCODE = '22023'; END IF;

  DELETE FROM public.user_roles WHERE user_id = _user_id;
  INSERT INTO public.user_roles(user_id, role)
    SELECT _user_id, r FROM unnest(_roles || ARRAY['dolgozo'::public.app_role]) AS r
    ON CONFLICT DO NOTHING;
  DELETE FROM public.user_departments WHERE user_id = _user_id;
  INSERT INTO public.user_departments(user_id, department_id)
    SELECT _user_id, d FROM unnest(_departments) AS d
    ON CONFLICT DO NOTHING;
END;
$$;
REVOKE ALL ON FUNCTION public.admin_set_user_assignments(uuid,public.app_role[],uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_set_user_assignments(uuid,public.app_role[],uuid[]) TO authenticated, service_role;
COMMIT;
