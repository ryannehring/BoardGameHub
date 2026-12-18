import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { lanSyncPlugin } from './server/lanSyncPlugin';

export default defineConfig({
  plugins: [react(), lanSyncPlugin()],
  server: {
    host: '0.0.0.0',
    port: 5173,
    // Keep Vite 6's default exclusions and protect room saves and atomic writes.
    fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '.{public,lan}-rooms.json*'] },
  },
});
