import { handleStaticApiRequest } from './staticBackend.ts';

let staticMode: boolean | null = null;

function isGitHubPagesHost(): boolean {
  if (typeof window === 'undefined') return false;
  const host = window.location.hostname.toLowerCase();
  return host.endsWith('.github.io');
}

export async function apiFetch(input: string, init?: RequestInit): Promise<Response> {
  if (staticMode === true || (staticMode === null && isGitHubPagesHost())) {
    staticMode = true;
    return handleStaticApiRequest(input, init);
  }

  try {
    const res = await fetch(input, init);
    const contentType = res.headers.get('content-type') || '';
    if ((res.status === 404 || res.status === 405) && !contentType.includes('application/json')) {
      staticMode = true;
      return handleStaticApiRequest(input, init);
    }
    staticMode = false;
    return res;
  } catch {
    staticMode = true;
    return handleStaticApiRequest(input, init);
  }
}

export function getBasePath(): string {
  const raw = (import.meta.env.BASE_URL || '/').trim();
  if (!raw || raw === '/' || raw === './') return '';
  return `/${raw.replace(/^\/+|\/+$/g, '')}`;
}

export function resolveAppPath(routePath: string): string {
  const base = getBasePath();
  const normalized = routePath.startsWith('/') ? routePath : `/${routePath}`;
  if (normalized === '/') {
    return base ? `${base}/` : '/';
  }
  return `${base}${normalized}`;
}

export function stripBasePath(pathname: string): string {
  const base = getBasePath();
  if (!pathname) return '/';
  if (
    base &&
    (pathname.toLowerCase() === base.toLowerCase() ||
      pathname.toLowerCase().startsWith(`${base.toLowerCase()}/`))
  ) {
    const rest = pathname.slice(base.length);
    return rest.startsWith('/') ? rest : `/${rest}`;
  }
  return pathname;
}

export function resolveAssetUrl(url: string): string {
  if (!url) return '';
  if (/^(https?:|data:|blob:|\/\/)/i.test(url)) return url;
  const base = getBasePath();
  if (!base) return url;
  if (url.startsWith(`${base}/`)) return url;
  if (url.startsWith('/')) return `${base}${url}`;
  return `${base}/${url.replace(/^\.\//, '')}`;
}

export function navigateTo(path: string): void {
  if (typeof window === 'undefined') return;
  window.history.pushState({}, '', resolveAppPath(path));
  window.dispatchEvent(new PopStateEvent('popstate'));
}
