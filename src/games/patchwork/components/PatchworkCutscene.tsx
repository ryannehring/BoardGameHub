import React from 'react';
import {
  CombatCutsceneModal,
  type CombatantPanelData,
} from '../../../hub/CombatCutsceneShell';
import { ROMAN } from '../automa';
import { automaCardFace, PATCHWORK_ASSETS } from '../assets';
import { BONUS_7X7_POINTS, TRACK_LAST_SPACE } from '../data';
import { computeScoreBreakdown, getOpponentId } from '../engine';
import type { PatchworkEvent, PatchworkState, PlayerId } from '../types';

export interface PatchworkCutsceneProps {
  gameState: PatchworkState;
  activeCutscene: PatchworkEvent;
  peekBoard: boolean;
  setPeekBoard: React.Dispatch<React.SetStateAction<boolean>>;
  setCutscenesEnabled: (val: boolean) => void;
  onClose: () => void;
}

export const PatchworkCutscene: React.FC<PatchworkCutsceneProps> = ({
  gameState,
  activeCutscene,
  peekBoard,
  setPeekBoard,
  setCutscenesEnabled,
  onClose,
}) => {
  if (activeCutscene.kind === 'seven-by-seven') {
    const claimant = gameState.players[activeCutscene.playerId];
    const opponent = gameState.players[getOpponentId(activeCutscene.playerId)];
    const left: CombatantPanelData = {
      roleLabel: 'MASTER QUILTER',
      name: claimant.name,
      sublabel: `Completed 7×7 square at ${String.fromCharCode(65 + activeCutscene.anchor.col)}${activeCutscene.anchor.row + 1}`,
      accentColor: claimant.color,
      imageUrl:
        claimant.id === 'p1'
          ? PATCHWORK_ASSETS.tokens.tokenP1
          : PATCHWORK_ASSETS.tokens.tokenP2,
      stats: [
        { label: 'Bonus', value: `+${BONUS_7X7_POINTS} pts`, tone: 'gold' },
        { label: 'Buttons', value: String(claimant.buttons), tone: 'good' },
      ],
      stamp: { text: '7×7 CLAIMED', tone: 'gold' },
    };
    const right: CombatantPanelData = {
      roleLabel: 'SPECIAL BONUS TILE',
      name: '7×7 Prize Rosette',
      sublabel: `Worth +${BONUS_7X7_POINTS} buttons at final scoring`,
      accentColor: '#e11d48',
      imageUrl: PATCHWORK_ASSETS.tokens.bonus7x7,
      stats: [
        { label: 'Rival', value: opponent.name, tone: 'neutral' },
        gameState.automa?.playerId === opponent.id
          ? { label: 'Automa marker', value: 'Removed', tone: 'neutral' }
          : {
              label: 'Rival Filled',
              value: `${computeScoreBreakdown(opponent).filledSpaces}/81`,
              tone: 'neutral',
            },
      ],
    };
    return (
      <CombatCutsceneModal
        kicker="SPECIAL BONUS TILE"
        title={`${claimant.name} Claims the 7×7 Bonus!`}
        subtitle="First tailor to fill a contiguous 7×7 quilt square earns +7 end-game buttons."
        accentColor="#f59e0b"
        peekBoard={peekBoard}
        onTogglePeek={() => setPeekBoard((p) => !p)}
        onDisableCutscenes={() => setCutscenesEnabled(false)}
        onClose={onClose}
        leftSide={left}
        rightSide={right}
        centerBadge={{ primary: '+7 PTS', secondary: 'ROSETTE', tone: 'gold' }}
      />
    );
  }

  if (activeCutscene.kind === 'automa-bonus') {
    const bot = gameState.players[activeCutscene.playerId];
    const human = gameState.players[getOpponentId(activeCutscene.playerId)];
    const cardNo = gameState.automa?.lastDecision?.cardNumber ?? null;
    return (
      <CombatCutsceneModal
        kicker="SPECIAL BONUS TILE"
        title={`${bot.name} Takes the 7×7 Tile`}
        subtitle={`${bot.name} reached the marker on Space ${activeCutscene.markerSpace} before ${human.name === 'You' ? 'you' : human.name} covered a 7×7 square.`}
        accentColor="#f59e0b"
        peekBoard={peekBoard}
        onTogglePeek={() => setPeekBoard((p) => !p)}
        onDisableCutscenes={() => setCutscenesEnabled(false)}
        onClose={onClose}
        leftSide={{
          roleLabel: 'AUTOMA',
          name: bot.name,
          sublabel: `Space ${bot.timePos} / ${TRACK_LAST_SPACE}`,
          accentColor: bot.color,
          imageUrl: cardNo ? automaCardFace(cardNo) : PATCHWORK_ASSETS.tokens.tokenP2,
          stats: [
            { label: 'Bonus', value: `+${BONUS_7X7_POINTS} pts`, tone: 'gold' },
            { label: 'Marker', value: `Space ${activeCutscene.markerSpace}`, tone: 'neutral' },
          ],
          stamp: { text: '7×7 TAKEN', tone: 'gold' },
        }}
        rightSide={{
          roleLabel: 'SPECIAL BONUS TILE',
          name: '7×7 Prize Rosette',
          sublabel: `Worth +${BONUS_7X7_POINTS} points to ${bot.name} at the end`,
          accentColor: '#e11d48',
          imageUrl: PATCHWORK_ASSETS.tokens.bonus7x7,
          stats: [
            {
              label: `${human.name === 'You' ? 'Your' : `${human.name}'s`} quilt`,
              value: `${computeScoreBreakdown(human).filledSpaces}/81`,
              tone: 'neutral',
            },
          ],
        }}
        centerBadge={{ primary: '+7 PTS', secondary: 'AUTOMA', tone: 'gold' }}
      />
    );
  }

  if (activeCutscene.kind === 'income-harvest') {
    const earner = gameState.players[activeCutscene.playerId];
    const earnerIsAutoma = gameState.automa?.playerId === earner.id;
    const automaCardNo = earnerIsAutoma ? gameState.automa?.lastDecision?.cardNumber ?? null : null;
    const left: CombatantPanelData = {
      roleLabel: 'TAILOR',
      name: earner.name,
      sublabel: `Space ${earner.timePos} / ${TRACK_LAST_SPACE}`,
      accentColor: earner.color,
      imageUrl:
        earner.id === 'p1'
          ? PATCHWORK_ASSETS.tokens.tokenP1
          : PATCHWORK_ASSETS.tokens.tokenP2,
      stats: [
        earnerIsAutoma
          ? {
              label: 'Card income',
              value: `+${activeCutscene.incomeEarned / Math.max(1, activeCutscene.triggersCrossed)}/marker`,
              tone: 'gold',
            }
          : { label: 'Income Rate', value: `+${earner.buttonIncome}/trigger`, tone: 'gold' },
        { label: 'Purse', value: `${activeCutscene.totalButtons} buttons`, tone: 'good' },
      ],
    };
    if (automaCardNo) left.imageUrl = automaCardFace(automaCardNo);
    const right: CombatantPanelData = {
      roleLabel: 'BUTTON HARVEST',
      name: `+${activeCutscene.incomeEarned} Buttons Collected`,
      sublabel:
        activeCutscene.triggersCrossed > 1
          ? `${activeCutscene.triggersCrossed} button markers crossed`
          : earnerIsAutoma
          ? `Automa card #${automaCardNo ?? '?'} pays out`
          : 'Sewn quilt buttons paid out',
      accentColor: '#3b82f6',
      imageUrl: PATCHWORK_ASSETS.tokens.button5,
      stamp: { text: `+${activeCutscene.incomeEarned} BUTTONS`, tone: 'gold' },
    };
    return (
      <CombatCutsceneModal
        kicker="BUTTON INCOME HARVEST"
        title={`${earner.name} Harvests +${activeCutscene.incomeEarned} Buttons!`}
        subtitle={
          earnerIsAutoma
            ? "Automa's income is the number at the bottom right of its current card."
            : 'Every button sewn onto your quilt pays out when crossing a button marker.'
        }
        accentColor="#60a5fa"
        peekBoard={peekBoard}
        onTogglePeek={() => setPeekBoard((p) => !p)}
        onDisableCutscenes={() => setCutscenesEnabled(false)}
        onClose={onClose}
        leftSide={left}
        rightSide={right}
        centerBadge={{
          primary: `+${activeCutscene.incomeEarned}`,
          secondary: 'BUTTONS',
          tone: 'info',
        }}
      />
    );
  }

  if (activeCutscene.kind === 'game-finished') {
    const p1 = gameState.players.p1;
    const p2 = gameState.players.p2;
    const s1 = activeCutscene.scores.p1;
    const s2 = activeCutscene.scores.p2;
    const winner = gameState.players[activeCutscene.winnerId];

    const makeSide = (pid: PlayerId): CombatantPanelData => {
      const pl = gameState.players[pid];
      const sc = activeCutscene.scores[pid];
      const won = activeCutscene.winnerId === pid;
      if (sc.automa) {
        return {
          roleLabel: won ? 'AUTOMA WINS' : 'AUTOMA',
          name: pl.name,
          sublabel: `Level ${ROMAN[sc.automa.level]} · ${sc.automa.patchesWithButtons} patches with buttons`,
          accentColor: pl.color,
          imageUrl: PATCHWORK_ASSETS.tokens.tokenP2,
          stats: [
            { label: '7×7 Tile', value: `+${sc.sevenBySevenBonus}`, tone: 'gold' },
            { label: 'Buttons', value: `+${sc.automa.buttonPoints}`, tone: 'good' },
            {
              label: 'Patches',
              value: `+${sc.automa.patchPoints + sc.automa.patchButtonPoints}`,
              tone: 'good',
            },
            { label: 'Final Score', value: `${sc.finalScore} pts`, tone: won ? 'gold' : 'neutral' },
          ],
          stamp: won ? { text: 'VICTORY', tone: 'victory' } : undefined,
        };
      }
      return {
        roleLabel: won ? 'GRAND QUILTER' : 'CHALLENGER',
        name: pl.name,
        sublabel: `${sc.filledSpaces}/81 quilt squares stitched`,
        accentColor: pl.color,
        imageUrl:
          pid === 'p1'
            ? PATCHWORK_ASSETS.tokens.tokenP1
            : PATCHWORK_ASSETS.tokens.tokenP2,
        stats: [
          { label: 'Buttons', value: `+${sc.buttons}`, tone: 'good' },
          { label: '7×7 Bonus', value: `+${sc.sevenBySevenBonus}`, tone: 'gold' },
          { label: `Empty (${sc.emptySpaces})`, value: `−${sc.emptyPenalty}`, tone: 'bad' },
          { label: 'Final Score', value: `${sc.finalScore} pts`, tone: won ? 'gold' : 'neutral' },
        ],
        stamp: won ? { text: 'VICTORY', tone: 'victory' } : undefined,
      };
    };

    return (
      <CombatCutsceneModal
        stay
        kicker="FINAL QUILT SCORING"
        title={winner.name === 'You' ? 'You Win Patchwork!' : `${winner.name} Wins Patchwork!`}
        subtitle={
          activeCutscene.tiebreakerUsed
            ? `Tied at ${s1.finalScore} pts — ${winner.name} wins the tiebreaker by reaching Space 53 first!`
            : `Final score: ${p1.name} ${s1.finalScore} pts vs ${p2.name} ${s2.finalScore} pts.`
        }
        accentColor="#f59e0b"
        peekBoard={peekBoard}
        onTogglePeek={() => setPeekBoard((p) => !p)}
        onDisableCutscenes={() => setCutscenesEnabled(false)}
        onClose={onClose}
        continueLabel="View Final Quilts"
        leftSide={makeSide('p1')}
        rightSide={makeSide('p2')}
        centerBadge={{
          primary: `${s1.finalScore} : ${s2.finalScore}`,
          secondary: 'FINAL SCORE',
          tone: 'gold',
        }}
      />
    );
  }

  return null;
};
