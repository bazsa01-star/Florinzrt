import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

import { corsHeaders, requireAdmin, jsonError, validPassword } from '../_shared/admin-auth.mjs'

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

    const { userId, username, password } = await req.json()

    if (typeof userId !== 'string' || !userId) {
      return new Response(
        JSON.stringify({ error: 'userId kötelező' }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 400 }
      )
    }

    if (password !== undefined && !validPassword(password)) {
      return jsonError(400, 'A jelszónak 12–72 karakterből kell állnia')
    }
    if (username !== undefined && (typeof username !== 'string' || !username.trim())) {
      return jsonError(400, 'Érvénytelen felhasználónév')
    }

    // Update auth user if password provided
    if (password) {
      const { error: authError } = await supabase.auth.admin.updateUserById(userId, {
        password
      })

      if (authError) {
        return new Response(
          JSON.stringify({ error: authError.message }),
          { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 400 }
        )
      }
    }

    // Update username in auth metadata and email
    if (username) {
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
          JSON.stringify({ error: 'Érvénytelen felhasználónév' }),
          { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 400 }
        )
      }

      const newEmail = `${sanitizedUsername}@florin.internal`

      const { error: authError } = await supabase.auth.admin.updateUserById(userId, {
        email: newEmail,
        user_metadata: { username }
      })

      if (authError) {
        return new Response(
          JSON.stringify({ error: authError.message }),
          { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 400 }
        )
      }

      // Update profile
      const { error: profileError } = await supabase
        .from('profiles')
        .update({ username })
        .eq('id', userId)

      if (profileError) {
        console.error('Profile update error:', profileError)
      }
    }

    return new Response(
      JSON.stringify({ success: true }),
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
