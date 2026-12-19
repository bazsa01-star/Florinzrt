import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

import { corsHeaders, requireAdmin, jsonError, validPassword, validUuid } from '../_shared/admin-auth.mjs'

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders })
  }

  try {
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
      { auth: { autoRefreshToken: false, persistSession: false } }
    )

    const denied = await requireAdmin(req, supabase)
    if (denied) return denied

    const { username, password, roles, departments } = await req.json()

    if (typeof username !== 'string' || !username.trim() || !validPassword(password)) {
      return new Response(
        JSON.stringify({ error: 'Felhasználónév és 12–72 karakteres jelszó kötelező' }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 400 }
      )
    }

    const allowedRoles = ['igazgato', 'osztalyvezeto', 'dolgozo', 'admin', 'karbantartas', 'munkaruha']
    if (roles !== undefined && (!Array.isArray(roles) || roles.some(role => !allowedRoles.includes(role)))) {
      return jsonError(400, 'Érvénytelen szerepkör')
    }
    if (departments !== undefined && (!Array.isArray(departments) || departments.some(id => !validUuid(id)))) {
      return jsonError(400, 'Érvénytelen osztály')
    }

    // Sanitize username for email: convert accented chars, remove special chars
    const accentMap: Record<string, string> = {
      'á': 'a', 'é': 'e', 'í': 'i', 'ó': 'o', 'ö': 'o', 'ő': 'o', 'ú': 'u', 'ü': 'u', 'ű': 'u',
      'Á': 'a', 'É': 'e', 'Í': 'i', 'Ó': 'o', 'Ö': 'o', 'Ő': 'o', 'Ú': 'u', 'Ü': 'u', 'Ű': 'u'
    }
    const sanitizedUsername = username
      .trim()
      .toLowerCase()
      .split('')
      .map((char: string) => accentMap[char] || char)
      .join('')
      .replace(/[^a-z0-9._-]/g, '')
      .substring(0, 50)

    if (!sanitizedUsername) {
      return new Response(
        JSON.stringify({ error: 'Érvénytelen felhasználónév (csak betűk és számok)' }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 400 }
      )
    }

    const email = `${sanitizedUsername}@florin.internal`

    // Create auth user
    const { data: authData, error: authError } = await supabase.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { username }
    })

    if (authError) {
      return new Response(
        JSON.stringify({ error: authError.message }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 400 }
      )
    }

    if (!authData.user?.id) return jsonError(502, 'A fiók létrehozása nem igazolható')
    // Roles and departments are one database transaction.
    const { error: assignmentError } = await supabase.rpc('admin_set_user_assignments', {
      _user_id: authData.user.id,
      _roles: roles ?? [],
      _departments: departments ?? [],
    })
    if (assignmentError) {
      // Only compensate the newly created user, never an existing account.
      const { error: rollbackError } = await supabase.auth.admin.deleteUser(authData.user.id)
      if (rollbackError) {
        console.error('New-account rollback failed; inspect account:', authData.user.id)
        return jsonError(500, 'A fiók részben létrejöhetett; adminisztrátori ellenőrzés szükséges')
      }
      return jsonError(400, 'A jogosultságok mentése sikertelen, az új fiók visszavonva')
    }

    return new Response(
      JSON.stringify({ success: true, user: authData.user }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Ismeretlen hiba';
    return new Response(
      JSON.stringify({ error: message }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 500 }
    )
  }
})