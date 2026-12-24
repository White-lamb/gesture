import { toyAssetPath } from './toyAssetPath';

const baseUrl = import.meta.env?.BASE_URL ?? '/';
const publicAssetsRoot = baseUrl === './'
  ? new URL('./_public/', document.baseURI).href
  : `${baseUrl.replace(/\/?$/, '/')}${import.meta.env?.DEV ? '' : '_public/'}`;

export function publicAsset(path: string) {
  const relativePath = path.replace(/^\/+/, '');
  return publicAssetsRoot + (baseUrl === './' ? toyAssetPath(relativePath) : relativePath);
}
