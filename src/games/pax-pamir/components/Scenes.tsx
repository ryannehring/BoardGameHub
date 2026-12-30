import React, { useEffect, useRef, useState } from 'react';
import { CombatCutsceneModal } from '../../../hub/CombatCutsceneShell';
import { useSteps } from '../../../hub/useSteps';
import { COALITION_NAME, COALITIONS, PRINTED_IMAGE } from '../data';
import { PAX_PAMIR_CUTOUT_ASSETS as ART } from '../paxPamirCutoutAssets';
import { basisText, battleMs, battleWords, CHECK_STAYS_MS, checkSteps, countsText, STRIKE_MS, verdictText } from '../tell';
import type { DominanceReport, Hit, LastBattle, PamirState } from '../types';
import { seatCylinderSrc } from '../viewHelpers';
import { listed, SIDE } from '../words';

interface SceneProps {
  game: PamirState;
  me: number | null;
  peek: boolean;
  onPeek: () => void;
  /** No more of these scenes on this device. */
  onOff: () => void;
  onClose: () => void;
}

/** The three sides are counted, one sentence says what it means, and then each player gets their points. */
export const CheckScene: React.FC<SceneProps & { report: DominanceReport }> = ({ game, me, report, peek, onPeek, onOff, onClose }) => {
  const steps = checkSteps(report);
  const last = steps.length - 1;
  const [at, jump] = useSteps('pax.check', `${game.seed}-${report.checkNumber}`, steps);
  const { coalitionBlocks: blocks, dominantCoalition: dominant } = report;
  const verdict = COALITIONS.length;
  // Whoever gets the most comes last.
  const awards = [...report.awards].sort((a, b) => a.vpDelta - b.vpDelta || a.basis - b.basis);
  const told = at === last;
  // With many players it is longer than a small phone: the newest line stays in sight.
  const ranks = useRef<HTMLOListElement>(null);
  useEffect(() => {
    [...ranks.current!.parentElement!.querySelectorAll('p:not([data-wait]), li:not([data-wait])')].at(-1)!.scrollIntoView({ block: 'nearest' });
  }, [at]);
  return (
    <CombatCutsceneModal
      className="pp-scene" kicker={report.final ? 'The last one, it counts double' : 'Now points are counted'} title="Dominance Check" accentColor="#e3c178"
      peekBoard={peek} onTogglePeek={onPeek} onDisableCutscenes={onOff} rolling={!told} autoCloseMs={CHECK_STAYS_MS}
      // The first tap only shows the rest at once.
      onClose={() => (told ? onClose() : jump(last))}
    >
      <p className="pp-scene-ask">Armies and roads on the map:</p>
      <div className="pp-counts">
        {COALITIONS.map((side, i) => (
          <span key={side} data-wait={at < i || undefined} data-top={(at >= verdict && side === dominant) || undefined}>
            <img src={ART.blocks[side]} alt="" /><b>{at >= i ? blocks[side] : '?'}</b>{COALITION_NAME[side]}
          </span>
        ))}
      </div>
      <p className="pp-scene-verdict" data-wait={at < verdict || undefined}>{verdictText(blocks, dominant, report.needed ?? 4)}</p>
      <p data-wait={at <= verdict || undefined}>{countsText(dominant)}</p>
      <ol ref={ranks} className="pp-ranks">
        {awards.map((award, i) => (
          <li key={award.seat} data-wait={at <= verdict + 1 + i || undefined} data-gets={award.vpDelta > 0 || undefined}>
            <img src={seatCylinderSrc(award.seat)} alt="" />
            <b>{award.seat === me ? 'You' : award.name}</b>
            <span>{basisText(dominant, award.basis)}</span>
            <strong>{award.vpDelta ? `+${award.vpDelta}` : '0'}</strong>
          </li>
        ))}
      </ol>
      <p data-wait={!told || undefined}>{game.over ? 'That was the end of the match.' : dominant ? 'All armies and roads leave the map now.' : 'All armies and roads stay on the map.'}</p>
    </CombatCutsceneModal>
  );
};

const imageOf = (hit: Hit) => (hit.coalition ? ART.blocks[hit.coalition] : seatCylinderSrc(hit.seat ?? 0));

/** Who hit whom, with the pieces it was about. */
export const BattleScene: React.FC<SceneProps & { battle: LastBattle }> = ({ game, me, battle, peek, onPeek, onOff, onClose }) => {
  const [struck, setStruck] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setStruck(true), STRIKE_MS);
    return () => window.clearTimeout(timer);
  }, []);
  const { title, text, after } = battleWords(game, battle, me);
  const attacker = game.players[battle.seat]!;
  const hits = battle.hits ?? [];
  const victims = [...new Set(hits.flatMap((hit) => (hit.seat === undefined ? [] : [hit.seat])))].map((seat) => (seat === me ? 'you' : game.players[seat]!.name));
  const sides = [...new Set(hits.flatMap((hit) => (hit.coalition ? [SIDE[hit.coalition]] : [])))];
  const whom = listed([...victims.sort((a, b) => Number(b === 'you') - Number(a === 'you')), ...sides]);
  const number = /^card-(\d+)$/.exec(battle.cardId)?.[1];
  return (
    <CombatCutsceneModal
      className="pp-scene" kicker="Battle" title={title} subtitle={text} accentColor="#d98a5b" rolling={!struck} autoCloseMs={battleMs(game, battle) - STRIKE_MS}
      peekBoard={peek} onTogglePeek={onPeek} onDisableCutscenes={onOff} onClose={onClose}
      leftSide={{
        roleLabel: 'Attacks', name: attacker.id === me ? 'You' : attacker.name, sublabel: attacker.wakhan ? undefined : `for ${SIDE[attacker.loyalty]}`,
        imageUrl: number ? PRINTED_IMAGE(Number(number)) : undefined, imageFit: 'cover',
      }}
      rightSide={{
        roleLabel: 'Loses', name: whom.charAt(0).toUpperCase() + whom.slice(1),
        sprites: hits.map((hit) => ({ src: imageOf(hit), alt: hit.kind, fallen: true })),
      }}
    >
      {after.length > 0 && <ul className="pp-scene-after">{after.map((line) => <li key={line}>{line}</li>)}</ul>}
    </CombatCutsceneModal>
  );
};
