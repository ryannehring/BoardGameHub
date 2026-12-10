#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const GAMES_DIR = path.join(ROOT, 'src', 'games');

function readAllCode(dir) {
  let combined = '';
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      combined += readAllCode(full);
    } else if (/\.(ts|tsx|css)$/.test(entry.name) && !entry.name.endsWith('.test.ts') && !entry.name.endsWith('.test.tsx')) {
      combined += '\n' + fs.readFileSync(full, 'utf8');
    }
  }
  return combined;
}

const gameIds = fs
  .readdirSync(GAMES_DIR, { withFileTypes: true })
  .filter((e) => e.isDirectory())
  .map((e) => e.name)
  .sort();

const rows = [];
const totals = {
  games: gameIds.length,
  cutsceneToggle: 0,
  cutsceneModalWithPeek: 0,
  hotkeysGuide: 0,
  inputGuard: 0,
  gameMenu: 0,
  darkPlaymat: 0,
};

for (const id of gameIds) {
  const src = readAllCode(path.join(GAMES_DIR, id));
  const cutsceneToggle = /useCutscenesPreference\s*\(/.test(src);
  const cutsceneModalWithPeek =
    /(CombatCutsceneModal|SwdbCombatCutsceneModal|LandClashCutsceneModal|WotrBattleModal|Peek Board)/.test(src);
  const hotkeysGuide =
    /(HotkeysGuideModal|SwdbHotkeysModal|Keyboard Hotkeys|Keyboard Shortcuts)/.test(src);
  const inputGuard = /(isTypingInInput|contenteditable|isContentEditable)/.test(src);
  const gameMenu = /(<GameMenu|SteamFlowBar)/.test(src);
  const darkPlaymat = /(bg-tabletop\.webp|bg-celtic-sea\.webp|arena-bg\.webp|tabletopBg)/.test(src);

  if (cutsceneToggle) totals.cutsceneToggle += 1;
  if (cutsceneModalWithPeek) totals.cutsceneModalWithPeek += 1;
  if (hotkeysGuide) totals.hotkeysGuide += 1;
  if (inputGuard) totals.inputGuard += 1;
  if (gameMenu) totals.gameMenu += 1;
  if (darkPlaymat) totals.darkPlaymat += 1;

  const compliant = cutsceneToggle && cutsceneModalWithPeek && hotkeysGuide && inputGuard && gameMenu && darkPlaymat;
  rows.push({
    game: id,
    compliant,
    cutsceneToggle,
    cutsceneModalWithPeek,
    hotkeysGuide,
    inputGuard,
    gameMenu,
    darkPlaymat,
  });
}

if (process.argv.includes('--json')) {
  console.log(JSON.stringify({ totals, rows }, null, 2));
} else {
  const yn = (v) => (v ? '✅' : '❌');
  console.log('# BoardGameHub 17-Game Cutscene, Hotkey & Playmat Compliance Report\n');
  console.log('| Game | Full | Toggle | Cutscene+Peek | Hotkeys (`?`) | Input Guard | Menu | Playmat |');
  console.log('| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |');
  for (const r of rows) {
    console.log(
      `| \`${r.game}\` | ${yn(r.compliant)} | ${yn(r.cutsceneToggle)} | ${yn(r.cutsceneModalWithPeek)} | ${yn(r.hotkeysGuide)} | ${yn(r.inputGuard)} | ${yn(r.gameMenu)} | ${yn(r.darkPlaymat)} |`
    );
  }
  const fullCount = rows.filter((r) => r.compliant).length;
  console.log(
    `\nSummary: ${fullCount}/${totals.games} fully compliant | Toggle: ${totals.cutsceneToggle}/${totals.games} | Cutscene+Peek: ${totals.cutsceneModalWithPeek}/${totals.games} | Hotkeys: ${totals.hotkeysGuide}/${totals.games} | Playmat: ${totals.darkPlaymat}/${totals.games}`
  );
}
