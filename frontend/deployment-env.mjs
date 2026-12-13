// Only return public build-time settings. Next inlines this object in client code.
function stagingOrigin(value) {
  try {
    const url = new URL(value);
    const host = url.hostname.replace(/\.+$/, '');
    if (url.protocol !== 'https:' || url.username || url.password ||
        url.pathname !== '/' || url.search || url.hash) return '';
    if (['gravix-prod.onrender.com', 'jvyohfodhaeqchjzcopf.supabase.co',
      'gravix.com', 'www.gravix.com', 'api.gravix.com'].includes(host)) return '';
    return url.origin;
  } catch {
    return '';
  }
}

// Reject server keys and malformed values. This is a configuration check,
// not an authorization check. Supabase verifies signatures and enforces RLS.
function publicKey(key, auth) {
  if (key?.startsWith('sb_publishable_')) return key.length > 'sb_publishable_'.length;
  try {
    const parts = key.split('.');
    if (parts.length !== 3) return false;
    const { role, ref } = JSON.parse(Buffer.from(parts[1], 'base64url').toString());
    return role === 'anon' && ref && new URL(auth).hostname === ref + '.supabase.co';
  } catch {
    return false;
  }
}

export function deploymentEnv(env) {
  if (env.VERCEL_ENV === 'production') return { NEXT_PUBLIC_TEST_MODE: 'false' };
  if (!env.VERCEL && !env.VERCEL_ENV) return {}; // Local development and CI.

  // Require an explicit, complete staging configuration before collecting credentials.
  // A preview missing any one setting must never inherit the production API fallback.
  const api = stagingOrigin(env.NEXT_PUBLIC_API_URL);
  const auth = stagingOrigin(env.NEXT_PUBLIC_SUPABASE_URL);
  const key = env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  const ready = Boolean(api && auth && publicKey(key, auth));
  return {
    NEXT_PUBLIC_APP_URL: stagingOrigin('https://' + (env.VERCEL_URL || 'preview.invalid')) || 'https://preview.invalid',
    NEXT_PUBLIC_API_URL: ready ? api : '/api/preview-unavailable',
    NEXT_PUBLIC_SUPABASE_URL: ready ? auth : '',
    NEXT_PUBLIC_SUPABASE_ANON_KEY: ready ? key : '',
    NEXT_PUBLIC_TEST_MODE: ready && env.NEXT_PUBLIC_TEST_MODE === 'true' ? 'true' : 'false',
    NEXT_PUBLIC_PREVIEW_OFFLINE: ready ? 'false' : 'true',
  };
}
