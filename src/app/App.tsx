import { AppLayout } from './shell/AppLayout';
import { lazy, Suspense } from 'react';
import { usePathname } from './navigation';
import { toolRoutes } from 'virtual:tool-routes';

const IndexPage = lazy(() => import('../pages/index/IndexPage').then(module => ({ default: module.IndexPage })));
const NotFoundPage = lazy(() => import('../pages/not-found/NotFoundPage').then(module => ({ default: module.NotFoundPage })));

function resolvePage(path: string) {

  if (path === '/') {
    return { node: <IndexPage />, fullBleed: true };
  }

  const route = toolRoutes.find(route => route.path === path);
  if (route) {
    return { node: <route.Page />, fullBleed: route.fullBleed };
  }

  return { node: <NotFoundPage />, fullBleed: false };
}

export function App() {
  const page = resolvePage(usePathname());

  return <AppLayout fullBleed={page.fullBleed}><Suspense fallback={<p role="status" style={{ padding: 32 }}>正在打开工具…</p>}>{page.node}</Suspense></AppLayout>;
}
