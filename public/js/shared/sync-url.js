// Validates the user-entered sync server URL. Shared so it can be unit-tested in Node.
// Allowed: any https:// URL, or http:// on localhost / 127.0.0.1 (same computer).
// Returns { url } with no trailing slash, or { error } explaining what is wrong.

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1']);

export function normalizeSyncUrl(input) {
  const value = input.trim();
  if (value === '') return { url: '' };
  if (!URL.canParse(value)) return { error: 'Not a valid URL. Example: https://my-laptop.tailnet.ts.net' };
  const parsed = new URL(value);
  const isHttps = parsed.protocol === 'https:';
  const isLocalHttp = parsed.protocol === 'http:' && LOCAL_HOSTS.has(parsed.hostname);
  if (!isHttps && !isLocalHttp) {
    return { error: 'Use an https:// URL (for example a Tailscale or Cloudflare tunnel), or http://localhost on this computer.' };
  }
  if (parsed.search !== '' || parsed.hash !== '') return { error: 'The URL must not contain ? or #.' };
  return { url: `${parsed.origin}${parsed.pathname}`.replace(/\/+$/, '') };
}
