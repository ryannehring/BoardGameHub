import React from 'react';
import { CombatCutsceneModal } from '../../../hub/CombatCutsceneShell';
import { COLOR_HEX, COLOR_NAME, ED_ASSETS, ETERNAL_BY_ID, suitColors } from '../data';
import { cardImage, cardTitle, EVENT_BADGE, EventDetails, eventImage, SPECIAL_TEXT } from '../StagePanels';
import type { Card, Color, EternalState, Face } from '../types';
import type { EternalClashEvent } from '../viewHelpers';

export function WoodblockCard({
  card,
  face = 'a',
  wild,
  compact,
  short,
}: {
  card: Card;
  face?: Face;
  wild?: boolean;
  compact?: boolean;
  /** Phone lanes: a letter-and-number badge that stays readable on a narrow card. */
  short?: boolean;
}) {
  const isRare = Boolean(wild || card.kind === 'rare');
  const isDual = card.kind === 'number' && suitColors(card.suit)[0] !== suitColors(card.suit)[1];
  const imgSrc = cardImage(card);

  const [cA, cB]: [Color, Color] =
    card.kind === 'number' ? suitColors(card.suit) : ['yellow', 'yellow'];
  const leftC: Color = face === 'b' ? cB : cA;
  const rightC: Color = face === 'b' ? cA : cB;

  return (
    <div
      className={`ed-card-art${isDual && face === 'b' ? ' is-flipped' : ''}`}
      title={
        card.kind === 'ability'
          ? `${ETERNAL_BY_ID[card.eternal].name} Ability — ${ETERNAL_BY_ID[card.eternal].abilityDesc}`
          : card.kind === 'special'
          ? `${SPECIAL_TEXT[card.power].name} — ${SPECIAL_TEXT[card.power].text}`
          : isRare
          ? 'Rare Card — Wild color & number!'
          : cardTitle(card)
      }
    >
      <img
        src={imgSrc}
        alt={card.kind === 'number' ? `${card.suit} ${card.n}` : card.kind}
        draggable={false}
      />
      {!compact && short && (
        <span className="ed-card-badge is-short">
          {wild || card.kind === 'rare'
            ? 'Wild'
            : card.kind !== 'number'
            ? card.kind === 'ability'
              ? ETERNAL_BY_ID[card.eternal].name
              : card.kind === 'skull'
              ? 'Skull'
              : 'Key'
            : isDual
            ? `${COLOR_NAME[leftC][0]}|${COLOR_NAME[rightC][0]} ${card.n}`
            : `${COLOR_NAME[leftC][0]} ${card.n}`}
        </span>
      )}
      {!compact && !short && (
        <span className="ed-card-badge">
          {card.kind === 'ability'
            ? wild
              ? `${ETERNAL_BY_ID[card.eternal].name} (Wild)`
              : ETERNAL_BY_ID[card.eternal].name
            : card.kind === 'skull' || card.kind === 'special'
            ? cardTitle(card)
            : isRare || card.kind !== 'number'
            ? 'RARE (Wild)'
            : isDual
            ? `${COLOR_NAME[leftC][0]}|${COLOR_NAME[rightC][0]} · ${card.n}`
            : `${COLOR_NAME[leftC]} ${card.n}`}
        </span>
      )}
    </div>
  );
}

export function EternalCutscene({
  game,
  clash,
  peek,
  footer,
  onPeek,
  onDisable,
  onClose,
}: {
  game: EternalState;
  clash: EternalClashEvent;
  peek: boolean;
  footer: string;
  onPeek: () => void;
  onDisable: () => void;
  onClose: () => void;
}) {
  const { lead, events } = clash;
  const player = lead.seat != null ? game.players[lead.seat] : undefined;
  const accent = player ? COLOR_HEX[player.color] : COLOR_HEX.purple;
  return (
    <CombatCutsceneModal
      kicker={`ETERNAL DECKS · ${EVENT_BADGE[lead.kind]}`}
      title={lead.title}
      subtitle={lead.text}
      accentColor={accent}
      peekBoard={peek}
      onTogglePeek={onPeek}
      onDisableCutscenes={onDisable}
      onClose={onClose}
      leftSide={
        player
          ? {
              roleLabel: 'SEEKER',
              name: player.name,
              sublabel: COLOR_NAME[player.color],
              accentColor: accent,
              imageUrl: ED_ASSETS.tokens.disc[player.color],
              imageFit: 'contain',
            }
          : { roleLabel: 'OPPONENT', name: 'Gate Keeper', accentColor: accent, imageUrl: ED_ASSETS.gatekeeper, imageFit: 'contain' }
      }
      rightSide={{
        roleLabel: EVENT_BADGE[lead.kind],
        name: lead.eternal ? ETERNAL_BY_ID[lead.eternal].name : lead.title,
        accentColor: '#f59e0b',
        imageUrl: eventImage(lead, game),
        imageFit: 'contain',
      }}
      centerBadge={{ primary: EVENT_BADGE[lead.kind], secondary: footer, tone: lead.seat == null ? 'danger' : 'gold' }}
    >
      <EventDetails events={events} lead={lead} />
    </CombatCutsceneModal>
  );
}
