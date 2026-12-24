interface ContainerState {
  safeArea?: { top: number; right: number; bottom: number; left: number };
}

interface ToySdk {
  requestCamera(options: { facingMode: 'user' }): Promise<MediaStream>;
  stopMedia(stream: MediaStream): Promise<void>;
  getContainerState(): Promise<ContainerState>;
  onContainerChange(listener: (state: ContainerState) => void): () => void;
}

declare global {
  interface Window { toy?: ToySdk }
}

const inToy = import.meta.env.BASE_URL === './' &&
  (window.self !== window.top || /(^|\.)bilibilitoy\.com$/.test(location.hostname));
const toyStreams = new WeakMap<MediaStream, ToySdk>();

export function watchSafeArea() {
  const sdk = inToy && window.toy;
  if (!sdk) return;
  const update = ({ safeArea }: ContainerState) => {
    if (!safeArea) return;
    for (const [edge, value] of Object.entries(safeArea)) {
      document.documentElement.style.setProperty(`--toy-${edge}`, `${value}px`);
    }
  };
  void sdk.getContainerState?.().then(update).catch(() => {});
  try { return sdk.onContainerChange?.(update); } catch { /* Web 预览不支持容器事件。 */ }
}

export async function openCamera(video: MediaTrackConstraints) {
  if (inToy) {
    const sdk = window.toy;
    if (!sdk?.requestCamera) throw new Error('Toy 摄像头组件未加载，请刷新重试。');
    // 必须在点击回调内申请，不能先等待模型或容器状态。
    const stream = await sdk.requestCamera({ facingMode: 'user' });
    toyStreams.set(stream, sdk);
    return stream;
  }
  if (!navigator.mediaDevices?.getUserMedia) throw new Error('请使用 HTTPS 或 localhost 访问摄像头。');
  return navigator.mediaDevices.getUserMedia({ audio: false, video });
}

export function releaseCamera(stream?: MediaStream | null) {
  if (!stream) return;
  const sdk = toyStreams.get(stream);
  const stopTracks = () => stream.getTracks().forEach(track => track.stop());
  if (sdk) {
    toyStreams.delete(stream);
    void sdk.stopMedia(stream).catch(stopTracks);
  } else stopTracks();
}

export class TrackingModelError extends Error {
  constructor(model: '手势' | '人脸' | '姿态', readonly cause: unknown) {
    super(`${model}模型加载失败，请重试。`);
  }
}

export function cameraErrorMessage(error: unknown, fallback: string) {
  if (error instanceof TrackingModelError) return error.message;
  const cause = error as { type?: string; name?: string; relayReason?: string } | null;
  if (cause?.type === 'user_denied' || cause?.relayReason === 'denied' || cause?.name === 'NotAllowedError') {
    return '请允许摄像头访问后重试。';
  }
  if (cause?.name === 'NotFoundError') return '未找到摄像头。';
  if (cause?.name === 'NotReadableError') return '摄像头被占用或不可用。';
  if (cause?.type === 'unsupported') return '当前环境不支持摄像头，请更新客户端或浏览器。';
  if (cause?.type === 'timeout') return '摄像头连接超时，请重试。';
  return error instanceof Error && /^(Toy 摄像头|请使用 HTTPS)/.test(error.message) ? error.message : fallback;
}
