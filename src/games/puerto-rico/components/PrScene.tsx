import React from 'react';
import { ArrowRight } from 'lucide-react';
import { readingMs } from '../../../hub/autoCloseCutscenes';
import { CombatCutsceneModal } from '../../../hub/CombatCutsceneShell';
import { fit } from '../../../hub/words';
import { BUILDINGS, GOODS_ORDER, ROLES } from '../data';
import { barrelsText, coins, eventText, idleText, points, sceneText, type SceneEvent } from '../tell';
import type { GoodType, PuertoRicoPlayer } from '../types';
import { Barrel, CoinIcon, paperOf, PointIcon, Spots } from './PrBits';

const ACCENT = { harvest: ROLES.craftsman.accentColor, build: ROLES.builder.accentColor, sell: ROLES.trader.accentColor, ship: ROLES.captain.accentColor };

/** One player after the other. */
const ROW_MS = 550;
/** Enough time for newcomers to read short sell, build, and ship pop-ups. */
const MIN_SCENE_MS = 4500;
/** How long a pop-up stays. The shell knows it for most of them, but not that the harvest comes row by row. */
export function sceneMs(event: SceneEvent, players: readonly PuertoRicoPlayer[], youId: string | null): number {
  const { title, text, why } = sceneText(event, players, youId);
  if (event.kind !== 'harvest') return Math.max(MIN_SCENE_MS, readingMs(`${title} ${text} ${why ?? ''}`));
  const own = event.rows.find((row) => players[row.player].id === youId);
  return readingMs(`${title} ${eventText(event, players, youId)} ${own ? idleText(own).join(' ') : ''}`) + ROW_MS * (event.rows.length + 1);
}

interface PrSceneProps {
  event: SceneEvent;
  players: readonly PuertoRicoPlayer[];
  /** The player this device speaks to. */
  youId: string | null;
  peeking: boolean;
  onPeek: () => void;
  onClose: () => void;
  onOff: () => void;
}

const Pile: React.FC<{ good: GoodType; count: number }> = ({ good, count }) => <span className="pr-pile">{Array.from({ length: count }, (_, i) => <Barrel key={i} good={good} />)}</span>;

/** What somebody got, for everybody to see. */
export const PrScene: React.FC<PrSceneProps> = ({ event, players, youId, peeking, onPeek, onClose, onOff }) => {
  const { kicker, title, text, why } = sceneText(event, players, youId);
  return (
    <CombatCutsceneModal
      kicker={kicker} title={title} subtitle={event.kind === 'build' ? text : why} accentColor={ACCENT[event.kind]} className="pr-scene"
      peekBoard={peeking} onTogglePeek={onPeek} onClose={onClose} onDisableCutscenes={onOff} autoCloseMs={sceneMs(event, players, youId)}
    >
      {event.kind === 'harvest' && (
        <ul className="pr-harvest">
          {[...event.rows].sort((a, b) => Number(players[b.player].id === youId) - Number(players[a.player].id === youId)).map((row, i) => {
            const { id, name } = players[row.player];
            return (
              <li key={id} data-me={id === youId || undefined} style={{ animationDelay: `${i * ROW_MS}ms` }}>
                <strong>{id === youId ? 'You' : name}</strong>
                <b>{barrelsText(row.got)}{row.coins > 0 && `, and ${coins(row.coins)} from the Factory`}</b>
                <span>{GOODS_ORDER.map((g) => row.got[g] && <Pile key={g} good={g} count={row.got[g]} />)}</span>
                {id === youId && idleText(row).map((hint) => <small key={hint}>{hint}</small>)}
              </li>
            );
          })}
        </ul>
      )}
      {event.kind === 'build' && (
        <div className="pr-scene-row">
          <span className="pr-house is-big" data-paper={paperOf(event.building)}>
            <strong style={fit(BUILDINGS[event.building].name)}>{BUILDINGS[event.building].name}</strong><em aria-hidden="true">{BUILDINGS[event.building].vp}</em><Spots room={BUILDINGS[event.building].maxColonists} workers={Number(event.worker)} />
          </span>
          <p><CoinIcon /> {event.cost > 0 ? `for ${coins(event.cost)}` : 'for free'}<br /><PointIcon /> {points(BUILDINGS[event.building].vp)} at the end</p>
        </div>
      )}
      {(event.kind === 'sell' || event.kind === 'ship') && (
        <div className="pr-scene-row">
          <Pile good={event.good} count={event.kind === 'sell' ? 1 : event.count} />
          <p className="is-gain"><ArrowRight size={30} aria-hidden="true" /> {event.kind === 'sell' ? <CoinIcon /> : <PointIcon />} {text}</p>
        </div>
      )}
    </CombatCutsceneModal>
  );
};
