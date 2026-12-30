import React from 'react';
import { BookOpen, Info, Map as MapIcon, Shield, Sparkles, Swords, X } from 'lucide-react';
import { TableDialog } from '../../hub/TableDialog';
import { getTroopImageUrl, MEDAL_IMAGE_URL, TERRAIN_BOARD_URLS } from './assets';
import { BOARD_TAGS, TERRAIN_LIST, TERRAINS, TROOP_DEFS, TROOP_LIST } from './data';
import type { aboutBase } from './story';
import { troopLabel } from './toyBattleEngine';
import type { TerrainId, TroopKind, TroopTile } from './types';

export type ToyHelpContext =
  | { mode: 'troop'; kind: TroopKind; ownerIndex: 0 | 1 }
  | { mode: 'stack'; about: ReturnType<typeof aboutBase>; stack: TroopTile[] }
  | { mode: 'guide'; tab: 'troops' | 'terrains' | 'rules'; terrainId?: TerrainId };

interface ToyBattleHelpCardProps {
  context: ToyHelpContext | null;
  onChangeContext: (next: ToyHelpContext | null) => void;
}

/** Whom a troop covers, and who covers it. */
function matchup(kind: TroopKind): { covers: string; coveredBy: string } {
  const n = TROOP_DEFS[kind].strength;
  if (n === null) return { covers: 'Every enemy, even Roxy', coveredBy: 'Every enemy, even Skully' };
  const range = (from: number, to: number) => (from > to ? 'Kwak' : from === to ? `Number ${from}, and Kwak` : `Numbers ${from} to ${to}, and Kwak`);
  return { covers: range(1, n - 1), coveredBy: range(n + 1, 7) };
}

const RULES: readonly { title: string; text: string }[] = [
  { title: 'The start', text: 'Both players have the same 24 troops, 3 of each kind. 4 of them, picked at random, stay out of every match, and nobody knows which. Chance decides who goes first, with 3 troops. The other one starts with 4.' },
  { title: 'Your turn', text: 'Do one of two things. Place one troop from your hand, and it does its trick. Or draw 2 troops from your bag. A hand holds 8 at most.' },
  { title: 'Where troops go', text: 'On any base that is linked to your headquarters by an unbroken line of your own troops. An empty base, a base with your own troop, or a base with an enemy that has a lower number. Hook jumps to any base.' },
  { title: 'Covering', text: 'A covered troop stays under the new one. When the one on top goes away, it holds the base again.' },
  { title: 'Medals', text: 'Hold every base around some medals, and you win them at once. You keep them for the rest of the match.' },
  { title: 'How it ends', text: 'Walk a troop into the enemy headquarters, and you win at once. Or be first to the number of medals that the board asks for. Or somebody can neither draw nor place a troop: then most medals win, and if both have the same number, whoever is stuck loses.' },
];

const Head: React.FC<{ title: string; onClose: () => void; children?: React.ReactNode }> = ({ title, onClose, children }) => (
  <header>
    <h2>{title}</h2>
    {children}
    <button type="button" className="tb-close" onClick={onClose} aria-label={`Close: ${title}`}><X size={20} /></button>
  </header>
);

const TABS = [
  { id: 'troops', label: 'Troops', Icon: Swords },
  { id: 'terrains', label: 'Boards', Icon: MapIcon },
  { id: 'rules', label: 'Rules', Icon: BookOpen },
] as const;

/** A troop, a base, or everything there is to know about the game. */
export const ToyBattleHelpCard: React.FC<ToyBattleHelpCardProps> = ({ context, onChangeContext }) => {
  if (!context) return null;
  const close = () => onChangeContext(null);
  const troop = (kind: TroopKind, ownerIndex: 0 | 1) => onChangeContext({ mode: 'troop', kind, ownerIndex });

  if (context.mode === 'troop') {
    const { kind, ownerIndex } = context;
    const def = TROOP_DEFS[kind];
    const { covers, coveredBy } = matchup(kind);
    return (
      <TableDialog className="bgh-dialog-frame" maxWidth={560} label={def.name} onDismiss={close}>
        <div className="tb-card">
          <Head title={def.name} onClose={close}>{def.badge && <strong className="tb-number">Number {def.badge}</strong>}</Head>
          <div className="tb-troop">
            <img src={getTroopImageUrl(ownerIndex, kind)} alt="" />
            <div>
              <p className="tb-quote">{def.quote}</p>
              <h3><Sparkles size={16} aria-hidden="true" /> {def.shortEffect}</h3>
              <p>{def.fullEffect}</p>
              <dl>
                <div><dt>Covers</dt><dd>{covers}</dd></div>
                <div><dt>Is covered by</dt><dd>{coveredBy}</dd></div>
              </dl>
            </div>
          </div>
          <nav className="tb-kinds" aria-label="All troops">
            {TROOP_LIST.map((t) => (
              <button key={t.kind} type="button" aria-current={t.kind === kind || undefined} aria-label={t.name} title={t.name} onClick={() => troop(t.kind, ownerIndex)}>
                <img src={getTroopImageUrl(ownerIndex, t.kind)} alt="" />
              </button>
            ))}
          </nav>
        </div>
      </TableDialog>
    );
  }

  if (context.mode === 'stack') {
    const { stack, about: { title, rules, who } } = context;
    return (
      <TableDialog className="bgh-dialog-frame" maxWidth={560} label={title} onDismiss={close}>
        <div className="tb-card">
          <Head title={title} onClose={close} />
          {rules.map((rule) => <p key={rule} className="tb-callout"><Shield size={18} aria-hidden="true" /> {rule}</p>)}
          {who && <p>{who}</p>}
          {stack.length > 0 && (
            <ul className="tb-tiles">
              {[...stack].reverse().map((tile, i) => (
                <li key={tile.id}>
                  <button type="button" data-top={i === 0 || undefined} onClick={() => troop(tile.kind, tile.ownerIndex)}>
                    <img src={getTroopImageUrl(tile.ownerIndex, tile.kind)} alt="" />
                    <b>{troopLabel(tile)}</b>
                    <small>{stack.length === 1 ? TROOP_DEFS[tile.kind].shortEffect : i === 0 ? 'On top' : 'Covered'}</small>
                    <Info size={16} aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </TableDialog>
    );
  }

  const { tab, terrainId } = context;
  return (
    <TableDialog className="bgh-dialog-frame" maxWidth={880} label="All about Toy Battle" onDismiss={close}>
      <div className="tb-card tb-guide">
        <Head title="All about Toy Battle" onClose={close} />
        <nav aria-label="Pages">
          {TABS.map(({ id, label, Icon }) => (
            <button key={id} type="button" className="tb-btn" aria-current={tab === id || undefined} onClick={() => onChangeContext({ ...context, tab: id })}>
              <Icon size={17} aria-hidden="true" /> {label}
            </button>
          ))}
        </nav>
        <div className="tb-guide-page" key={tab}>
          {tab === 'troops' && TROOP_LIST.map((t) => (
            <button key={t.kind} type="button" onClick={() => troop(t.kind, 0)}>
              <img src={getTroopImageUrl(0, t.kind)} alt="" />
              <span><b>{t.name} {t.badge}</b><strong>{t.shortEffect}</strong><small>{t.fullEffect}</small></span>
            </button>
          ))}
          {tab === 'terrains' && [...TERRAIN_LIST].sort((a, b) => Number(b.id === terrainId) - Number(a.id === terrainId)).map((t) => (
            <section key={t.id} data-current={t.id === terrainId || undefined}>
              <img src={TERRAIN_BOARD_URLS[t.id]} alt="" />
              <span>
                <b>{t.name} {t.id === terrainId && <i>This board</i>}</b>
                <strong><img src={MEDAL_IMAGE_URL} alt="" /> {t.medalGoal} medals win · {BOARD_TAGS[t.id]}</strong>
                <small>{t.specialRule}</small>
              </span>
            </section>
          ))}
          {tab === 'rules' && RULES.map(({ title, text }) => <section key={title}><span><b>{title}</b><small>{text}</small></span></section>)}
        </div>
      </div>
    </TableDialog>
  );
};
