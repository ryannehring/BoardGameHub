import React, { useEffect, useState } from 'react';
import { CombatCutsceneModal } from '../../../hub/CombatCutsceneShell';
import { personOf } from '../../../hub/words';
import { COLOR_HEX, ED_ASSETS, ETERNAL_BY_ID, PLAYER_COLORS } from '../data';
import { stageOf } from '../engine';
import { PuzzleGrid } from '../StagePanels';
import type { EternalState, GameEvent } from '../types';
import { WoodblockCard } from './EternalCardVisuals';

const KICKER: Record<GameEvent['kind'], string> = {
  wake: 'An Eternal wakes',
  jewel: 'A curse ends',
  star: 'A Star',
  key: 'A Key',
  gk: 'The Gate Keeper’s turn',
  attack: 'The Gate Keeper',
  puzzle: 'A pattern',
  task: 'A task',
  dragon: 'The Dragon',
  hands: 'Open hands',
  river: 'A River set',
  flood: 'The River',
};

function picture(event: GameEvent, game: EternalState): string | null {
  switch (event.kind) {
    case 'wake':
    case 'jewel':
      return ED_ASSETS.eternal(event.eternal!);
    case 'gk':
      return ED_ASSETS.gk(event.gk!);
    case 'attack':
      return ED_ASSETS.attack;
    case 'dragon':
      return ED_ASSETS.dragon;
    case 'task':
      return ED_ASSETS.task(event.task!, game.players[event.seat ?? 0]?.color ?? 'red');
    case 'star':
      return ED_ASSETS.tokens.star;
    case 'river':
      return ED_ASSETS.tokens.jewel;
    case 'key':
      return ED_ASSETS.tokens.key(PLAYER_COLORS[Math.min(3, Number(/\d/.exec(event.title)?.[0] ?? 1) - 1)]!);
    default:
      return null;
  }
}

/** Who wakes comes first. What its curse does has a moment of its own. */
const CURSE_AFTER_MS = 1800;

/** One thing that everybody should see, after the move that caused it. */
export function EternalScene({ game, event, me, peek, onPeek, onDisable, onClose }: {
  game: EternalState;
  event: GameEvent;
  me: number | null;
  peek: boolean;
  onPeek: () => void;
  onDisable: () => void;
  onClose: () => void;
}) {
  const [told, setTold] = useState(event.kind !== 'wake');
  useEffect(() => {
    if (told || peek) return;
    const timer = window.setTimeout(() => setTold(true), CURSE_AFTER_MS);
    return () => window.clearTimeout(timer);
  }, [told, peek]);

  const player = event.seat === null ? null : game.players[event.seat]!;
  const who = player && personOf(player.name, event.seat === me);
  const et = event.eternal && ETERNAL_BY_ID[event.eternal];
  const image = picture(event, game);
  const starNumber = Number(/\d/.exec(event.title)?.[0] ?? 0);
  const left = event.left ?? 0;
  const bonusWord = game.purplePile ? 'bonus card' : 'Rare';
  const hands = event.kind === 'hands';

  return (
    <CombatCutsceneModal
      className="ed-scene"
      kicker={KICKER[event.kind]}
      title={event.title}
      accentColor={player ? COLOR_HEX[player.color] : COLOR_HEX.purple}
      peekBoard={peek}
      onTogglePeek={onPeek}
      onDisableCutscenes={onDisable}
      onClose={onClose}
      returnLabel={hands ? 'Back to the open hands' : 'Back to the scene'}
      continueLabel={hands ? 'Hide the hands again' : 'Continue'}
      stay={hands}
      rolling={!told}
    >
      <div className="ed-scene-body" data-kind={event.kind}>
        {event.kind === 'puzzle' ? <PuzzleGrid puzzle={event.puzzle!} big /> : image && (
          <span className="ed-scene-art">
            <img src={image} alt="" draggable={false} />
            {event.kind === 'jewel' && <img src={ED_ASSETS.tokens.jewel} alt="" className="ed-scene-jewel" draggable={false} />}
          </span>
        )}
        <div className="ed-scene-text">
          {event.kind === 'wake' && who && et ? (
            <>
              <p>{who.name} {who.me ? 'get' : 'gets'} its 8 cards. They go under {who.me ? 'your' : 'their'} deck.</p>
              <p className="ed-scene-curse" data-tone={et.family === 'D' ? 'help' : 'curse'} data-told={told || undefined}>
                <b>{et.family === 'D' ? 'From now on' : et.family === 'E' ? 'Right now' : 'Its curse, for everybody'}</b> {event.text}
              </p>
              {et.family !== 'E' && <p className="ed-scene-late" data-told={told || undefined}>{et.family === 'D' ? 'A Jewel ends this help.' : 'A Jewel can end it.'}</p>}
            </>
          ) : event.kind === 'flood' ? (
            <>
              <p>{event.text} {event.bonus !== undefined
                ? `${who!.name} ${who!.me ? 'get' : 'gets'} ${event.bonus === 'rare' ? 'a Wild Rare' : `the purple ${event.bonus}`} for it.`
                : left ? `${who!.name} may choose a bonus card.` : ''}</p>
              <p>{left ? `${left} ${left === 1 ? `${bonusWord} is` : `${bonusWord}s are`} left.` : game.dragon ? 'The Dragon keeps you in the match.' : event.bonus !== undefined ? `That was the last ${bonusWord}. If the River fills up once more, everybody loses.` : `No ${bonusWord} is left.`}</p>
            </>
          ) : (
            <>
              {event.kind === 'jewel' && who && <p>{who.name} made a Jewel.</p>}
              <p>{event.text}</p>
            </>
          )}
          {event.kind === 'star' && stageOf(game) === 'A' && (
            <div className="ed-scene-row" role="img" aria-label={`${starNumber} of 4 Stars are lit`}>
              {[1, 2, 3, 4].map((n) => <img key={n} src={ED_ASSETS.tokens.star} alt="" data-lit={n <= starNumber || undefined} data-new={n === starNumber || undefined} draggable={false} />)}
            </div>
          )}
          {event.kind === 'key' && (
            <div className="ed-scene-row" role="img" aria-label={`${starNumber} of 4 Keys are home`}>
              {PLAYER_COLORS.map((color, i) => <img key={color} src={ED_ASSETS.tokens.key(color)} alt="" data-lit={i < starNumber || undefined} data-new={i === starNumber - 1 || undefined} draggable={false} />)}
            </div>
          )}
        </div>
        {event.cards && (
          <div className="ed-scene-cards">{event.cards.map((card) => <WoodblockCard key={card.id} card={card} />)}</div>
        )}
        {event.hands?.map((hand, seat) => (
          <div key={hand.name} className="ed-scene-hand">
            <b>{seat === me ? 'You' : hand.name}</b>
            <span>
              {hand.cards.map((card) => <WoodblockCard key={card.id} card={card} />)}
              {!hand.cards.length && 'No cards'}
            </span>
          </div>
        ))}
      </div>
    </CombatCutsceneModal>
  );
}
