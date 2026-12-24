import type { ToolRoutePath } from './build/route-catalog';

// 只保留要启用的路由；顺序就是首页展示顺序。修改后开发服务器会自动重启。
// 首页和 404 始终保留；空数组表示只发布首页。
export default [
  '/gesture-camera-game',
  '/gesture-balance-game',
  '/gesture-flappy-bird',
  '/gesture-giraffe-run',
] satisfies ToolRoutePath[];
