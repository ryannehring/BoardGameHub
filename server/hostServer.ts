import { randomBytes, timingSafeEqual } from 'node:crypto';
import { createReadStream, readFileSync, realpathSync } from 'node:fs';
import { readFile, realpath, stat } from 'node:fs/promises';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import { constants, gzip } from 'node:zlib';
import { createRoomSyncMiddleware } from './lanSyncPlugin.ts';

interface HostOptions {
  passcode: string;
  publicUrl?: string;
  publicUrlFile?: string;
  dist?: string;
  saveFile?: string;
}

const types = new Map(Object.entries({
  '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml',
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.pdf': 'application/pdf',
  '.woff2': 'font/woff2', '.mp3': 'audio/mpeg',
}));

function httpsOrigin(value: string): string {
  const url = new URL(value);
  if (!/^https:\/\/[a-z0-9.-]+(:\d+)?$/i.test(url.origin) || url.href !== url.origin + '/') {
    throw new Error('PUBLIC_URL must be an HTTPS origin without a path or credentials.');
  }
  return url.origin;
}

function isHttps(req: IncomingMessage): boolean {
  if (req.headers['x-forwarded-proto'] === 'https') return true;
  try {
    return JSON.parse(String(req.headers['cf-visitor'])).scheme === 'https';
  } catch {
    return false;
  }
}

// The Home Screen icon and app name load without cookies, so they are the only public files.
const appFiles = new Set(['manifest.json', 'icon-180.png', 'icon-192.png', 'icon-512.png']
  .map((name) => '/assets/app/' + name));

function reply(res: ServerResponse, status: number, body: string, type = 'text/plain') {
  res.writeHead(status, { 'Content-Type': type + '; charset=utf-8' });
  res.end(body);
}

function loginPage(message = ''): string {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="theme-color" content="#0d171c">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="Board Games">
<meta name="apple-mobile-web-app-status-bar-style" content="black">
<link rel="manifest" href="/assets/app/manifest.json">
<link rel="apple-touch-icon" href="/assets/app/icon-180.png">
<title>Join the table · BoardGameHub</title><style>
*{box-sizing:border-box}body{margin:0;min-height:100svh;display:grid;place-items:center;
background:#0d171c radial-gradient(ellipse at top,#24423e,#0d171c 75%);color:#f7efdb;font:1rem/1.5 system-ui}
main{width:min(90vw,25rem);padding:2rem;border:1px solid #46625e;border-radius:1rem;background:#122526}
h1{font:2rem Georgia,serif;margin:1rem 0 .5rem}strong{color:#eac789;letter-spacing:.07em}
input,button{width:100%;border-radius:.5rem;font:inherit;padding:.7rem;margin-top:.5rem}
input{border:1px solid #71908a;background:#081718;color:white}button{background:#f0ce92;
border:0;cursor:pointer;color:#151a19;font-weight:bold;margin-top:1rem}p{margin:0 0 1.5rem;color:#cdd9d3}
p[role]{margin:.8rem 0 0;color:#ffb6a5}
</style></head><body><main><strong>BoardGameHub</strong><h1>Join the table</h1>
<p>Whoever invited you knows the passcode. If you were already playing, your seat is still yours.</p>
<form method="post"><label>Table passcode<input type="password" name="passcode" required
maxlength="128" autocomplete="current-password" autocapitalize="none" spellcheck="false"></label>
${message ? `<p role="alert">${message}</p>` : ''}<button>Join table</button></form></main></body></html>`;
}

// One table credential, fresh random cookie on every server start. Neither is
// included in the invite URL. Limit attempts even before issuing a cookie.
function createLogin(passcode: string) {
  const expected = Buffer.from(passcode);
  // Cookies on loopback can also reach other local ports. Keep the public
  // credential independent from the one used by the host on localhost.
  // A Home Screen app forgets session cookies when it closes, so keep the login for 30 days.
  // A server restart still signs everyone out, because the cookie value changes.
  const publicCookie = '__Host-bgh_session=' + randomBytes(32).toString('hex');
  const localCookie = 'bgh_session=' + randomBytes(32).toString('hex');
  const attempts = new Map<string, number>();
  const reset = setInterval(() => attempts.clear(), 60_000);
  reset.unref();

  async function login(req: IncomingMessage, res: ServerResponse, url: URL, secure: boolean) {
    const ip = String(req.headers['cf-connecting-ip'] ?? req.socket.remoteAddress);
    const count = attempts.get(ip) ?? 0;
    if (count >= 10 || attempts.size >= 1024) {
      res.setHeader('Retry-After', '60');
      return reply(res, 429, loginPage('Too many attempts. Try again in one minute.'), 'text/html');
    }
    attempts.set(ip, count + 1);
    if (req.headers['content-type']?.split(';')[0] !== 'application/x-www-form-urlencoded') {
      return reply(res, 415, 'Use the table login form.');
    }
    let body = '';
    for await (const chunk of req) {
      body += chunk;
      if (body.length > 2048) return reply(res, 413, 'Form too large.');
    }
    const supplied = Buffer.from(new URLSearchParams(body).get('passcode') ?? '');
    if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) {
      return reply(res, 401, loginPage('That is not the passcode. Please try again.'), 'text/html');
    }
    attempts.delete(ip);
    const cookie = secure ? publicCookie : localCookie;
    res.writeHead(303, {
      'Set-Cookie': cookie + '; Path=/; Max-Age=2592000; HttpOnly; SameSite=Lax' + (secure ? '; Secure' : ''),
      Location: '/' + url.search,
    });
    res.end();
  }

  return {
    login,
    authenticated: (req: IncomingMessage, secure: boolean) => {
      return req.headers.cookie?.split(/;\s*/).includes(secure ? publicCookie : localCookie);
    },
    close: () => clearInterval(reset),
  };
}

const zip = promisify(gzip);
const compressible = new Set(['.js', '.css', '.json', '.svg']);
/** Vite puts a content hash in these names, so a changed file gets a new address. */
const hashedName = /^\/assets\/[^/]+-[\w-]{8}\.(js|css)$/;
/** Home upload speed is the slow part when a table joins at once, so text goes out compressed. */
const zipped = new Map<string, Promise<Buffer>>();

async function serveAsset(req: IncomingMessage, res: ServerResponse, dist: string, pathname: string) {
  try {
    const file = await realpath(path.join(dist, decodeURIComponent(pathname)));
    const type = types.get(path.extname(file));
    const inside = ['assets', 'fonts'].some((folder) => file.startsWith(path.join(dist, folder) + path.sep));
    const info = type && inside ? await stat(file) : null;
    if (type && info?.isFile()) {
      const tag = `W/"${info.size.toString(36)}-${Math.round(info.mtimeMs).toString(36)}"`;
      res.setHeader('ETag', tag);
      res.setHeader('Cache-Control', hashedName.test(pathname)
        ? 'private, max-age=31536000, immutable'
        : 'private, max-age=86400, stale-while-revalidate=604800');
      if (req.headers['if-none-match']?.split(/,\s*/).includes(tag)) {
        res.writeHead(304).end();
        return;
      }
      res.setHeader('Content-Type', type);
      if (compressible.has(path.extname(file))) {
        res.setHeader('Vary', 'Accept-Encoding');
        if (/\bgzip\b/.test(String(req.headers['accept-encoding']))) {
          const key = file + tag;
          let body = zipped.get(key);
          if (!body) {
            body = readFile(file).then((data) => zip(data, { level: constants.Z_BEST_COMPRESSION }));
            zipped.set(key, body);
            body.catch(() => zipped.delete(key));
          }
          const data = await body;
          res.setHeader('Content-Encoding', 'gzip');
          res.setHeader('Content-Length', data.length);
          res.end(data);
          return;
        }
      }
      createReadStream(file).on('error', () => res.destroy()).pipe(res);
      return;
    }
  } catch {
    // Missing file or invalid encoding. Do not disclose filesystem paths.
  }
  reply(res, 404, 'Asset not found.');
}

export function createHostServer(options: HostOptions) {
  if (!options.passcode?.trim() || options.passcode.length > 128) {
    throw new Error('Set HOST_PASSCODE to a nonempty table passcode (up to 128 characters).');
  }
  const dist = realpathSync(options.dist ?? 'dist');
  const indexPath = path.join(dist, 'index.html');
  readFileSync(indexPath, 'utf8');
  let origin = options.publicUrl ? httpsOrigin(options.publicUrl) : null;
  const publicMode = Boolean(origin || options.publicUrlFile);
  const auth = createLogin(options.passcode);
  const sync = createRoomSyncMiddleware({
    saveFile: options.saveFile ?? (publicMode ? '.public-rooms.json' : '.lan-rooms.json'),
    publicUrl: publicMode ? () => origin : undefined,
  });

  async function handle(req: IncomingMessage, res: ServerResponse) {
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'same-origin');
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    res.setHeader('Content-Security-Policy', "default-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: blob: https://sick.oberien.de; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; object-src 'none'");

    if (!origin && options.publicUrlFile) {
      try {
        origin = httpsOrigin(readFileSync(options.publicUrlFile, 'utf8').trim());
      } catch {
        return reply(res, 503, 'Waiting for the public address. Refresh in a moment.');
      }
    }
    const host = req.headers.host;
    const local = /^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(host ?? '');
    const secure = isHttps(req);
    if (!local && (!origin || origin !== 'https://' + host)) {
      return reply(res, 421, 'Unknown host.');
    }
    if (!req.url?.startsWith('/') || /^\/[\\/]/.test(req.url)) return reply(res, 400, 'Invalid path.');
    const url = new URL(req.url, 'http://localhost');
    if (!local && !secure) {
      if (req.method !== 'GET') return reply(res, 403, 'Use HTTPS.');
      res.writeHead(308, { Location: origin + url.pathname + url.search });
      return res.end();
    }
    const read = req.method === 'GET' || req.method === 'HEAD';
    if (!read && req.headers.origin && req.headers.origin !== (secure ? 'https://' : 'http://') + host) {
      return reply(res, 403, 'Cross-origin requests are not allowed.');
    }
    if (url.pathname === '/favicon.ico') return res.writeHead(204).end();
    if (url.pathname === '/' && req.method === 'POST') return auth.login(req, res, url, secure);
    if (read && appFiles.has(url.pathname)) return serveAsset(req, res, dist, url.pathname);
    if (!auth.authenticated(req, secure)) {
      if (url.pathname === '/' && read) return reply(res, 200, loginPage(), 'text/html');
      return reply(res, 401, '{"error":"Enter the table passcode."}', 'application/json');
    }
    if (url.pathname.startsWith('/api/')) {
      return sync.middleware(req, res, () => reply(res, 404, 'Unknown endpoint.'));
    }
    if (!read) return reply(res, 405, 'Method not allowed.');
    if (url.pathname === '/' || url.pathname === '/index.html') {
      const index = await readFile(indexPath, 'utf8');
      const html = origin
        ? index.replace('<head>', `<head><meta name="bgh-public-url" content="${origin}">`)
        : index;
      return reply(res, 200, html, 'text/html');
    }
    if (/^\/(assets|fonts)\//.test(url.pathname)) return serveAsset(req, res, dist, url.pathname);
    reply(res, 404, 'Not found.');
  }

  const server = createServer({ requestTimeout: 30_000 }, (req, res) => {
    handle(req, res).catch(() => {
      if (!res.headersSent) reply(res, 500, 'Request failed.');
      else res.destroy();
    });
  });
  server.once('close', () => { auth.close(); sync.close(); });
  return server;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const server = createHostServer({
    passcode: process.env.HOST_PASSCODE ?? '',
    publicUrl: process.env.PUBLIC_URL,
    publicUrlFile: process.env.PUBLIC_URL_FILE,
  });
  const port = Number(process.env.PORT ?? 4173);
  server.listen(port, '127.0.0.1', () => console.log(`BoardGameHub listening on http://127.0.0.1:${port}`));
  function stop() {
    server.close();
    server.closeAllConnections();
  }
  process.once('SIGTERM', stop);
  process.once('SIGINT', stop);
}
