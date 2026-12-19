// The service-role client must only be used for privileged operations AFTER this guard.
export const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

export function jsonError(status, error) {
  return new Response(JSON.stringify({ error }), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

export async function requireAdmin(req, supabase) {
  if (req.method !== 'POST') return jsonError(405, 'Method not allowed');
  const match = /^Bearer\s+([^\s]+)$/i.exec(req.headers.get('authorization') || '');
  if (!match) return jsonError(401, 'Authentication required');

  // getUser contacts Supabase Auth and validates the supplied user access token.
  try {
    const { data, error } = await supabase.auth.getUser(match[1]);
    if (error || !data?.user?.id) return jsonError(401, 'Invalid session');
    const { data: role, error: roleError } = await supabase
      .from('user_roles')
      .select('role')
      .eq('user_id', data.user.id)
      .eq('role', 'admin')
      .maybeSingle();
    if (roleError) return jsonError(503, 'Authorization unavailable');
    if (role?.role !== 'admin') return jsonError(403, 'Administrator required');
    return null;
  } catch {
    return jsonError(503, 'Authentication unavailable');
  }
}

export function validPassword(value) {
  return typeof value === 'string' && Array.from(value).length >= 12 && new TextEncoder().encode(value).length <= 72;
}

export function validUuid(value) {
  return typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}
