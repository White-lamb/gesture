import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import enabledRoutes from './routes.config';
import { toolRoutes } from './build/tool-routes';

export default defineConfig({
  base: '/',
  cacheDir: 'node_modules/.vite-workbench',
  plugins: [react(), toolRoutes(enabledRoutes)],
  optimizeDeps: { include: ['react', 'react-dom', 'react-dom/client', 'react/jsx-runtime', 'react/jsx-dev-runtime', 'animejs', '@mediapipe/tasks-vision', 'three', 'three/addons/loaders/GLTFLoader.js'] },
});
