// Disabled intentionally: no public bootstrap endpoint or embedded credentials.
Deno.serve(() => new Response(
  JSON.stringify({ error: 'Test administrator creation is disabled' }),
  { status: 410, headers: { 'Content-Type': 'application/json' } }
));
