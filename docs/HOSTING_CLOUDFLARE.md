# Host a private game over a public link

Use a [Cloudflare Quick Tunnel](https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/) to invite trusted players outside your Wi-Fi network. Only the host needs the software below. Players need a browser and an internet connection. No NetBird, VPN, router port forwarding or Cloudflare account is required.

## Start the table

1. Use Bash and Node.js 22.18 or newer. Run `npm ci` after cloning the repository.
2. Install [cloudflared](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/) in `~/.local/bin/cloudflared` or on your PATH. You can also set `CLOUDFLARED_BIN` to the executable's full path.
3. From the repository root, run `npm run host:public`. The launcher builds the app if needed, binds to `127.0.0.1:4173` and waits for Cloudflare to connect. If the port is occupied, try `PORT=4174 npm run host:public`.
4. Open the printed HTTPS address and enter the table passcode. The host can also open `http://127.0.0.1:4173` on this computer. Keep the host awake and the launcher running. To reuse a fixed passcode across launches without committing it to Git, put it on the first line of `.host-passcode` in the repository root (gitignored) or `~/.config/boardgamehub/host-passcode`, or pass `HOST_PASSCODE=...`.

## Invite a player

Choose the game's multiplayer setup, which may still be labeled **LAN**, and create a room. Open **Menu** and copy the room link. For a TV game, launch a TV room and have players scan the QR or use **Copy Phone Link**. Share the table passcode separately. The public URL appears on the home screen. Invitations from this host use the same HTTPS address even when you play on localhost.

To check off-network access, turn off Wi-Fi and VPN on a phone, open the invite over cellular and enter the passcode. The browser should return to the same game and room. Check that the host sees the new player, then make a move and confirm both screens update.

## Stop and restart

Press **Ctrl+C** in the launcher's terminal to close the tunnel and stop the server. Each launch creates a new address (and a new random passcode unless `.host-passcode`, `~/.config/boardgamehub/host-passcode`, or `HOST_PASSCODE` is set). Old session cookies stop working. Send new invitations after restarting.

Public games are saved separately in `.public-rooms.json`. Ordinary LAN games remain in `.lan-rooms.json`. Both files stay out of Git. Previously saved public games appear on the next public launch, so remove any unwanted offline rooms from the hub before sharing with a different group.

## What the passcode protects

The passcode grants access to **every public room on this host**. Share it only with people you trust. Players receive shared game state, including data hidden by the game's interface. The passcode does not authenticate individual seats or prevent cheating. Anyone at the table can delete offline rooms.

The launcher tunnels only the standalone server. It serves built assets and the room API behind a session cookie. Avoid exposing the Vite development server. The launcher supplies `HOST_PASSCODE` and a private `PUBLIC_URL_FILE` to the server. A manual reverse proxy setup can instead supply a fixed HTTPS origin in `PUBLIC_URL`. Preserve the public Host header and forward the HTTPS scheme via `Cf-Visitor` or `X-Forwarded-Proto`. The app waits for the public address before serving a page and returns no LAN addresses from `/api/network-info` in public mode.

## Troubleshooting

- **Link unavailable** — Quick Tunnel URLs are temporary. Check that the host is awake, the launcher is still running, and you have the latest link. Allow a moment for a new hostname to resolve.
- **Login keeps returning** — Use the HTTPS link, enable cookies for the site and enter the latest table passcode. The shorter room code selects the game after login. After repeated failed logins, wait a minute before retrying.
- **Room updates** — Quick Tunnels do not support server-sent events. Public browsers check for a new revision every 1.5 seconds and retry after network failures. A disconnected player may count as online for about 12 seconds. Normal LAN sessions continue to use event streams.
- **Invite points to localhost** — Check that you're using the public launcher’s port or HTTPS link. A separately running `npm run dev` instance has its own LAN rooms.
