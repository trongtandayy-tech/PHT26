import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';

const r = (p: string) => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      '@': r('./'),
      // `server-only` ném lỗi khi import ngoài môi trường server của Next; trong test thay bằng module rỗng
      'server-only': r('./__tests__/stubs/server-only.ts'),
    },
  },
  // tsconfig dùng `jsx: preserve` cho Next; khi chạy test cần biên dịch JSX thật
  oxc: { jsx: { runtime: 'automatic' } }, // Vite 8 (rolldown/oxc) — bản dùng esbuild: esbuild: { jsx: 'automatic' }
  test: { environment: 'node' },
});
