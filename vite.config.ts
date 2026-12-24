import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { lanSyncPlugin } from './server/lanSyncPlugin';

export default defineConfig({
  plugins: [react(), lanSyncPlugin()],
  test: {
    // Full-game AI-vs-AI simulations legitimately exceed Vitest's 5s default
    // under parallel load; they pass in isolation. Give them headroom so the
    // full suite gate reflects real failures, not scheduling noise.
    testTimeout: 30000,
    hookTimeout: 30000,
    setupFiles: ['./vitest.setup.ts'],
  },
  server: {
    host: '0.0.0.0',
    port: 5173,
    // Keep Vite 6's default exclusions and protect room saves and atomic writes.
    fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '.{public,lan}-rooms.json*'] },
  },
});
