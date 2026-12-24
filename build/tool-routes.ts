import { cpSync, existsSync, readdirSync, renameSync } from 'node:fs';
import { resolve, sep } from 'node:path';
import type { Plugin, ResolvedConfig } from 'vite';
import { toyAssetPath } from '../src/app/toyAssetPath';
import { routeCatalog, type ToolRoutePath } from './route-catalog';

const virtualId = 'virtual:tool-routes';
const resolvedId = `\0${virtualId}`;

export function toolRoutes(enabledPaths: readonly string[]): Plugin {
  const seen = new Set<string>();
  const routes = enabledPaths.map(path => {
    if (!Object.prototype.hasOwnProperty.call(routeCatalog, path)) {
      throw new Error(`未知路由 ${JSON.stringify(path)}，请检查 routes.config.ts。可选：${Object.keys(routeCatalog).join(', ')}`);
    }
    if (seen.has(path)) throw new Error(`routes.config.ts 中重复配置了路由 ${path}`);
    seen.add(path);
    return { path, ...routeCatalog[path as ToolRoutePath] };
  });
  let config: ResolvedConfig;

  return {
    name: 'tool-routes',
    config() {
      // public 默认会被全量复制，改为在 writeBundle 中按路由筛选。
      return { build: { copyPublicDir: false } };
    },
    configResolved(resolvedConfig) {
      config = resolvedConfig;
    },
    transformIndexHtml() {
      if (config.base !== './') return;
      return [{ tag: 'script', injectTo: 'head-prepend' as const,
        attrs: { src: 'https://s1.hdslb.com/bfs/seed/toy/app/sdk/toy-sdk.js' } }];
    },
    resolveId(id) {
      if (id === virtualId) return resolvedId;
    },
    load(id) {
      if (id !== resolvedId) return;
      // 只生成启用路由的 import；运行时过滤无法阻止构建未启用页面。
      return `import { lazy } from 'react';
export const toolRoutes = [${routes.map(route => `{
  path: ${JSON.stringify(route.path)},
  title: ${JSON.stringify(route.title)},
  fullBleed: ${route.fullBleed},
  Page: lazy(() => import(${JSON.stringify(route.module)}).then(module => ({ default: module.${route.exportName} })))
}`).join(',')}];`;
    },
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'routes.json', source: JSON.stringify(['/', ...enabledPaths]) });
    },
    writeBundle(outputOptions) {
      const distDir = resolve(config.root, outputOptions.dir ?? config.build.outDir);
      // 相对路径包使用单入口和 hash 路由，只有独立站点需要各游戏的目录首页。
      if (config.base !== './') {
        for (const { path } of routes) {
          cpSync(resolve(distDir, 'index.html'), resolve(distDir, path.slice(1), 'index.html'));
        }
      }

      if (!config.publicDir || !existsSync(config.publicDir)) return;
      const enabledDirs = new Set<string>(routes.flatMap(route => [...route.publicDirs]));
      const disabledDirs = Object.values(routeCatalog).flatMap(route => [...route.publicDirs])
        .filter(dir => !enabledDirs.has(dir));
      const excluded = disabledDirs.map(path => resolve(config.publicDir, path));
      const outputDir = resolve(distDir, '_public');
      cpSync(config.publicDir, outputDir, {
        recursive: true,
        filter: source => !source.endsWith(`${sep}.DS_Store`) && !excluded.some(path => source === path || source.startsWith(`${path}${sep}`)),
      });
      if (config.base === './') {
        for (const file of readdirSync(outputDir, { recursive: true, withFileTypes: true })) {
          if (!file.isFile()) continue;
          const name = toyAssetPath(file.name);
          if (name === file.name) continue;
          const target = resolve(file.parentPath, name);
          if (existsSync(target)) throw new Error(`Toy 资源重名：${target}`);
          renameSync(resolve(file.parentPath, file.name), target);
        }
      }
    },
  };
}
