import React from 'react';
import {
  FEAR_TILE_URL,
  FIRST_PLAYER_URL,
  IDOL_BACK_URL,
  PLAYER_COLOR_HEX,
  RIVAL_BACK_URL,
  assistantUrl,
  cardImageUrl,
  guardianUrl,
  resourceUrl,
  rivalTileUrl,
} from '../assets';
import { IDOL_SLOT_OPTIONS, IDOL_SLOT_POINTS, rivalTile } from '../data/board';
import { cardDef } from '../data/cards';
import { assistantDef, availableArchaeologists, guardianDef, researchRow, scorePlayer, scoreRival } from '../engine/arnakEngine';
import { boonEffects, whyNothing } from '../engine/hints';
import { either } from '../engine/words';
import type { ArnakAction, ArnakState, Effect, PlayerState } from '../types';
import { Meeple } from './ArnakBoard';
import { ExpeditionTent, RES_ORDER, plural } from './ArnakPieces';
import { Sheet } from './ArnakSheets';

export const ResStrip: React.FC<{ state: ArnakState; player: PlayerState; idx: number }> = ({ state, player, idx }) => (
  <div className="arnak-res">
    {RES_ORDER.map((k) => (
      <span key={k} className={player.res[k] ? '' : 'zero'} aria-label={`${player.res[k]} ${k}`}>
        <img src={resourceUrl(k)} alt="" />
        {player.res[k]}
      </span>
    ))}
    <span className={player.idols ? '' : 'zero'} aria-label={plural(player.idols, 'idol')}>
      <img src={IDOL_BACK_URL} alt="" />
      {player.idols}
    </span>
    <span
      className={availableArchaeologists(state, idx) ? '' : 'zero'}
      aria-label={`${availableArchaeologists(state, idx)} archaeologists ready`}
      data-glide-spot={`camp-${idx}`}
    >
      <Meeple color={PLAYER_COLOR_HEX[player.color]} size={17} />
      {availableArchaeologists(state, idx)}
    </span>
  </div>
);

// ---------------------------------------------------------------- The camps beside the board on a big screen

/** One camp at a glance; a click opens all of it. The player's own one also shows the idol slots and guardians. */
export const CampCard: React.FC<{
  state: ArnakState;
  idx: number;
  name: string;
  own?: boolean;
  /** Its owner can use things now: what would help glows. */
  canAct?: boolean;
  onOpen: () => void;
  onHover: (img: string | null, caption?: string) => void;
}> = ({ state, idx, name, own, canAct, onOpen, onHover }) => {
  const p = state.players[idx];
  const active = idx === state.turn.player && !state.rivalTurn && !state.gameOver;
  const helps = (effects: readonly Effect[]) => Boolean(canAct && !state.pending && !whyNothing(state, idx, effects));
  const slot = p.idolSlots.indexOf(false);
  const points = scorePlayer(p, state).total;
  const out = () => onHover(null);
  return (
    <button type="button" className={`arnak-phud ${active ? 'active' : ''} ${own ? 'viewing' : ''}`} aria-label={`${name}: open the camp`} onClick={onOpen}>
      <span className="arnak-phud-top">
        <ExpeditionTent color={p.color} active={active} />
        <span className="arnak-phud-assistants">
          {p.assistants.map((a, i) => {
            const def = assistantDef(a.id);
            const side = a.gold ? def.gold : def.silver;
            const usable = !a.exhausted && (side.free || !state.turn.mainDone) && side.options.some(helps);
            return (
              <span
                key={i}
                className={`arnak-mini-asst ${usable ? 'usable' : ''} ${a.exhausted ? 'exhausted' : ''} ${a.gold ? 'gold' : ''}`}
                onMouseEnter={() => onHover(assistantUrl(a.id, a.gold), `${def.name}: ${either(side.labels)}${a.exhausted ? '. Used, ready again next round.' : ''}`)}
                onMouseLeave={out}
              >
                <img src={assistantUrl(a.id, a.gold)} alt={def.name} draggable={false} />
              </span>
            );
          })}
        </span>
        <span className="arnak-phud-counters">
          <span className="arnak-hand-badge" aria-label={`${plural(p.hand.length, 'card')} in hand`}>
            {p.hand.length}
          </span>
          <span className="arnak-arch-badge" aria-label={`${plural(availableArchaeologists(state, idx), 'archaeologist')} ready`} data-glide-spot={`camp-${idx}`}>
            <Meeple color={PLAYER_COLOR_HEX[p.color]} size={24} />
            <b>{availableArchaeologists(state, idx)}</b>
          </span>
        </span>
      </span>

      <span className={`arnak-phud-banner c-${p.color}`}>
        <span className="arnak-phud-name">
          {idx === state.startPlayer && !state.rival && <img src={FIRST_PLAYER_URL} alt="Starts this round" width={15} height={15} />}
          <span>{name}</span>
          {p.passed && <span className="arnak-phud-passed">Passed</span>}
        </span>
        <span className="arnak-phud-vp">
          {points}
          <span>{points === 1 ? ' point' : ' points'}</span>
        </span>
      </span>

      <span className="arnak-phud-resbar">
        {RES_ORDER.map((k) => (
          <span key={k} className={`arnak-res-slot ${p.res[k] ? '' : 'zero'}`} aria-label={`${p.res[k]} ${k}`}>
            <img src={resourceUrl(k)} alt="" />
            {p.res[k]}
          </span>
        ))}
        <span className={`arnak-res-slot ${p.idols ? '' : 'zero'}`} aria-label={plural(p.idols, 'idol')}>
          <img src={IDOL_BACK_URL} alt="" />
          {p.idols}
        </span>
      </span>

      {own && (
        <span className="arnak-camp-tray">
          <span className="arnak-idol-slots">
            {p.idolSlots.map((used, i) => (
              <span key={i} className={`arnak-idol-niche ${used ? 'filled' : ''} ${canAct && !state.pending && p.idols > 0 && i === slot ? 'playable' : ''}`}>
                {used ? <img className="arnak-idol-gem" src={IDOL_BACK_URL} alt="Idol in a slot" /> : <span className="arnak-idol-niche-vp">+{IDOL_SLOT_POINTS[i]}</span>}
              </span>
            ))}
          </span>
          {(p.guardians.length > 0 || p.templeTiles.length > 0 || p.fearTiles > 0) && (
            <span className="arnak-camp-extras">
              {p.guardians.map((g, i) => {
                const def = guardianDef(g.id);
                return (
                  <span
                    key={i}
                    className={`arnak-boon-chip ${!g.boonUsed && helps(boonEffects(g.id)) ? 'usable' : ''} ${g.boonUsed ? 'used' : ''}`}
                    onMouseEnter={() => onHover(guardianUrl(g.id), `${def.name}, 5 points. ${g.boonUsed ? 'Its bonus is used.' : `Bonus to use once: ${def.boonText}`}`)}
                    onMouseLeave={out}
                  >
                    <img src={guardianUrl(g.id)} alt={def.name} />
                  </span>
                );
              })}
              {p.templeTiles.map((points, i) => (
                <span key={`t${i}`} className="arnak-temple-pill" aria-label={`Temple tile, ${points} points`}>
                  🏛️ {points}
                </span>
              ))}
              {p.fearTiles > 0 && (
                <span className="arnak-temple-pill" aria-label={plural(p.fearTiles, 'Fear tile')}>
                  <img src={FEAR_TILE_URL} alt="" width={14} height={14} /> ×{p.fearTiles}
                </span>
              )}
            </span>
          )}
        </span>
      )}
    </button>
  );
};

/** The same for the rival of a solo match, which has a stack of tiles instead of a hand. */
export const RivalCard: React.FC<{ state: ArnakState; onOpen: () => void }> = ({ state, onOpen }) => {
  const r = state.rival;
  if (!r) return null;
  const facts: [string, number | string, string][] = [
    ['🔍', r.glass === 'temple' ? '🏛️' : r.glass === 'start' ? 0 : researchRow(r.glass), 'Research row'],
    ['🃏', r.cards.length, 'Cards'],
    ['🗿', r.idolsUnique.length + r.idolsDupes, 'Idols'],
    ['🐉', r.guardians.length, 'Guardians'],
  ];
  return (
    <button type="button" className={`arnak-phud ${state.rivalTurn ? 'active' : ''}`} aria-label="The rival: open its camp" onClick={onOpen}>
      <span className="arnak-phud-top is-rival">
        <img src={RIVAL_BACK_URL} alt="" />
        {r.lastAction && <img src={rivalTileUrl(r.lastAction)} alt={rivalTile(r.lastAction).text} />}
        <span className="arnak-hand-badge" aria-label={`${plural(r.stack.length, 'tile')} left`} data-glide-spot="camp--1">
          {r.stack.length}
        </span>
      </span>
      <span className="arnak-phud-banner c-rival">
        <span className="arnak-phud-name">The rival</span>
        <span className="arnak-phud-vp">{plural(scoreRival(state)?.total ?? 0, 'point')}</span>
      </span>
      <span className="arnak-phud-resbar is-rival">
        {facts.map(([sign, n, what]) => (
          <span key={what} aria-label={`${what}: ${n}`}>
            {sign} {n}
          </span>
        ))}
      </span>
    </button>
  );
};

/** The assistants nobody has yet: the top one of every stack. */
export const AssistantDock: React.FC<{ state: ArnakState; onOpen?: () => void; setupClassName?: string; setupStyle?: React.CSSProperties }> = ({
  state, onOpen, setupClassName = '', setupStyle,
}) => {
  const Frame = onOpen ? 'button' : 'div';
  return (
    <Frame
      {...(onOpen ? { type: 'button' as const, onClick: onOpen } : {})}
      className={`arnak-assistants-dock ${setupClassName}`}
      style={setupStyle}
      aria-label="Assistants to win"
    >
      <span className="arnak-assistants-grid">
        {state.board.assistantStacks.map((stack, i) => (
          <span key={i} className="arnak-asst-slot">
            {stack[0] && (
              <>
                <img src={assistantUrl(stack[0], false)} alt={assistantDef(stack[0]).name} draggable={false} />
                <span className="arnak-asst-count">{stack.length}</span>
              </>
            )}
          </span>
        ))}
      </span>
    </Frame>
  );
};

// ---------------------------------------------------------------- A camp in full

/** `off` says why a button cannot be used, or is empty when that is told elsewhere. */
const UseButtons: React.FC<{ options: { label: string; off: string | null; run: () => void }[] }> = ({ options }) => {
  const [why, ...others] = new Set(options.map((o) => o.off));
  return (
    <>
      <div className="arnak-itembtns">
        {options.map((o, i) => (
          <button key={i} type="button" className="arnak-btn primary" disabled={o.off !== null} onClick={o.run}>
            <span>
              {o.label}
              {others.length > 0 && o.off && <small>{o.off}</small>}
            </span>
          </button>
        ))}
      </div>
      {!others.length && why && <p className="arnak-muted">{why}</p>}
    </>
  );
};

/** What a camp holds: for its owner with everything that can be used now, for the others to look at. */
export const CampView: React.FC<{
  state: ArnakState;
  player: PlayerState;
  idx: number;
  /** Absent when looking at somebody else's camp. */
  act?: { canAct: boolean; run: (a: ArnakAction) => void };
  onInspectCard: (id: string) => void;
}> = ({ state, player, idx, act, onInspectCard }) => {
  const slot = player.idolSlots.indexOf(false);
  const travels = (effects: readonly Effect[]) => effects.every((e) => e.k === 'travel');
  /** Travel also helps in the middle of a choice, because it pays for one. */
  const off = (effects: readonly Effect[], used: boolean, free = true): string | null =>
    !act?.canAct || used
      ? ''
      : state.pending && !travels(effects)
      ? 'Finish your current choice first.'
      : !free && state.turn.mainDone
      ? 'This is an action, and you have taken yours this turn.'
      : whyNothing(state, idx, effects);
  return (
    <div className="arnak-camp">
      <div className="arnak-facts">
        <span>
          <b>{plural(scorePlayer(player, state).total, 'point')}</b>
        </span>
        <span>
          <b>{plural(player.hand.length, 'card')}</b> in hand, <b>{player.deck.length}</b> in the deck
        </span>
        {player.fearTiles > 0 && (
          <span>
            <img src={FEAR_TILE_URL} alt="" /> <b>{plural(player.fearTiles, 'Fear tile')}</b> (minus 2 points each)
          </span>
        )}
        {player.templeTiles.length > 0 && (
          <span>
            Temple tiles: <b>{player.templeTiles.join(', ')}</b>
          </span>
        )}
      </div>

      <section>
        <div className="arnak-field-label">Assistants</div>
        {player.assistants.length === 0 && (
          <p className="arnak-muted">None yet. {act ? 'Your' : 'The'} notebook 📓 brings them, on the research track.</p>
        )}
        {player.assistants.map((a, i) => {
          const d = assistantDef(a.id);
          const side = a.gold ? d.gold : d.silver;
          return (
            <div key={i} className={`arnak-item${a.exhausted ? ' spent' : ''}`}>
              <img src={assistantUrl(a.id, a.gold)} alt="" draggable={false} />
              <div>
                <strong>{d.name}</strong> {a.gold ? '(gold)' : '(silver)'}
                <em> {a.exhausted ? 'Used. Ready again next round.' : side.free ? '⚡ Free, once in every round' : 'Counts as your action'}</em>
                {act ? (
                  <UseButtons
                    options={side.labels.map((label, option) => ({
                      label,
                      off: off(side.options[option], a.exhausted, side.free),
                      run: () => act.run({ t: 'assistant', index: i, option }),
                    }))}
                  />
                ) : (
                  <p>{either(side.labels)}</p>
                )}
              </div>
            </div>
          );
        })}
      </section>

      <section>
        <div className="arnak-field-label">Idols: {player.idols} to use</div>
        <div className="arnak-slots">
          {player.idolSlots.map((used, i) => (
            <div key={i} className={used ? 'filled' : ''}>
              {used ? <img src={IDOL_BACK_URL} alt="Idol in a slot" /> : `+${IDOL_SLOT_POINTS[i]}`}
            </div>
          ))}
        </div>
        {act && player.idols > 0 && slot >= 0 ? (
          <>
            <p className="arnak-muted">
              ⚡ Free: put an idol into a slot and pick a reward. The idol keeps its 3 points, only the +{IDOL_SLOT_POINTS[slot]} of the empty slot is gone.
            </p>
            <UseButtons
              options={IDOL_SLOT_OPTIONS.map((o, option) => ({ label: o.label, off: off(o.effect, false), run: () => act.run({ t: 'idol', option }) }))}
            />
          </>
        ) : (
          <p className="arnak-muted">Every idol is worth 3 points, and an empty slot what is written in it. {act && 'Discover sites to find idols.'}</p>
        )}
      </section>

      {player.guardians.length > 0 && (
        <section>
          <div className="arnak-field-label">Guardians (5 points each)</div>
          {player.guardians.map((g, i) => {
            const d = guardianDef(g.id);
            return (
              <div key={i} className={`arnak-item${g.boonUsed ? ' spent' : ''}`}>
                <img src={guardianUrl(g.id)} alt="" draggable={false} />
                <div>
                  <strong>{d.name}</strong>
                  <em> {g.boonUsed ? 'Bonus used' : '⚡ A bonus to use once'}</em>
                  {act ? (
                    <UseButtons options={[{ label: d.boonText, off: off(boonEffects(g.id), g.boonUsed), run: () => act.run({ t: 'boon', index: i }) }]} />
                  ) : (
                    <p>{d.boonText}</p>
                  )}
                </div>
              </div>
            );
          })}
        </section>
      )}

      <section>
        <div className="arnak-field-label">Played this round</div>
        <div className="arnak-thumbs">
          {player.play.map((c) => (
            <button key={c.uid} type="button" aria-label={cardDef(c.id).name} onClick={() => onInspectCard(c.id)}>
              <img src={cardImageUrl(c.id, player.color)} alt="" draggable={false} />
            </button>
          ))}
          {player.play.length === 0 && <p className="arnak-muted">No cards yet.</p>}
        </div>
      </section>
    </div>
  );
};

/** The whole camp of one expedition in a window; -1 is the solo rival. */
export const CampSheet: React.FC<{
  state: ArnakState;
  idx: number;
  /** It belongs to this player. */
  mine?: boolean;
  act?: { canAct: boolean; run: (a: ArnakAction) => void };
  onInspectCard: (id: string) => void;
  onClose: () => void;
}> = ({ state, idx, mine, act, onInspectCard, onClose }) => {
  const p = state.players[idx];
  if (p) {
    return (
      <Sheet title={mine ? 'Your camp' : `${p.name}’s camp`} kicker={p.passed ? 'Passed for this round' : undefined} onClose={onClose}>
        <ResStrip state={state} player={p} idx={idx} />
        <CampView state={state} player={p} idx={idx} act={act} onInspectCard={onInspectCard} />
      </Sheet>
    );
  }
  const r = state.rival;
  if (!r) return null;
  return (
    <Sheet
      title={`The rival: ${plural(scoreRival(state)?.total ?? 0, 'point')}`}
      onClose={onClose}
      art={r.lastAction && <img src={rivalTileUrl(r.lastAction)} alt="" />}
    >
      {r.lastAction && <p>Last tile: {rivalTile(r.lastAction).text}</p>}
      <p>
        Its magnifying glass is {r.glass === 'temple' ? 'in the Lost Temple' : r.glass === 'start' ? 'still at the start' : `in row ${researchRow(r.glass)}`}. It has{' '}
        {plural(r.cards.length, 'card')}, {plural(r.idolsUnique.length + r.idolsDupes, 'idol')} and {plural(r.guardians.length, 'guardian')}.
      </p>
      <p className="arnak-muted">
        The rival turns one tile over in each of its turns. {r.stack.length ? `${plural(r.stack.length, 'tile')} left in this round.` : 'None is left in this round.'}
      </p>
    </Sheet>
  );
};

/** The assistants nobody has yet, with both sides. */
export const AssistantOffer: React.FC<{ state: ArnakState }> = ({ state }) => (
  <>
    <p className="arnak-muted">Your notebook 📓 brings them when it climbs the research track. Later it turns silver ones to gold.</p>
    {state.board.assistantStacks.map((stack, i) => {
      if (!stack[0]) return null;
      const d = assistantDef(stack[0]);
      return (
        <div key={i} className="arnak-item">
          <img src={assistantUrl(stack[0], false)} alt="" draggable={false} />
          <div>
            <strong>{d.name}</strong>
            <p>{either(d.silver.labels)}</p>
            <p className="arnak-muted">In gold: {either(d.gold.labels)}</p>
          </div>
        </div>
      );
    })}
  </>
);
