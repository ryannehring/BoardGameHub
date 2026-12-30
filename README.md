# Board Game Hub

A modular, LAN-enabled tabletop board game arcade supporting **Solo**, **Local Pass-and-Play**, **AI Bot**, and **Real-Time LAN Multiplayer** (SSE room sync with pre-game lobbies and strict per-player seat control).

## Included Games

| Game | Players | Highlights |
| --- | --- | --- |
| **Dune: Imperium – Uprising** (`src/games/dune-imperium-uprising`) | 1–4 or 6 / vs AI / LAN | Painted Arrakis board, 8 asymmetric Leaders & Signet Rings, 22 worker-placement spaces, 12 Spy Observation Posts (Infiltrate & Gather Intel), Sandworms (2× Conflict rewards), destructible Shield Wall, CHOAM Contracts, Combat Cutscenes, AI & LAN 2–4P, plus the six-player team mode (Muad'Dib vs Shaddam, each with two Allies). The printed 1–4 player table is the default; the older table stays available for existing rooms |
| **Spirit Island** (`src/games/spirit-island`) | 1–4 Co-op | Nine playable spirits including Ocean's Hungry Grasp and Bringer of Dreams and Nightmares, Brandenburg-Prussia, England and Sweden levels 0–6, the four base scenarios, optional Branch & Claw tokens, Powers, Fear and Blight cards, four modular boards and animated land actions |
| **The Old King's Crown** (`src/games/old-kings-crown`) | 1–4 / vs AI / LAN | All 4 asymmetric Factions (Nobility, Uprising, Clans, Gathering), Sites of Power, HQs & 16 Tactics, 51 Base + 15 Wild Kingdom Cards, Great Road Bidding, 3 Regions / 6 Locations, 3 Councils, Solo AI & LAN 2–4P |
| **War of the Ring (2E)** (`src/games/war-of-the-ring`) | 1–2 / vs AI / LAN | All 105 Middle-earth regions, 8 Nations & Political Track, Action Dice & 3 Elven Rings, 96 Base 2E Event Cards, The Hunt & Mordor Track, Stronghold Sieges, Solo AI & LAN 2P |
| **Lost Ruins of Arnak** (`src/games/lost-ruins-of-arnak`) | 1–4 / Solo Rival / AI | Bird Temple and Snake Temple board sides, all 40 Items & 35 Artifacts, 16 Site tiles, 15 Guardians, 12 Assistants, official Solo Rival stack, AI bots, LAN 2–4P & Rulebook PDF |
| **Hegemony: Lead Your Class to Victory** (`src/games/hegemony`) | 2–4 / vs AI / LAN | Asymmetric Working Class, Middle Class, Capitalist Class & State socioeconomic simulation, Policies, Elections, Companies, Unions & Tactical AI |
| **Endeavor: Deep Sea** (`src/games/endeavor-deep-sea`) | 1–4 / Co-op / vs AI / LAN | Modular ocean zones, Crew specialists, Sonar diving, Research, Conservation & all 10 official Missions with their printed zones and Impact boards |
| **Pax Pamir (Second Edition)** (`src/games/pax-pamir`) | 1–5 / vs AI / LAN | Great Game coalition intrigue across Afghanistan, all 100 printed court cards, 12 events and 4 Dominance Check cards, woven cloth map, painted Bazaar market, Dominance Checks, optional official automated opponent Wakhan (1–2 players), AI & LAN multiplayer |
| **Eternal Decks** (`src/games/eternal-decks`) | 1–4 Co-op / LAN | Cooperative card placement: all six official stages A–F with + modes and Beginner–Pro setups, 23 printed Eternals, Gate Keeper, tasks and the Dragon, AI partners & LAN sync |
| **Rebirth** (`src/games/rebirth`) | 2–4 / vs AI / LAN | Reiner Knizia hex-tile territory placement across Scotland & Ireland, Cathedrals, Castles, Energy Farms & Mission scoring |
| **Puerto Rico** (`src/games/puerto-rico`) | 2–5 / vs AI / LAN | Classic role selection (Settler, Mayor, Builder, Craftsman, Trader, Captain, Prospector), Plantations, Buildings & Cargo Ships |
| **Wonderland's War** (`src/games/wonderlands-war`) | 2–5 / vs AI / LAN | Tea Party drafting & bag-building battles across Wonderland regions with asymmetric Faction Leaders, Quests & Wonderlandians |
| **Castles of Burgundy** (`src/games/castles-of-burgundy`) | 1–4 / vs AI | 5 37-hex estates, all 8 Buildings & 26 Knowledge tiles, optional Bonus Tiles, White Castles, Inns and Shields expansions, deluxe custom SVG hex pieces, interactive Icon Guide & Tile Inspector, LAN 2–4P / Local / AI |
| **Blood on the Clocktower** (`src/games/blood-on-the-clocktower`) | 5–20 / TV + Phones / vs AI | A town square with a clock on the TV and a secret phone per player (QR join). All three base-box scripts (Trouble Brewing, Bad Moon Rising, Sects & Violets) and 15 Travellers, the app or one of you as the Storyteller, a clock hand that counts every vote, step-by-step help for first-time players, computer players |
| **Tag Team** (`src/games/tag-team`) | 2P / vs AI | Official 12-Fighter / 120-card Base Set with official card art, hidden opponent Build! deck, click-to-enlarge cards & fighter boards, plus the optional Arthur's Legacy expansion (6 Fighters) |
| **Toy Battle** (`src/games/toy-battle`) | 2P / vs AI | 3 SVG terrains plus the La Croisette expansion board, 8 authentic toy troops (1–7 & ★), Medal Region capture, AI bot & LAN 2P |
| **Star Wars: Battle of Hoth** (`src/games/battle-of-hoth`) | 2P / vs AI | Two original scenarios with command cards, leaders, and hex movement. Play by LAN, pass-and-play, or against the AI. |
| **Star Wars: The Deckbuilding Game** (`src/games/star-wars-deckbuilding`) | 2P / vs AI | Official 90-card Galaxy Deck, 20 Bases, Balance of the Force track, Capital Ships, Bounty/Sabotage rewards, the Clone Wars Edition (Republic vs Separatists) and the Mandalorian faction pack, AI bot, Pass-and-Play & LAN 2P |
| **Drillers** (`src/games/drillers`) | 1–4 / Solo Bot | 6-floor subterranean mine, Future Sight card stands, multi-use Fuel/Action cards, Barriers, Drones, Solo MAYDAY Bot (1★–4★) & LAN 2–4P |
| **Brass: Birmingham** (`src/games/brass-birmingham`) | 2–4 / vs AI / LAN | Victorian West Midlands cartographic board, Canal & Rail Eras, 45 industry tiles across 6 tracks, dynamic Coal/Iron/Beer markets, Merchant Bonuses, tactical AI & LAN 2–4P |
| **Hansa Teutonica: Big Box** (`src/games/hansa-teutonica`) | 3–5 / vs AI / LAN | Illuminated medieval Northern Germany parchment map (3P & 4–5P boards), 27 Hanseatic cities, 3D wooden cubes & merchant discs, Writing Desk upgrades, 15 Big Box Bonus Markers, Coellen & East–West bonuses, tactical AI & LAN 3–5P |
| **Patchwork** (`src/games/patchwork`) | 2P / vs AI / LAN | Uwe Rosenberg's polyomino quilting duel with 33 stitched fabric patches, 54-space embroidered felt spiral Time Board, 5 special 1×1 leather patches, 7×7 bonus race, Casual/Master AI, the official Automa solo opponent (levels I–V) & LAN 2P |
| **The Lord of the Rings: Fate of the Fellowship** (`src/games/fate-of-the-fellowship`) | 1–4 Co-op / Solo / AI / LAN | Matt Leacock's cooperative Pandemic-system quest across 24 Middle-earth locations, 13 asymmetric heroes, 4+1 dual-character action economy, Dual-Banner Shadow deck, Barad-dûr Battle & Search dice cutscenes, cooperative AI & LAN rooms |
| **Cascadia** (`src/games/cascadia`) | 1–4 / Solo / vs AI / LAN | 85 real Workshop habitat tiles (25 keystones), 5 3-hex starters, all 20 A–D + Family + Intermediate wildlife scoring cards, Nature Tokens, Habitat Corridors, bots & phone layout |
| **Forest Shuffle** (`src/games/forest-shuffle`) | 2–5 / vs AI / LAN | Real Workshop Base (158) + Alpine (36) + Woodland Edge (36) + Collector's Caves cards, official Clearing board, 3-Winter end, exact Lua-ported scoring, bots & phone layout |
| **Everdell** (`src/games/everdell`) | 2–4 / vs AI / LAN | Official Workshop valley board, 128 cards (48 unique), 11 Forest Locations, 4 Basic & 16 Special Events, Occupied-Token free Critters, independent seasons, bots & phone layout |
| **Magical Athlete** (`src/games/magical-athlete`) | 2–6 / TV+iPad & Phones / vs AI | Original Base Game (36) + Second Wind (36) = 72 racers, 4 tracks (*Mild Mile*, *Wild Wilds*, *Twisty Twirl*, *Whirly World*), 13 Twist cards, Play from Any Phone or Computer (no TV needed) or Shared iPad/TV Board + QR Phone Controllers, 2P double-racer & tactical AI |
| **Feed the Kraken** (`src/games/feed-the-kraken`) | 5–11 / TV + Phones / vs AI | Hidden-role deduction aboard The Instabil: a painted sea chart on the TV and a secret phone per player (QR join), secret teams, gun mutinies revealed bag by bag, navigation drafting, Kraken rituals (Quick & Long Journeys), step-by-step help for first-time players, AI crew |
| **Foamhead Derby** (`src/games/foamhead-derby`) | 2–8 / TV + Phones / vs AI | An original party game: four foam mascots race while everyone bets on them, sneaks secret cards into the deck and takes turns flipping it. Hold a card on your phone for a drumroll on the TV, cheer from your seat, peek once a race. Three races, the last one counts double. Practice race in the lobby, first-time tips, computer players |

## Play over the internet

Run `npm run host:public` to host a temporary HTTPS table with a session passcode (store a persistent local passcode in gitignored `.host-passcode` or `~/.config/boardgamehub/host-passcode`, or set `HOST_PASSCODE`). For setup, invitations and shutdown, see [Hosting with Cloudflare](docs/HOSTING_CLOUDFLARE.md).

## Playing Together

Most games begin with the same page:

- **With friends:** tap **Open a room** and send the link or the four letters. Everybody plays on their own phone, tablet or laptop. The page also shows the open rooms of that game, for somebody who has come without the link.
- **TV and phones** (Battle of Hoth, Castles of Burgundy, Lost Ruins of Arnak, Magical Athlete, Rebirth, Spirit Island, Toy Battle and the three party games): open the page on the big screen and tap **This is the big screen**. Everybody scans the code there, and the first phone can start the match.
- **Against the computer**, **One device for all** or **Alone**, where a game has it: no room is needed. The match stays in this browser. It goes on at once after a reload, and on a later visit the first page offers **Go on with it**.

The **?** at the top of a game explains it on a few cards. Tips show up when something matters for the first time.

Moves in rooms are saved on the host. Whoever closes the page and opens the link again gets their seat back. When somebody has left, the computer can play for them, and a guest who comes late can take over from the computer.

The start page of the hub lists all rooms. A room that nobody is in can be deleted there. The server checks once more when you confirm: if anyone is online, the match has changed, or another room uses that code now, nothing is deleted.

Cutscenes close by themselves in every game. The time starts when the last die has landed: 2 seconds for a few words, up to 6.5 seconds for a longer text. To keep them up until you press Continue, turn off **Auto-close cutscenes** in the game menu. Cutscenes that make a game move when closed always wait.

In Spirit Island, select an adversary or enable Branch & Claw during setup. Branch & Claw adds its Minor and Major Powers, Fear cards, Blight cards and the Beasts, Disease, Strife and Wilds tokens. A Wilds token prevents the next Explore that would add an Explorer to its land. A Disease token prevents the next Build there. Open **Workshop collection** from setup or the table to browse the local card art, panels, models and six rulebooks. The collection includes reference material for expansions beyond the playable options.

## Project Structure

```text
├── public/assets/              # Game artwork served by the hub
├── server/
│   ├── lanSyncPlugin.ts        # Vite SSE + REST LAN room and lobby server
│   └── lanSyncPlugin.test.ts   # Room persistence and multiplayer regression tests
└── src/
    ├── App.tsx                 # Thin shell: reads GAME_REGISTRY & lazy-loads active game
    ├── main.tsx                # React entry point
    ├── styles/                 # Shared theme
    ├── hub/                    # Shared platform layer
    │   ├── types.ts            # GameModule & GameAppProps contracts
    │   ├── lanSync.ts          # REST + SSE LAN room client
    │   ├── useLanRoom.ts       # Reusable React hook for LAN lobbies & synced state
    │   ├── useRoomMoves.ts     # Applies player moves to the current saved board
    │   ├── roomMoves.test.ts
    │   ├── random.ts           # Shared shuffle helper
    │   ├── GameErrorBoundary.tsx
    │   ├── HomeScreen.css
    │   └── HomeScreen.tsx      # Arcade launcher, LAN room discovery and cleanup
    └── games/
        ├── registry.ts         # Single source of truth for all registered games
        ├── spirit-island/      # Self-contained Spirit Island module + engine + tests
        ├── lost-ruins-of-arnak/ # Lost Ruins of Arnak module + engine + Solo Rival + AI + tests
        ├── castles-of-burgundy/ # Castles of Burgundy module + engine + tests
        ├── tag-team/           # Self-contained Tag Team module + engine + tests
        ├── toy-battle/         # Self-contained Toy Battle module + engine + tests
        ├── battle-of-hoth/     # Battle of Hoth module + engine + tests
        ├── star-wars-deckbuilding/ # Star Wars: The Deckbuilding Game module + engine + AI + tests
        └── drillers/               # Drillers (CGE) module + engine + MAYDAY solo bot + tests
```

## Adding or Upgrading a Board Game

See **[`tool.md`](./tool.md)** (also auto-discovered as an agent workspace skill at [`.agents/skills/boardgame-hub-design/SKILL.md`](./.agents/skills/boardgame-hub-design/SKILL.md)) for the full design philosophy, flagship blueprints (Spirit Island, Lost Ruins of Arnak, Castles of Burgundy, Battle of Hoth), shared Hub primitives (`GameMenu`, `CardHandFan`, `RollingDie`, `useLanRoom`, `SeedControls`), WebP asset pipeline, and verification checklist.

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
npm test           # Run game engine and LAN room tests (Vitest)
```
