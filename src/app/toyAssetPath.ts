// Toy 保留二进制数据和 JSON，但会过滤原始模型后缀。构建和运行时共用同一映射。
export function toyAssetPath(path: string) {
  return path.replace(/\.(task|tflite)$/i, '.bin').replace(/\.gltf$/i, '.json');
}
