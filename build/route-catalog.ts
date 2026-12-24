// 新增工具时，在这里登记页面入口及其独有的 public 资源目录。
// 这里只存元数据，不静态 import 页面，避免未启用的页面进入构建依赖图。
export const routeCatalog = {
  '/gesture-camera-game': {
    title: '摄像头手势游戏',
    module: '/src/pages/gesture-camera-game/GestureCameraGamePage.tsx',
    exportName: 'GestureCameraGamePage',
    fullBleed: true,
    publicDirs: ['gesture-camera-game', 'gesture-balance-game/face_landmarker.task', 'mediapipe'],
  },
  '/gesture-balance-game': {
    title: '钢丝挑战',
    module: '/src/pages/gesture-balance-game/GestureBalanceGamePage.tsx',
    exportName: 'GestureBalanceGamePage',
    fullBleed: true,
    publicDirs: ['gesture-balance-game/forest', 'gesture-balance-game/road', 'gesture-balance-game/models', 'gesture-balance-game/portraits', 'gesture-balance-game/ui', 'gesture-balance-game/face_landmarker.task', 'mediapipe'],
  },
  '/gesture-flappy-bird': {
    title: '笨鸟先飞',
    module: '/src/pages/gesture-flappy-bird/GestureFlappyBirdPage.tsx',
    exportName: 'GestureFlappyBirdPage',
    fullBleed: true,
    publicDirs: ['gesture-flappy-bird', 'gesture-balance-game/face_landmarker.task', 'mediapipe'],
  },
  '/gesture-giraffe-run': {
    title: '长颈鹿森林跑',
    module: '/src/pages/gesture-giraffe-run/GestureGiraffeRunPage.tsx',
    exportName: 'GestureGiraffeRunPage',
    fullBleed: true,
    publicDirs: ['gesture-giraffe-run', 'gesture-balance-game/face_landmarker.task', 'mediapipe'],
  },
} as const;

export type ToolRoutePath = keyof typeof routeCatalog;

