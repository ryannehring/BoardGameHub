import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { lanSyncPlugin } from './server/lanSyncPlugin';

export default defineConfig({
  plugins: [react(), lanSyncPlugin()],
  css: {
    postcss: {
      plugins: [{
        // A phone keeps a button in its :hover look after a tap, and that reads as chosen or switched off.
        // So every :hover rule in every stylesheet is for a mouse only.
        postcssPlugin: 'hover-needs-a-mouse',
        Rule(rule, { AtRule }) {
          const hover = rule.selectors.filter((s) => s.includes(':hover'));
          if (!hover.length || (rule.parent?.type === 'atrule' && 'params' in rule.parent && /hover: *hover/.test(String(rule.parent.params)))) return;
          const rest = rule.selectors.filter((s) => !hover.includes(s));
          rule.after(new AtRule({ name: 'media', params: '(hover: hover)', nodes: [rule.clone({ selectors: hover })] }));
          if (rest.length) rule.selectors = rest;
          else rule.remove();
        },
      }],
    },
  },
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
