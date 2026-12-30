import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { TurnCall } from '../../hub/partyCoach';
import { isTypingInInput } from '../../hub/useTabletopPreferences';
import { automaCardFace, PATCHWORK_ASSETS } from './assets';
import { AUTOMA_FILTER_LABEL, AUTOMA_FILTER_TEXT, AUTOMA_LEVELS, AUTOMA_NORMAL_DECK, AUTOMA_TACTICAL_DECK, automaScores, ROMAN } from './automa';
import { BONUS_7X7_POINTS, BUTTON_INCOME_SPACES, EMPTY_SQUARE_PENALTY, LEATHER_PATCH_SPACES, PATCH_BY_ID, PATCH_CATALOG, STARTING_BUTTONS } from './data';
import { PatchTileArt } from './PatchTileArt';
import { count } from './tell';
import type { PatchDef } from './types';

export type HelpTarget = { kind: 'rules' } | { kind: 'patches' } | { kind: 'automa' } | { kind: 'patch'; patchId: string };

const { tokens } = PATCHWORK_ASSETS;
const Art: React.FC<{ patch: PatchDef; size: number }> = ({ patch: p, size }) => (
  <PatchTileArt cells={p.cells} color={p.color} accent={p.accent} pattern={p.pattern} buttonIncome={p.buttonIncome} cellSize={size} />
);

const RULES: ReadonlyArray<{ title: string; text: string; image?: string }> = [
  { title: 'How you win', text: `You both start with an empty cloth of 9 by 9 squares and ${STARTING_BUTTONS} buttons. At the end, every button is 1 point, and every square that is still empty costs ${EMPTY_SQUARE_PENALTY} points. The most points win.`, image: tokens.button5 },
  { title: 'On your turn: buy a patch', text: 'Take one of the three patches on offer. Pay its price in buttons, turn it or flip it over as you like, and sew it on empty squares of your cloth. Then your token moves as many spaces as the clock says. The patches in front of the one you took go to the end of the row.', image: tokens.neutralSpool },
  { title: 'Or advance', text: 'Your token moves to the space right after the other one. You get one button for every space it moves. You can always do this, also when you could buy a patch.', image: tokens.button1 },
  { title: 'Who plays next', text: 'Always the one whose token is further back, so you can have several turns in a row. When both are on the same space, the token that came last lies on top and plays.', image: tokens.tokenP1 },
  { title: 'The blue buttons', text: `There are ${BUTTON_INCOME_SPACES.length} on the track. When your token passes one, every button sewn on your cloth pays you 1. The patch that you have just bought counts already.`, image: tokens.button1 },
  { title: 'The brown squares', text: `There are ${LEATHER_PATCH_SPACES.length} on the track. Whoever passes one first gets the free patch that lies there, and sews it on one empty square at once.`, image: tokens.leatherPatch },
  { title: '7 by 7', text: `Whoever first fills a square of 7 by 7 without a hole gets ${BONUS_7X7_POINTS} points. Nobody else can get them after that.`, image: tokens.bonus7x7 },
  { title: 'The end', text: 'The match is over when both tokens are on the last space. A patch or an Advance that would go further stops there, and Advance pays only for the spaces that are left. After a tie, whoever got there first wins.', image: tokens.scissors },
];

const Automa: React.FC = () => (
  <>
    <ul className="pw-rules">
      <li><div><h3>What it is</h3><p>An opponent for one player. It has no cloth and no buttons at the start. It turns over a card on each of its turns, and the card decides. You always go first. At the start, two of its 12 cards are put away unseen.</p></div></li>
      <li><div><h3>Its turn</h3><p>The big number on the card tells how many buttons it may spend. It never really pays them. If it cannot pay for any of the three patches, it moves to the space after you, without getting buttons for it. If it can pay for one, it takes it. If it can pay for more, the lines on the card decide, from the top down, until one is left. A line that would leave none is skipped.</p></div></li>
      <li><div><h3>The lines on its cards</h3><p>{(['time', 'buttons', 'size', 'neutral'] as const).map((f) => <span key={f}><b>{AUTOMA_FILTER_LABEL[f]}:</b> {AUTOMA_FILTER_TEXT[f]} </span>)}</p></div></li>
      <li><div><h3>Blue buttons and brown squares</h3><p>At a blue button it gets the number at the bottom right of its card. A free patch that it passes first goes on its pile without buttons. When its cards are used up, all 12 are shuffled again.</p></div></li>
      <li><div><h3>7 by 7</h3><p>The red rosette on the track marks the space where it gets the 7 points, unless you have filled a square of 7 by 7 before.</p></div></li>
      <li><div><h3>Its five levels</h3><p>{AUTOMA_LEVELS.map((l) => <span key={l.level}><b>{ROMAN[l.level]} {l.name}:</b> the rosette lies {count(l.spacesFromEnd, 'space')} before the end, and it scores {automaScores(l)}.<br /></span>)}</p></div></li>
    </ul>
    <h3>Its 24 cards</h3>
    {[{ label: 'Normal cards', cards: AUTOMA_NORMAL_DECK }, { label: 'Open cards: the back shows how much the next one may spend', cards: AUTOMA_TACTICAL_DECK }].map((deck) => (
      <div key={deck.label}>
        <p>{deck.label}</p>
        <div className="pw-gallery">
          {deck.cards.map((c) => <img key={c.number} src={automaCardFace(c.number)} alt={`Card ${c.number}: ${count(c.buttons, 'button')}, ${c.income} at a blue button`} loading="lazy" draggable={false} />)}
        </div>
      </div>
    ))}
    <p>Patchwork Automa by Lines J. Hutter and Morten Monrad Pedersen (Automa Factory), © 2018 Lookout Games.</p>
  </>
);

const Patch: React.FC<{ patch: PatchDef }> = ({ patch }) => (
  <div className="pw-one-patch">
    <div><Art patch={patch} size={44} /></div>
    <ul>
      <li>{patch.buttonCost ? `It costs ${count(patch.buttonCost, 'button')}.` : 'It costs nothing.'}</li>
      <li>Your token then moves {count(patch.timeCost, 'space')}.</li>
      <li>{patch.buttonIncome ? `It has ${count(patch.buttonIncome, 'button')} sewn on: ${patch.buttonIncome === 1 ? 'that is 1 more' : `that is ${patch.buttonIncome} more`} for you at every blue button on the track.` : 'It has no buttons sewn on.'}</li>
      <li>It covers {count(patch.cells.length, 'square')}, and saves you the {patch.cells.length * EMPTY_SQUARE_PENALTY} points that they would cost if they stayed empty.</li>
    </ul>
  </div>
);

/** All the rules, all patches, or one of them. */
export const PatchworkHelpCard: React.FC<{ target: HelpTarget; automa?: boolean; onClose: () => void }> = ({ target, automa = false, onClose }) => {
  const [tab, setTab] = useState<HelpTarget['kind']>(target.kind);
  const patch = target.kind === 'patch' ? PATCH_BY_ID[target.patchId] : null;
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isTypingInInput(e) || e.key !== 'Escape') return;
      e.preventDefault();
      e.stopPropagation();
      onClose();
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [onClose]);
  const tabs: Array<[HelpTarget['kind'], string]> = [...(patch ? [['patch', patch.name] as [HelpTarget['kind'], string]] : []), ['rules', 'The rules'], ['patches', 'All patches'], ...(automa || target.kind === 'automa' ? [['automa', 'Automa'] as [HelpTarget['kind'], string]] : [])];
  return (
    <div className="pw-modal-backdrop" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="pw-modal" role="dialog" aria-modal="true" aria-label="All the rules of Patchwork">
        <div className="pw-modal-head">
          <h2>Patchwork</h2>
          <button type="button" className="pw-close" onClick={onClose} aria-label="Close: All the rules"><X size={20} /></button>
        </div>
        <TurnCall onBack={onClose} />
        <div className="pw-modal-tabs" role="tablist">
          {tabs.map(([id, label]) => <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)}>{label}</button>)}
        </div>
        <div className="pw-modal-body" key={tab}>
          {tab === 'patch' && patch && <Patch patch={patch} />}
          {tab === 'rules' && <ul className="pw-rules">{RULES.map((rule) => <li key={rule.title}><img src={rule.image} alt="" /><div><h3>{rule.title}</h3><p>{rule.text}</p></div></li>)}</ul>}
          {tab === 'automa' && <Automa />}
          {tab === 'patches' && (
            <ul className="pw-catalog">
              {PATCH_CATALOG.map((p) => (
                <li key={p.id}>
                  <div><Art patch={p} size={18} /></div>
                  <b>{p.name}</b>
                  <small>{count(p.buttonCost, 'button')}, {count(p.timeCost, 'space')}</small>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
};
