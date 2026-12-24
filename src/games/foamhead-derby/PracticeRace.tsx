import React, { useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { announce, liveText } from './commentary';
import { applyDerby, createDerby } from './engine';
import { FlipPad } from './FlipPad';
import { isFaceDown, SHOW_PACE, useRacePlayback } from './playback';
import { RaceStage } from './RaceStage';
import type { DerbyState, MascotId, MoveKind } from './types';

/* A race against nobody, to learn what the cards do while the others are still joining. Every card is a real one. */

const LESSONS: readonly [move: MoveKind, steps: number, who: MascotId, lesson: string][] = [
  ['run', 5, 'lefty', 'Run cards move a mascot forward. Halfway already!'],
  ['run', 3, 'conrad', 'Every mascot has its own cards. Conrad is slow but steady.'],
  ['slip', 0, 'lefty', 'Down he goes! His next run is spent getting up.'],
  ['run', 4, 'lefty', 'See? That was his Run 4, and all he did was get up.'],
  ['shove', 2, 'conrad', 'Barge: a run that knocks over everybody on the way.'],
  ['spin', 0, 'dolores', 'Dizzy: her next run goes the wrong way.'],
  ['run', 2, 'dolores', 'Bonk! Straight into the back wall.'],
  ['run', 7, 'fern', 'Fern is slow, but has one huge sprint. That was it!'],
  ['run', 3, 'fern', 'First over the line! Bets on Fern pay the big number now.'],
  ['run', 3, 'conrad', 'The race goes on, because second place pays a little, too.'],
  ['run', 2, 'conrad', 'Conrad is second, and the race is over. That’s all there is to it!'],
];

export function practiceTable(seed = 7): DerbyState {
  const table = createDerby([{ name: 'You', isAi: false }, { name: 'Coach', isAi: true }], seed);
  return {
    ...table,
    phase: 'racing',
    flipper: 'p1',
    // One spare card keeps the last lesson from ending in overtime.
    deck: [...LESSONS, ['run', 1, 'conrad', ''] as const].map(([move, steps, who], i) => ({ id: `t${i}`, move, steps, who, by: null })),
  };
}

const PRACTICE_PACE = { ...SHOW_PACE, hold: 450, tense: 250, read: 1000, win: 2600, finish: 2200, settle: 300 };

export const PracticeRace: React.FC<{ onDone: () => void }> = ({ onDone }) => {
  const [table, setTable] = useState(practiceTable);
  const [holding, setHolding] = useState(false);
  const view = useRacePlayback(table, PRACTICE_PACE)!;
  const flips = table.flipsThisRace;
  const done = flips >= LESSONS.length;
  const lesson = flips > 0 ? LESSONS[flips - 1][3] : 'Hold the card, then let go to flip it.';
  // The lesson comes after the mascot has run, or there would be nothing to look forward to.
  const text = view.flip && view.step?.beat ? announce(view.flip, view.step).text
    : view.flip && view.stage === 'read' ? liveText(view.flip.card, view.flip.before)
    : isFaceDown(view) ? 'What will it be?' : lesson;
  return (
    <div className="fd-practice">
      <RaceStage state={table} view={view} size="phone" holder={holding ? 'p1' : null} cheers={[]} cheered={{}} meId="p1" />
      <p role="status"><span>{text}</span></p>
      {done && !view.busy ? (
        <div className="fd-again">
          <button type="button" className="fd-btn is-go" onClick={onDone}>Got it</button>
          <button type="button" className="fd-btn" onClick={() => setTable(practiceTable(table.seed + 1))}><RotateCcw size={17} /> Once more</button>
        </div>
      ) : (
        <FlipPad
          disabled={view.busy}
          onHold={setHolding}
          onFlip={() => setTable((t) => ({ ...applyDerby(t, { type: 'FLIP', playerId: 'p1' }), flipper: 'p1' }))}
        />
      )}
    </div>
  );
};
