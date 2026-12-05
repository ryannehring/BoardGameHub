# Board Game Hub

A modular, LAN-enabled tabletop board game arcade supporting **Solo**, **Local Pass-and-Play**, **AI Bot**, and **Real-Time LAN Multiplayer** (SSE room sync with pre-game lobbies and strict per-player seat control).

## Included Games

| Game | Players | Highlights |
| --- | --- | --- |
| **Spirit Island** (`src/games/spirit-island`) | 1–4 Co-op | 6 official Basegame Spirits, all 36 Minor / 22 Major / 15 Fear / 2 Blighted Island cards with official SICK artwork & click-to-enlarge viewer, modular boards A–D |
| **Tag Team** (`src/games/tag-team`) | 2P / vs AI | Official 12-Fighter / 120-card Base Set with official card art, hidden opponent Build! deck, click-to-enlarge cards & fighter boards |
| **Toy Battle** (`src/games/toy-battle`) | 2P / vs AI | 3 SVG terrains, 8 authentic toy troops (1–7 & ★), Medal Region capture, AI bot & LAN 2P |

## Project Structure

```text
├── server/
│   └── lanSyncPlugin.ts        # Game-agnostic Vite SSE + REST LAN room & lobby server
└── src/
    ├── App.tsx                 # Thin shell: reads GAME_REGISTRY & lazy-loads active game
    ├── hub/                    # Shared platform layer (100% game-agnostic)
    │   ├── types.ts            # GameModule & GameAppProps contracts
    │   ├── lanSync.ts          # REST + SSE LAN room client
    │   ├── useLanRoom.ts       # Reusable React hook for LAN lobbies & synced state
    │   ├── GameErrorBoundary.tsx
    │   └── HomeScreen.tsx      # Registry-driven arcade launcher + live LAN rooms list
    └── games/
        ├── registry.ts         # Single source of truth for all registered games
        ├── spirit-island/      # Self-contained Spirit Island module + engine + tests
        ├── tag-team/           # Self-contained Tag Team module + engine + tests
        └── toy-battle/         # Self-contained Toy Battle module + engine + tests
```

## Adding a New Board Game

1. **Create a game folder** at `src/games/<your-game>/`:
   - Put your rules engine, types, tests, and `<YourGame>App.tsx` (accepting `GameAppProps`: `{ initialRoomCode, onBackHome }`) inside the folder.
   - Use `useLanRoom` from `../../hub/useLanRoom` for instant LAN multiplayer lobbies, SSE sync, and seat ownership (with extensible `settings` and per-player `meta` / `uniqueMetaKey` — no server edits needed!).
   - Export a `GameModule` descriptor from `src/games/<your-game>/index.ts` using `React.lazy(...)` so your game is automatically code-split.
2. **Register it** in `src/games/registry.ts` by adding your module to `GAME_REGISTRY`.

The Home Screen card, `?game=<id>&room=<code>` deep-linking, live LAN room discovery, error boundary, and Vite bundle splitting all wire up automatically.

## Commands

```bash
npm install
npm run dev        # Starts dev server + LAN sync on http://0.0.0.0:5173
npm run build      # TypeScript check + production build
npm test           # Run all game engine unit tests (Vitest)
```
