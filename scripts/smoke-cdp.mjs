#!/usr/bin/env node
/**
 * BoardGameHub Headless CDP Smoke & 2-Browser LAN Harness
 *
 * Usage:
 *   npm run smoke:cdp
 *   node scripts/smoke-cdp.mjs --games=hub,hegemony,puerto-rico
 *   node scripts/smoke-cdp.mjs --games=hub,battle-of-hoth --lan --screenshots=/tmp/bgh-smoke
 *   node scripts/smoke-cdp.mjs --url=http://localhost:5173 --games=hub
 *
 * Checks (at 1440×900):
 *  - Zero uncaught runtime errors / console.error logs
 *  - Zero nested interactive elements (`button button`, `[role=button] button`, etc.)
 *  - Zero broken <img> elements (`complete && naturalWidth > 0`)
 *  - Zero horizontal overflow (`scrollWidth <= innerWidth`)
 *  - (--lan) Cross-origin POST rejected (403), non-JSON Content-Type rejected (415),
 *    stale instanceId rejected (409), 2nd browser auto-joins room via URL, and CAS DELETE succeeds (200).
 */

import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

function parseArg(name, fallback) {
  const prefix = `--${name}=`;
  const hit = process.argv.find((a) => a.startsWith(prefix));
  return hit ? hit.slice(prefix.length) : fallback;
}

const requestedGames = parseArg('games', 'hub,puerto-rico,battle-of-hoth')
  .split(',')
  .map((g) => g.trim())
  .filter(Boolean);
const externalUrl = parseArg('url', '');
const screenshotDir = parseArg('screenshots', '');
const runLan = process.argv.includes('--lan') || !process.argv.includes('--no-lan');
const devPort = Number(parseArg('port', '5195'));
const cdpPort = Number(parseArg('cdp-port', '9395'));

const GAME_START_PATTERNS = {
  'puerto-rico': /Sail for San Juan/i,
  'battle-of-hoth': /Deploy & Begin Battle/i,
  hegemony: /Start Hegemony|Begin Match|Start Game/i,
  'toy-battle': /Start Battle|Deploy/i,
};

function findChromeBinary() {
  if (process.env.CHROME_PATH && fs.existsSync(process.env.CHROME_PATH)) {
    return process.env.CHROME_PATH;
  }
  const cacheDir = path.join(os.homedir(), '.cache', 'ms-playwright');
  if (fs.existsSync(cacheDir)) {
    for (const entry of fs.readdirSync(cacheDir).sort().reverse()) {
      const candidates = [
        path.join(cacheDir, entry, 'chrome-headless-shell-linux64', 'chrome-headless-shell'),
        path.join(cacheDir, entry, 'chrome-linux', 'chrome'),
      ];
      for (const c of candidates) {
        if (fs.existsSync(c)) return c;
      }
    }
  }
  for (const sys of ['/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/google-chrome']) {
    if (fs.existsSync(sys)) return sys;
  }
  throw new Error('Could not find Chromium binary. Set CHROME_PATH=/path/to/chromium.');
}

async function waitForHttp(url, attempts = 60, delayMs = 250) {
  for (let i = 0; i < attempts; i++) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, delayMs));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

async function withCdpPage(cdpBase, fn) {
  const target = await (await fetch(`${cdpBase}/json/new?about:blank`, { method: 'PUT' })).json();
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  let seq = 0;
  const pending = new Map();
  const errs = [];
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      pending.get(msg.id)(msg);
      pending.delete(msg.id);
    }
    if (msg.method === 'Runtime.exceptionThrown') {
      errs.push(msg.params.exceptionDetails?.exception?.description || msg.params.exceptionDetails?.text || 'exception');
    }
    if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
      errs.push(msg.params.args.map((a) => a.value || a.description || '').join(' '));
    }
  };
  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const id = ++seq;
      pending.set(id, resolve);
      ws.send(JSON.stringify({ id, method, params }));
      setTimeout(() => {
        if (pending.has(id)) {
          pending.delete(id);
          reject(new Error(`CDP timeout: ${method}`));
        }
      }, 15000);
    });
  await new Promise((resolve) => (ws.onopen = resolve));
  try {
    await send('Page.enable');
    await send('Runtime.enable');
    await send('Emulation.setDeviceMetricsOverride', {
      width: 1440,
      height: 900,
      deviceScaleFactor: 1,
      mobile: false,
    });
    const evalVal = async (expression) =>
      (await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }))
        .result?.result?.value;
    return await fn({ send, evalVal, errs });
  } finally {
    try {
      await fetch(`${cdpBase}/json/close/${target.id}`);
    } catch {
      // ignore
    }
    ws.close();
  }
}

async function main() {
  const chromeBin = findChromeBinary();
  let devProc = null;
  const baseUrl = externalUrl || `http://localhost:${devPort}`;
  if (!externalUrl) {
    devProc = spawn('npx', ['vite', '--port', String(devPort), '--strictPort'], {
      stdio: 'ignore',
      detached: true,
    });
  }
  const chromeProc = spawn(
    chromeBin,
    ['--headless', '--no-sandbox', '--disable-gpu', `--remote-debugging-port=${cdpPort}`, '--window-size=1440,900', 'about:blank'],
    { stdio: 'ignore', detached: true }
  );

  let cleaned = false;
  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    for (const proc of [chromeProc, devProc]) {
      if (!proc?.pid) continue;
      try {
        process.kill(-proc.pid, 'SIGTERM');
      } catch {
        try { proc.kill('SIGTERM'); } catch { /* ignore */ }
      }
    }
  };
  process.on('exit', cleanup);
  process.on('SIGINT', () => { cleanup(); process.exit(130); });

  const cdpBase = `http://localhost:${cdpPort}`;
  await waitForHttp(`${baseUrl}/`);
  await waitForHttp(`${cdpBase}/json/version`);

  if (screenshotDir) fs.mkdirSync(screenshotDir, { recursive: true });
  const results = [];
  let failed = false;

  for (const game of requestedGames) {
    const url = game === 'hub' ? `${baseUrl}/` : `${baseUrl}/?game=${encodeURIComponent(game)}`;
    const report = await withCdpPage(cdpBase, async ({ send, evalVal, errs }) => {
      await send('Page.navigate', { url });
      await new Promise((r) => setTimeout(r, 800));
      const startRe = GAME_START_PATTERNS[game];
      if (startRe) {
        for (let i = 0; i < 40; i++) {
          const found = await evalVal(
            `!!Array.from(document.querySelectorAll("button")).find(b => ${startRe}.test(b.textContent || ""))`
          );
          if (found) break;
          await new Promise((r) => setTimeout(r, 250));
        }
        await evalVal(
          `Array.from(document.querySelectorAll("button")).find(b => ${startRe}.test(b.textContent || ""))?.click()`
        );
        await new Promise((r) => setTimeout(r, 700));
        await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape' });
        await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape' });
        await new Promise((r) => setTimeout(r, 1000));
      } else {
        await new Promise((r) => setTimeout(r, 600));
      }
      const stats = await evalVal(`(() => {
        const nested = document.querySelectorAll("button button, [role=button] button, button [role=button], [role=button] [role=button]").length;
        const brokenImgs = Array.from(document.querySelectorAll("img")).filter(i => i.loading !== "lazy" && (!i.complete || i.naturalWidth === 0)).map(i => i.src);
        const overflowX = document.documentElement.scrollWidth > window.innerWidth;
        return { nested, brokenImgs, overflowX, scrollWidth: document.documentElement.scrollWidth, innerWidth: window.innerWidth };
      })()`);
      if (screenshotDir) {
        const shot = await send('Page.captureScreenshot', { format: 'png' });
        fs.writeFileSync(path.join(screenshotDir, `${game}.png`), Buffer.from(shot.result.data, 'base64'));
      }
      return { game, errs, ...stats };
    });
    const ok = report.errs.length === 0 && report.nested === 0 && report.brokenImgs.length === 0 && !report.overflowX;
    if (!ok) failed = true;
    results.push({ ok, ...report });
  }

  let lanReport = null;
  if (runLan) {
    const roomCode = `SMK${Math.floor(100 + Math.random() * 899)}`;
    const hostHdr = {
      Host: new URL(baseUrl).host,
      Origin: new URL(baseUrl).origin,
      'Content-Type': 'application/json',
    };
    const crossOrigin = (
      await fetch(`${baseUrl}/api/rooms/${roomCode}/lobby`, {
        method: 'POST',
        headers: { ...hostHdr, Origin: 'https://evil.example' },
        body: JSON.stringify({ action: 'create', clientId: 'x', name: 'Eve', gameType: 'toy-battle' }),
      })
    ).status;
    const wrongCt = (
      await fetch(`${baseUrl}/api/rooms/${roomCode}/lobby`, {
        method: 'POST',
        headers: { ...hostHdr, 'Content-Type': 'text/plain' },
        body: '{}',
      })
    ).status;
    const created = await (
      await fetch(`${baseUrl}/api/rooms/${roomCode}/lobby`, {
        method: 'POST',
        headers: hostHdr,
        body: JSON.stringify({ action: 'create', clientId: 'smoke-host', name: 'Host', gameType: 'toy-battle', maxPlayers: 2 }),
      })
    ).json();
    const staleInstance = (
      await fetch(`${baseUrl}/api/rooms/${roomCode}/lobby`, {
        method: 'POST',
        headers: hostHdr,
        body: JSON.stringify({ action: 'join', clientId: 'bad', name: 'Bad', instanceId: 'stale-id' }),
      })
    ).status;
    const browserJoined = await withCdpPage(cdpBase, async ({ send }) => {
      await send('Page.navigate', { url: `${baseUrl}/?game=toy-battle&room=${roomCode}` });
      for (let i = 0; i < 40; i++) {
        const room = await (await fetch(`${baseUrl}/api/rooms/${roomCode}`)).json();
        if (room.lobby?.members?.length >= 2) return room;
        await new Promise((r) => setTimeout(r, 250));
      }
      return await (await fetch(`${baseUrl}/api/rooms/${roomCode}`)).json();
    });
    await new Promise((r) => setTimeout(r, 600));
    const deleteCas = (
      await fetch(`${baseUrl}/api/rooms/${roomCode}`, {
        method: 'DELETE',
        headers: hostHdr,
        body: JSON.stringify({ instanceId: created.instanceId, baseVersion: browserJoined.version }),
      })
    ).status;
    const ok =
      crossOrigin === 403 &&
      wrongCt === 415 &&
      staleInstance === 409 &&
      (browserJoined.lobby?.members?.length ?? 0) >= 2 &&
      deleteCas === 200;
    if (!ok) failed = true;
    lanReport = { ok, roomCode, crossOrigin, wrongCt, staleInstance, memberCount: browserJoined.lobby?.members?.length ?? 0, deleteCas };
  }

  console.log(JSON.stringify({ ok: !failed, views: results, lan: lanReport }, null, 2));
  cleanup();
  process.exit(failed ? 1 : 0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
