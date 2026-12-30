import React, { useEffect, useState } from 'react';
import { CoachTip, type FirstTimeTips } from '../../../hub/partyCoach';
import { guardianDef, playerOnSite } from '../engine/arnakEngine';
import type { ArnakState } from '../types';

/** Where a player's own camp is: under the hand on a phone beside a TV, in its own tab on a phone, else behind their tent. */
export type CampSpot = 'hand' | 'tab' | 'tent';
const USE_THEM: Record<CampSpot, string> = {
  hand: 'You find them below your cards.',
  tab: 'Open your Camp to use them.',
  tent: 'Tap your tent to use them.',
};
const IDOL_SLOTS: Record<CampSpot, string> = {
  hand: 'Below your cards are slots for idols',
  tab: 'Your Camp has slots for idols',
  tent: 'Tap your tent: it has slots for idols',
};

/** The first time something new comes up on this device: a short word about it, and only one in every turn. */
export const ArnakTip: React.FC<{
  state: ArnakState;
  me: number | null;
  /** The player is free to act, and nothing else is on the screen. */
  free: boolean;
  tips: FirstTimeTips;
  camp: CampSpot;
}> = ({ state, me, free, tips, camp }) => {
  const [last, setLast] = useState<{ id: string; turn: number } | null>(null);
  const turn = state.turnNo ?? 0;
  const p = me === null ? null : state.players[me];
  const beside = state.board.sites.find((s) => s.guardian && me !== null && playerOnSite(s, me))?.guardian;

  const all: { id: string; when: boolean; title: string; text: string }[] = p && free ? [
    {
      id: 'guardian',
      when: Boolean(beside) && !state.turn.mainDone,
      title: beside ? `The ${guardianDef(beside).name} is beside you` : '',
      text: 'Tap its site to see its price. Overcome it for 5 points and a bonus. If it is still there when the round ends, you get a Fear card: minus 1 point.',
    },
    {
      id: 'assistant',
      when: p.assistants.length > 0,
      title: 'You have an assistant',
      text: `They help you once in every round. ${USE_THEM[camp]} With a ⚡ that is free, on top of your action.`,
    },
    {
      id: 'idol',
      when: p.idols > 0,
      title: 'You have an idol',
      text: `It is worth 3 points. ${IDOL_SLOTS[camp]}. Put one in, for free, and pick a reward. Then only the points written in that slot are gone.`,
    },
    {
      id: 'start',
      when: state.round === 1 && !state.turn.mainDone,
      title: 'Your first action',
      text: `${camp === 'hand' ? 'Open the Map and tap a site that glows' : 'Tap a site that glows'}: your archaeologist goes there and brings what the picture shows. A card from your hand pays the way. Cards with a ⚡ are free, before or after.`,
    },
    {
      id: 'fear',
      when: p.hand.some((c) => c.id === 'fear'),
      title: 'A Fear card in your hand',
      text: 'It does nothing, and costs you 1 point at the end. Use it to pay a boot 🥾 on a way. If a reward lets you exile a card, take this one.',
    },
  ] : [];
  const tip = all.find((t) => t.when && tips.isNew(t.id));
  const shown = tip && (last?.turn !== turn || last.id === tip.id) ? tip : null;
  useEffect(() => {
    if (shown) setLast({ id: shown.id, turn });
  }, [shown?.id, turn]);
  if (!shown) return null;
  return (
    <div className="arnak-tip tc-theme" data-theme="temple">
      <CoachTip tips={tips} id={shown.id} title={shown.title}>
        {shown.text}
      </CoachTip>
    </div>
  );
};
