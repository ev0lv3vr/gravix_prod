// Only retain known app destinations. Do not forward arbitrary query parameters,
// tracking data or share tokens to an identity provider.
export function isSavedWork(path: string): boolean {
  return /^\/(?:history(?:\/(?:failure|spec)\/[\w-]+)?|investigations(?:\/[\w-]+(?:\/report)?)?)\/?$/.test(path);
}

export function authReturnPath(path: string): string {
  if (['/tool', '/failure', '/pricing', '/auth/reset'].includes(path) || isSavedWork(path)) return path;
  if (/^\/investigations\/[\w-]+\/report\?template=(?:generic_8d|ford_global_8d)$/.test(path)) return path;
  return '/dashboard';
}
