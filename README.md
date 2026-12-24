# 手势游戏合集

首页提供四个游戏入口，路由顺序由 `routes.config.ts` 控制。

- `/gesture-camera-game` 摄像头手势游戏
- `/gesture-balance-game` 钢丝挑战
- `/gesture-flappy-bird` 笨鸟先飞
- `/gesture-giraffe-run` 长颈鹿森林跑

## 开发和部署

使用 Node.js 20 和 npm。执行 `npm ci` 安装依赖，`npm run dev` 启动开发服务；
`npm run build` 执行类型检查并生成 `dist/`。

默认部署到域名根目录 `/`。将 `dist/` 内全部内容直接放到站点根目录，
确保 `index.html`、`assets/`、`_public/` 和四个游戏目录同级，不要多套一层 `dist/`。

每个游戏目录都包含 `index.html`。静态服务器启用目录首页后即可直接访问和刷新，
例如 `/gesture-camera-game/`。不支持目录首页时，可将游戏路由回退到 `/index.html`。
摄像头需要 HTTPS 或 localhost。

## B 站作品包

执行 `npm run build:toy`，将 `dist-toy/` 里面的内容压缩上传，ZIP 顶层应有 `index.html`、
`assets/` 和 `_public/`。此版本使用相对资源路径，四个游戏通过 `index.html#/gesture-camera-game`
等地址切换，不依赖固定的预览目录或服务器路由回退。

B 站上传时会过滤白名单之外的文件。Toy 构建将 MediaPipe 的 `.task`、`.tflite` 二进制模型输出为
`.bin`，将 `.gltf` 场景描述输出为 `.json`，保留场景引用的相对路径。运行时和打包共用
`src/app/toyAssetPath.ts`，源码的 `public/` 和普通站点的文件名不变。

Toy 包在入口加载 B 站官方 SDK。点击开启摄像头时，通过 `toy.requestCamera` 申请前置视频流，
退出游戏或关闭摄像头时调用 `toy.stopMedia`。开发环境和独立网站仍用浏览器原生接口。
不要将普通站点的 `dist/` 作为 Toy 包上传。可用 `npm run test:routes -- toy.spec.ts`
检查上传白名单、模拟跨域容器中的申请与释放、模型失败后重试；上传后还需在 B 站实测授权和视频画面。

封面和图标单独上传，分别为 `assets/toy/toy-cover.png`（1200×900）和
`assets/toy/toy-icon.png`（500×500）。
