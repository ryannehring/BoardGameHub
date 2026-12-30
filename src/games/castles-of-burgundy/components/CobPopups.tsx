import React from 'react';
import { CombatCutsceneModal } from '../../../hub/CombatCutsceneShell';
import { count, describeTile, tileWords } from '../cobEngine';
import { Dialog } from '../CobExpansions';
import { DieFaceSvg, GoodsCrateBadge, HexTileSvg } from '../CobIcons';
import { goodsWord } from '../data';
import { toldTo, type ScoreStory } from '../turnWords';
import type { CobGameState, CobLogEntry, HexTile } from '../types';
import type { CobShow } from '../useCobShow';

/** A new round: the white die says which depot gets the goods, and they fly there. */
export const RoundStage: React.FC<{ show: CobShow }> = ({ show: { roundAnim, flightOriginRef } }) => {
  if (!roundAnim) return null;
  const { phaseLetter, roundInPhase, whiteDie, good, stage, flight } = roundAnim;
  return (
    <>
      <div className="cob-round-stage" role="status">
        <div className="cob-parchment-panel">
          <DieFaceSvg value={whiteDie} color="#fbf3dc" size={54} rollKey={roundAnim.key} durationMs={800} />
          <p>
            <b className="font-display">Phase {phaseLetter}, round {roundInPhase} of 5</b>
            {stage === 'rolling' ? 'Everybody rolls the dice …' : good ? `A ${whiteDie}! New ${goodsWord(good.colorIndex)} for depot\u00A0${whiteDie}.` : `The white die shows ${whiteDie}.`}
          </p>
          {good && <div ref={flightOriginRef} style={{ opacity: stage === 'rolling' ? 1 : 0 }}><GoodsCrateBadge colorIndex={good.colorIndex} size={42} /></div>}
        </div>
      </div>
      {stage === 'flying' && good && flight && (
        <div
          className="cob-flight"
          style={{
            transform: flight.started
              ? `translate3d(${flight.endX - 21}px, ${flight.endY - 21}px, 0) scale(0.62) rotate(360deg)`
              : `translate3d(${flight.startX - 21}px, ${flight.startY - 21}px, 0) scale(1.18) rotate(0deg)`,
          }}
        >
          <GoodsCrateBadge colorIndex={good.colorIndex} size={42} />
        </div>
      )}
    </>
  );
};

const Parts: React.FC<{ story: ScoreStory }> = ({ story: { parts, total } }) => (
  <ul className="cob-parts">
    {parts.map((p, i) => <li key={i}><b>+{p.points}</b> {p.why}</li>)}
    {parts.length > 1 && <li className="is-sum"><b>{total}</b> points together</li>}
  </ul>
);

const pointsWord = (n: number) => count(n, 'point');
const whatFor = ({ tile, goods }: ScoreStory) => (tile ? `placed ${tileWords(tile)}` : goods ? `sold ${goodsWord(goods)}` : 'got points');

/** Why somebody got so many points, for everybody to see. */
export const ScoreScene: React.FC<{ show: CobShow; name: string; onDisable: () => void }> = ({ show: { story, peek, setPeek, closeStory }, name, onDisable }) => {
  if (!story?.scene) return null;
  return (
    <CombatCutsceneModal
      kicker={`${name} ${whatFor(story)}`} title={name === 'You' ? `${pointsWord(story.total)} for you!` : `${pointsWord(story.total)} for ${name}!`} accentColor="#d97706"
      autoCloseMs={2600 + 1200 * story.parts.length} peekBoard={peek} onTogglePeek={() => setPeek(!peek)} onClose={closeStory} onDisableCutscenes={() => { onDisable(); closeStory(); }}
    >
      <div className="cob-scene">
        {story.tile ? <HexTileSvg tile={story.tile} size={150} /> : story.goods && <GoodsCrateBadge colorIndex={story.goods} size={120} />}
        <Parts story={story} />
      </div>
    </CombatCutsceneModal>
  );
};

/** The same in small: on the phone of whoever got them, or on the TV for 1 to 3 points. */
export const ScoreCard: React.FC<{ show: CobShow; name: string; tv?: boolean }> = ({ show: { story, closeStory }, name, tv }) => {
  if (!story || story.scene) return null;
  const body = (
    <>
      <strong>+{pointsWord(story.total)}{name === 'You' ? '' : ` for ${name}`}</strong>
      <Parts story={story} />
    </>
  );
  return tv ? (
    <div className="cob-parchment-panel cob-score-card" role="status">{body}</div>
  ) : (
    <button type="button" className="cob-parchment-panel cob-score-card" onClick={closeStory} aria-label={`${pointsWord(story.total)} for ${name}. Tap to close.`}>{body}</button>
  );
};

/** No room for one more tile. While it is still a plan, it can be called off. */
export const StorageFullDialog: React.FC<{
  tile: HexTile;
  storage: readonly (HexTile | null)[];
  onGiveUp: (index: number) => void;
  /** Only as long as nothing has been paid. */
  onCancel?: () => void;
  /** Afterwards, the new tile can be given up instead. */
  onGiveUpNew?: () => void;
}> = ({ tile, storage, onGiveUp, onCancel, onGiveUpNew }) => (
  <Dialog title="Your storage is full" onClose={onCancel} peekable={!onCancel}>
    <div className="cob-full-new">
      <HexTileSvg tile={tile} size={84} label={false} />
      <p>To take {tileWords(tile)} you give up a stored tile. It is out of the game. Which one?</p>
    </div>
    <div className="cob-full-choices">
      {storage.slice(0, 3).map((t, i) => t && (
        <button key={t.id} type="button" className="cob-parchment-inset" onClick={() => onGiveUp(i)}>
          <HexTileSvg tile={t} size={72} label={false} />
          <span>Give up<b>{describeTile(t)}</b></span>
        </button>
      ))}
    </div>
    {onCancel && <button type="button" className="cob-btn-parchment" onClick={onCancel}>Cancel, and keep all three</button>}
    {onGiveUpNew && <button type="button" className="cob-btn-parchment" onClick={onGiveUpNew}>Give up {tileWords(tile)} instead</button>}
  </Dialog>
);

/** Everything that happened, the newest first, with a heading for each round. */
export const CobLog: React.FC<{ state: CobGameState; log: readonly CobLogEntry[]; me: string | null }> = ({ state, log, me }) => (
  <ol className="cob-log">
    {log.map((e, i) => (
      <li key={e.id} data-kind={e.category}>
        {(log[i - 1]?.phase !== e.phase || log[i - 1]?.round !== e.round) && <h4>Phase {e.phase}, round {e.round}</h4>}
        {toldTo(state, e, me)}
      </li>
    ))}
  </ol>
);

export const LogDialog: React.FC<{ state: CobGameState; log: readonly CobLogEntry[]; me: string | null; onClose: () => void }> = ({ onClose, ...log }) => (
  <Dialog title="What happened" onClose={onClose}><CobLog {...log} /></Dialog>
);
