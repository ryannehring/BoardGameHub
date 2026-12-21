#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

port=${PORT:-4173}
if [[ ! $port =~ ^[1-9][0-9]{0,4}$ ]] || (( port > 65535 )); then
  echo "PORT must be a number between 1 and 65535." >&2
  exit 1
fi

cloudflared=${CLOUDFLARED_BIN:-"$HOME/.local/bin/cloudflared"}
if [[ -z ${CLOUDFLARED_BIN:-} && ! -x $cloudflared ]]; then
  cloudflared=cloudflared
fi
if ! command -v "$cloudflared" >/dev/null; then
  echo "Install cloudflared in ~/.local/bin or on PATH, or set CLOUDFLARED_BIN." >&2
  exit 1
fi

if [[ ! -f dist/index.html ]] ||
   [[ -n $(find src public index.html vite.config.ts tsconfig.json package*.json -newer dist/index.html -print -quit) ]]; then
  npm run build
fi

umask 077
session=$(mktemp -d "${TMPDIR:-/tmp}/boardgamehub.XXXXXXXX")
server_pid=''
tunnel_pid=''
cleanup() {
  if [[ -n $tunnel_pid ]]; then kill "$tunnel_pid" 2>/dev/null || true; fi
  if [[ -n $server_pid ]]; then kill "$server_pid" 2>/dev/null || true; fi
  wait || true
  rm -rf -- "$session"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
trap 'exit 129' HUP

fail() {
  echo "$1" >&2
  tail -n 12 "$session"/*.log >&2
  exit 1
}

passcode_file=''
if [[ -z ${HOST_PASSCODE:-} ]]; then
  for candidate in .host-passcode "${XDG_CONFIG_HOME:-$HOME/.config}/boardgamehub/host-passcode"; do
    if [[ -f $candidate ]]; then
      passcode_file=$candidate
      break
    fi
  done
fi
if [[ -n ${HOST_PASSCODE:-} ]]; then
  passcode=$HOST_PASSCODE
elif [[ -n $passcode_file ]]; then
  IFS= read -r passcode <"$passcode_file" || true
  passcode=${passcode%$'\r'}
else
  passcode=$(node -e 'console.log(require("node:crypto").randomBytes(6).toString("hex"))')
fi
if [[ -z ${passcode// /} ]]; then
  echo "Table passcode must not be empty." >&2
  exit 1
fi
PORT="$port" HOST_PASSCODE="$passcode" PUBLIC_URL='' PUBLIC_URL_FILE="$session/url" \
  node --experimental-strip-types server/hostServer.ts >"$session/server.log" 2>&1 &
server_pid=$!

check_host() {
  kill -0 "$server_pid" 2>/dev/null || fail "BoardGameHub stopped."
  if [[ -n $tunnel_pid ]]; then
    kill -0 "$tunnel_pid" 2>/dev/null || fail "Cloudflare Tunnel stopped."
  fi
}

# Check this child's successful bind. A TCP probe could match an unrelated service.
deadline=$((SECONDS + 15))
until grep -q 'BoardGameHub listening' "$session/server.log"; do
  check_host
  (( SECONDS < deadline )) || fail "BoardGameHub did not start."
  sleep 0.1
done
check_host

echo "Connecting a Cloudflare Quick Tunnel to BoardGameHub on port $port…"
# Ignore existing named tunnel settings and keep diagnostics on loopback.
printf '{}\n' >"$session/cloudflared.yml"
env -i HOME="$session" PATH="$PATH" "$cloudflared" tunnel \
  --config "$session/cloudflared.yml" --no-autoupdate --protocol "${CLOUDFLARED_PROTOCOL:-http2}" \
  --metrics 127.0.0.1:0 --grace-period 3s --url "http://127.0.0.1:$port" >"$session/tunnel.log" 2>&1 &
tunnel_pid=$!

deadline=$((SECONDS + 90))
until grep -q 'Registered tunnel connection' "$session/tunnel.log"; do
  check_host
  (( SECONDS < deadline )) || fail "Tunnel did not connect."
  sleep 0.25
done
check_host
url=$(grep -m1 -Eo 'https://[a-z0-9-]+\.trycloudflare\.com' "$session/tunnel.log") || fail "No Quick Tunnel URL found."
printf '%s\n' "$url" >"$session/url"
printf '\nPublic URL: %s\nTable passcode: %s\nKeep this terminal open. Press Ctrl+C to stop sharing.\n' "$url" "$passcode"

wait -n "$server_pid" "$tunnel_pid" || true
fail "The host or tunnel stopped unexpectedly."
