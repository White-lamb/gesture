import { useSyncExternalStore, type AnchorHTMLAttributes } from 'react';

const eventName = 'tool:navigate';
const useHashRouting = import.meta.env.BASE_URL === './';
const basePath = useHashRouting ? '' : normalizeBasePath(import.meta.env.BASE_URL);

function normalizeBasePath(baseUrl: string) {
  if (!baseUrl || baseUrl === '/') {
    return '';
  }

  return `/${baseUrl.replace(/^\/|\/$/g, '')}`;
}

function toAppPath(rawPathname: string) {
  const pathname = rawPathname.replace(/\/(?:index\.html)?$/, '') || '/';
  if (!basePath || pathname === basePath) {
    return pathname === basePath ? '/' : pathname;
  }

  if (pathname.startsWith(`${basePath}/`)) {
    return pathname.slice(basePath.length) || '/';
  }

  return pathname;
}

export function toPublicPath(path: string) {
  if (useHashRouting && path.startsWith('/')) return `#${path}`;
  if (!path.startsWith('/') || !basePath) {
    return path;
  }

  return path === '/' ? `${basePath}/` : `${basePath}${path}`;
}

function subscribe(callback: () => void) {
  if (useHashRouting) {
    window.addEventListener('hashchange', callback);
    return () => window.removeEventListener('hashchange', callback);
  }
  window.addEventListener('popstate', callback);
  window.addEventListener(eventName, callback);
  return () => {
    window.removeEventListener('popstate', callback);
    window.removeEventListener(eventName, callback);
  };
}
export function usePathname() {
  return useSyncExternalStore(subscribe, () => {
    const { pathname, hash } = window.location;
    if (useHashRouting) return hash.startsWith('#/') ? toAppPath(hash.slice(1)) : '/';
    return toAppPath(pathname);
  });
}
export function ToolLink(props: AnchorHTMLAttributes<HTMLAnchorElement>) {
  const publicHref = props.href ? toPublicPath(props.href) : props.href;
  if (useHashRouting) return <a {...props} href={publicHref} />;

  return <a {...props} onClick={event => {
    props.onClick?.(event);
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || props.target || !props.href?.startsWith('/')) return;
    event.preventDefault();
    window.history.pushState(null, '', toPublicPath(props.href));
    window.dispatchEvent(new Event(eventName));
    window.scrollTo(0, 0);
  }} href={publicHref} />;
}
