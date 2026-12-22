/** Thin HTTP client for the Workbase API, authenticated with a personal API token. */
export interface ClientConfig {
  url: string;
  token: string;
  fetch?: typeof fetch;
}

export type Api = <T>(method: 'GET' | 'POST' | 'PATCH', path: string, body?: unknown) => Promise<T>;

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

export function apiBase(url: string): string {
  const parsed = new URL(url);
  // The token must never travel unencrypted over a network.
  if (parsed.protocol !== 'https:' && !LOCAL_HOSTS.has(parsed.hostname)) {
    throw new Error('WORKBASE_URL harus https:// (http hanya untuk localhost)');
  }
  const trimmed = url.replace(/\/+$/, '');
  return trimmed.endsWith('/api/v1') ? trimmed : `${trimmed}/api/v1`;
}

export function createApi({ url, token, fetch: doFetch = fetch }: ClientConfig): Api {
  const base = apiBase(url);
  return async <T>(method: 'GET' | 'POST' | 'PATCH', path: string, body?: unknown): Promise<T> => {
    const res = await doFetch(`${base}${path}`, {
      method,
      headers: { Authorization: `Bearer ${token}`, ...(body !== undefined && { 'Content-Type': 'application/json' }) },
      body: body === undefined ? undefined : JSON.stringify(body),
      redirect: 'error',
      signal: AbortSignal.timeout(20_000),
    });
    const data = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
    if (!res.ok) throw new Error(`Workbase ${res.status}: ${data?.error?.message ?? res.statusText}`);
    return data as T;
  };
}
