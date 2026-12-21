#!/usr/bin/env node
/**
 * BoardGameHub Asset Wiring & Sizing Audit
 *
 * Usage:
 *   node .agents/skills/boardgame-hub-assets/scripts/audit-assets.mjs
 *   node .agents/skills/boardgame-hub-assets/scripts/audit-assets.mjs --orphans
 *
 * Checks:
 *  1. Every literal /assets/... reference in src/ resolves to an existing file in public/.
 *  2. Every game registered in src/games/*\/index.ts defines an existing coverImage.
 *  3. Cutout/sprite <img> tags have either inline dimensions or a defined CSS class.
 *  4. (--orphans) Lists any .webp/.png/.jpg under public/assets/ not referenced in src/.
 */

import fs from 'node:fs';
import path from 'node:path';

const showOrphans = process.argv.includes('--orphans');
const root = process.cwd();

function walk(dir) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full));
    else out.push(full);
  }
  return out;
}

const srcFiles = walk(path.join(root, 'src')).filter(
  (f) => /\.(ts|tsx|css)$/.test(f) && !/\.test\.tsx?$/.test(f)
);
const extraManifestFiles = [
  path.join(root, 'index.html'),
  path.join(root, 'public/assets/app/manifest.json'),
].filter((f) => fs.existsSync(f));
const brokenPaths = [];
const allReferenced = new Set();
const templatePrefixes = new Set();

for (const file of [...srcFiles, ...extraManifestFiles]) {
  const relFile = path.relative(root, file);
  const text = fs.readFileSync(file, 'utf8');
  const lines = text.split('\n');
  // Resolve local base-path constants like `const BASE = '/assets/cob'`,
  // `import.meta.env.BASE_URL + 'assets/...'`, and `${BASE}/foo/...` or `BASE + 'foo/...'`
  const localBases = new Map();
  for (const m of text.matchAll(/(?:const|let|var)\s+([A-Za-z_][A-Za-z0-9_]*)\s*=\s*['"`](\/assets\/[A-Za-z0-9_.\-/]+)['"`]/g)) {
    localBases.set(m[1], m[2].replace(/\/$/, ''));
  }
  for (const m of text.matchAll(/(?:const|let|var)\s+([A-Za-z_][A-Za-z0-9_]*)\s*=\s*import\.meta\.env\.BASE_URL\s*\+\s*['"`](assets\/[A-Za-z0-9_.\-/]+)['"`]/g)) {
    const resolvedBase = ('/' + m[2]).replace(/\/$/, '');
    localBases.set(m[1], resolvedBase);
    templatePrefixes.add(resolvedBase + '/');
  }
  // Track inline `import.meta.env.BASE_URL + 'assets/.../'` expressions (e.g., SpiritPortrait.tsx)
  for (const m of text.matchAll(/import\.meta\.env\.BASE_URL\s*\+\s*['"`](assets\/[A-Za-z0-9_.\-/]+\/)['"`]/g)) {
    templatePrefixes.add('/' + m[1]);
  }
  for (const [name, base] of localBases.entries()) {
    for (const m of text.matchAll(new RegExp(`\\$\\{${name}\\}(\\/[A-Za-z0-9_./-]*)`, 'g'))) {
      const resolved = base + m[1];
      if (/\.(?:webp|png|jpg|jpeg|svg)$/.test(resolved)) {
        allReferenced.add(resolved);
      } else {
        const dir = resolved.includes('/') ? resolved.slice(0, resolved.lastIndexOf('/') + 1) : resolved + '/';
        templatePrefixes.add(dir);
      }
    }
    for (const m of text.matchAll(new RegExp(`\\b${name}\\s*\\+\\s*['"\`](\\/?[A-Za-z0-9_./-]+)`, 'g'))) {
      const suffix = m[1].startsWith('/') ? m[1] : '/' + m[1];
      const resolved = base + suffix;
      if (/\.(?:webp|png|jpg|jpeg|svg)$/.test(resolved)) {
        allReferenced.add(resolved);
      } else {
        const dir = resolved.endsWith('/') ? resolved : resolved.slice(0, resolved.lastIndexOf('/') + 1);
        templatePrefixes.add(dir);
      }
    }
  }
  lines.forEach((line, idx) => {
    for (const m of line.matchAll(/\/assets\/[A-Za-z0-9_.\-/]+\.(?:webp|png|jpg|jpeg|svg)/g)) {
      const ref = m[0];
      allReferenced.add(ref);
      const disk = path.join(root, 'public', ref);
      if (!fs.existsSync(disk)) {
        brokenPaths.push({ file: relFile, line: idx + 1, ref });
      }
    }
    // Track dynamic template prefixes (e.g. `/assets/wotr/cards/sliced/${...}` or `/assets/pax-pamir/printed/card-${num}.webp`)
    for (const m of line.matchAll(/(\/assets\/[A-Za-z0-9_.\-/]+\/)[^'"`\n]*\$\{/g)) {
      templatePrefixes.add(m[1]);
    }
    for (const m of line.matchAll(/\/assets\/[A-Za-z0-9_.\-/]+\/(?=['"`])/g)) {
      templatePrefixes.add(m[0]);
    }
  });
}

// Check Hub coverImage across all games
const gameDirs = fs
  .readdirSync(path.join(root, 'src/games'), { withFileTypes: true })
  .filter((e) => e.isDirectory())
  .map((e) => e.name)
  .sort();

const missingCovers = [];
for (const g of gameDirs) {
  const idxPath = path.join(root, 'src/games', g, 'index.ts');
  if (!fs.existsSync(idxPath)) continue;
  const txt = fs.readFileSync(idxPath, 'utf8');
  const m = txt.match(/coverImage\s*:\s*['"`]([^'"`]+)['"`]/);
  if (!m) {
    missingCovers.push({ game: g, reason: 'No coverImage declared' });
  } else if (!fs.existsSync(path.join(root, 'public', m[1]))) {
    missingCovers.push({ game: g, reason: `Missing file ${m[1]}` });
  }
}

// Check cutout <img> tags for missing CSS classes
const unsizedCutoutImgs = [];
for (const g of gameDirs) {
  const gDir = path.join(root, 'src/games', g);
  const files = walk(gDir);
  const cssText = files
    .filter((f) => f.endsWith('.css'))
    .map((f) => fs.readFileSync(f, 'utf8'))
    .join('\n');

  for (const f of files.filter((x) => x.endsWith('.tsx'))) {
    const text = fs.readFileSync(f, 'utf8');
    for (const m of text.matchAll(/<img\b[\s\S]{0,400}?\/>/g)) {
      const tag = m[0];
      if (!/(CUTOUT_ASSETS|DELUXE_ASSETS|DRILLERS_ASSETS)/i.test(tag)) continue;
      const clsMatch = tag.match(/className=["'`]([^"'`]+)["'`]/);
      const hasInlineSize = /width\s*=|height\s*=|style=\{\{[^}]*(?:width|height)/.test(tag);
      const classes = clsMatch
        ? clsMatch[1].split(/\s+/).filter((c) => c && !c.includes('$') && !c.includes('{'))
        : [];
      const undefinedClasses = classes.filter((c) => !cssText.includes(`.${c}`));
      if (undefinedClasses.length > 0) {
        const line = text.slice(0, m.index).split('\n').length;
        unsizedCutoutImgs.push({
          game: g,
          file: path.relative(root, f),
          line,
          undefinedClasses,
          hasInlineSize,
        });
      }
    }
  }
}

const report = {
  gamesScanned: gameDirs.length,
  referencedAssets: allReferenced.size,
  brokenPathsCount: brokenPaths.length,
  brokenPaths,
  missingCovers,
  undefinedCutoutCssClassesCount: unsizedCutoutImgs.length,
  undefinedCutoutCssClasses: unsizedCutoutImgs,
};

if (showOrphans) {
  const diskAssets = walk(path.join(root, 'public/assets'))
    .filter((f) => /\.(webp|png|jpg|jpeg)$/i.test(f))
    .map((f) => '/' + path.relative(path.join(root, 'public'), f).replace(/\\/g, '/'));
  const srcBlob = srcFiles.map((f) => fs.readFileSync(f, 'utf8')).join('\n');
  const prefixes = Array.from(templatePrefixes);
  const isTemplateMatched = (assetPath) => {
    const dir = assetPath.slice(0, assetPath.lastIndexOf('/') + 1);
    return prefixes.some((p) => dir === p || dir.startsWith(p));
  };
  const orphans = diskAssets.filter(
    (a) => !allReferenced.has(a) && !srcBlob.includes(path.basename(a)) && !isTemplateMatched(a)
  );
  report.templatePrefixesTracked = prefixes.length;
  report.potentialOrphansCount = orphans.length;
  report.potentialOrphans = orphans.slice(0, 50);
}

console.log(JSON.stringify(report, null, 2));
if (brokenPaths.length > 0 || missingCovers.length > 0) {
  process.exitCode = 1;
}
