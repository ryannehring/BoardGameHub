import React, { useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { announce, liveText } from './commentary';
import { applyDerby, createDerby } from './engine';
import { FlipPad } from './FlipPad';
import { isFaceDown, SHOW_PACE, useRacePlayback } from './playback';
import { RaceStage } from './RaceStage';
import type { DerbyState, RaceCard } from './types';

/* A quick interactive demo showing real Hot Streak cards: swerve, collision, turn around, green multi-card, knockout DQ. */

const LESSONS: readonly { card: Omit<RaceCard, 'id' | 'by'>; note: string }[] = [
  { card: { artKey: 'hurley-3', kind: 'move', who: 'hurley', steps: 3, swerve: null }, note: 'Number cards move forward that many spaces.' },
  { card: { artKey: 'gobbler-swerve3', kind: 'move', who: 'gobbler', steps: 3, swerve: 'right' }, note: 'Gobbler moves 3 then swerves right into Hurley — collision!' },
  { card: { artKey: 'hurley-fall', kind: 'fall', who: 'hurley', steps: 0, swerve: null }, note: 'Fallen + Fall Down again = KNOCKOUT DQ!' },
  { card: { artKey: 'dangle-turn', kind: 'turn', who: 'dangle', steps: 0, swerve: null }, note: 'Turn Around reverses all future moves, stars, and swerves!' },
  { card: { artKey: 'dangle-swerve2', kind: 'move', who: 'dangle', steps: 2, swerve: 'left' }, note: 'Moving backward, Dangle swerves the OPPOSITE way (toward Mum)!' },
  { card: { artKey: 'green-rec3', kind: 'green_recover_move', who: null, steps: 3, swerve: null }, note: 'Green cards recover & move ALL mascots — no collisions, no finishing!' },
  { card: { artKey: 'mum-star', kind: 'star', who: 'mum', steps: 0, swerve: null }, note: 'Star dashes to the next star ahead — even across the finish line!' },
];

export function practiceTable(seed = 7): DerbyState {
  const table = createDerby([{ name: 'You', isAi: false }, { name: 'Coach', isAi: true }], seed);
  return {
    ...table,
    phase: 'racing',
    autoFlip: false,
    flipper: 'p1',
    activeSideBet: 'any_dq',
    deck: [
      ...LESSONS.map((l, i) => ({ ...l.card, id: `p${i}`, by: null })),
      { artKey: 'gobbler-star', kind: 'star', who: 'gobbler', steps: 0, swerve: null, id: 'p_end', by: null },
    ],
  };
}

const PRACTICE_PACE = { ...SHOW_PACE, hold: 380, read: 950, settle: 260 };

export const PracticeRace: React.FC<{ onDone: () => void }> = ({ onDone }) => {
  const [table, setTable] = useState(practiceTable);
  const [holding, setHolding] = useState(false);
  const view = useRacePlayback(table, PRACTICE_PACE)!;
  const flips = table.flipsThisRace;
  const done = flips >= LESSONS.length;
  const lesson = flips > 0 ? LESSONS[flips - 1].note : 'Hold the card, then let go to flip it.';
  const text =
    view.flip && view.step?.beat
      ? announce(view.flip, view.step).text
      : view.flip && view.stage === 'read'
      ? liveText(view.flip.card, view.flip.before)
      : isFaceDown(view)
      ? 'Flipping…'
      : lesson;

  return (
    <div className="fd-practice">
      <RaceStage
        state={table}
        view={view}
        size="phone"
        holder={holding ? 'p1' : null}
        cheers={[]}
        cheered={{}}
        meId="p1"
      />
      <p role="status"><span>{text}</span></p>
      {done && !view.busy ? (
        <div className="fd-again">
          <button type="button" className="fd-btn is-go" onClick={onDone}>Got it!</button>
          <button type="button" className="fd-btn" onClick={() => setTable(practiceTable(table.seed + 1))}>
            <RotateCcw size={17} /> Replay demo
          </button>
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
