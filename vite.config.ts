import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import pkg from './package.json' with { type: 'json' };

// GitHub Pages는 /<저장소이름>/ 아래에서 열려서 워크플로가 PAGES_BASE로 경로를 넘겨요. 토스 빌드는 기본값 '/'.
export default defineConfig({
  base: process.env.PAGES_BASE || '/',
  plugins: [react()],
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  build: { outDir: 'dist', target: 'es2019' },
  test: { environment: 'node' },
});
