import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import {
  ALL_KINGDOM_CARDS,
  BASE_KINGDOM_CARDS,
  FACTION_CARDS,
  FACTION_LIST,
  FACTIONS,
  HQ_CARDS,
  TACTICS,
  WILD_KINGDOM_CARDS,
} from '../data';
import { getEffectiveCardDef } from '../engine';
import type { OkcPlayerState } from '../types';
import { possessiveName, type InspectTarget } from '../viewHelpers';
import { FactionCardArt, HqCardArt, KingdomCardArt, TacticTileArt } from './OkcCardArt';

export const CardInspectModal: React.FC<{
  target: InspectTarget;
  onClose: () => void;
}> = ({ target, onClose }) => {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return createPortal(
    <div
      className="okc-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Card Inspector"
      onClick={onClose}
    >
      <div
        className="okc-modal-box okc-inspect-box"
        style={{ maxWidth: 520, textAlign: 'center' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: 12,
          }}
        >
          <strong style={{ color: '#f8dc94' }}>Card Inspector</strong>
          <button className="okc-btn" onClick={onClose} aria-label="Close Card Inspector">
            <X size={15} /> Close
          </button>
        </div>

        <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 12 }}>
          {target.kind === 'faction' && FACTION_CARDS[target.defId] && (
            <FactionCardArt
              faction={FACTION_CARDS[target.defId].faction}
              sheetIndex={FACTION_CARDS[target.defId].sheetIndex}
              width={290}
            />
          )}
          {target.kind === 'hq' && HQ_CARDS[target.defId] && (
            <HqCardArt sheetIndex={HQ_CARDS[target.defId].sheetIndex} width={290} />
          )}
          {target.kind === 'tactic' && TACTICS[target.defId] && (
            <TacticTileArt
              sheetIndex={TACTICS[target.defId].sheetIndex}
              width={360}
            />
          )}
          {target.kind === 'kingdom' && ALL_KINGDOM_CARDS[target.defId] && (
            <KingdomCardArt defId={target.defId} width={380} />
          )}
        </div>

        <div style={{ fontSize: '0.88rem', color: '#e2e8f0', lineHeight: 1.45 }}>
          {target.kind === 'faction' && FACTION_CARDS[target.defId]?.rulesText}
          {target.kind === 'hq' && HQ_CARDS[target.defId]?.rulesText}
          {target.kind === 'tactic' && TACTICS[target.defId]?.rulesText}
          {target.kind === 'kingdom' && ALL_KINGDOM_CARDS[target.defId]?.rulesText}
        </div>
      </div>
    </div>,
    document.body,
  );
};

export const CompendiumModal: React.FC<{
  tab: 'rules' | 'factions' | 'kingdom' | 'wild';
  setTab: (t: 'rules' | 'factions' | 'kingdom' | 'wild') => void;
  onClose: () => void;
  onInspect: (t: InspectTarget) => void;
}> = ({ tab, setTab, onClose, onInspect }) => {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return createPortal(
    <div
      className="okc-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Rules and Card Compendium"
      onClick={onClose}
    >
      <div className="okc-modal-box" onClick={(e) => e.stopPropagation()}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: 12,
          }}
        >
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {(
              [
                ['rules', 'Season Rules'],
                ['factions', '4 Factions & Sites of Power'],
                ['kingdom', '51 Base Kingdom Cards'],
                ['wild', '15 Wild Kingdom Cards'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                className={`okc-btn ${tab === id ? 'okc-btn-gold' : ''}`}
                onClick={() => setTab(id)}
              >
                {label}
              </button>
            ))}
          </div>
          <button className="okc-btn" onClick={onClose}>
            <X size={15} /> Close
          </button>
        </div>

        {tab === 'rules' && (
          <div style={{ fontSize: '0.86rem', lineHeight: 1.55, color: '#e5e7eb' }}>
            <h3 style={{ color: '#f8dc94', marginTop: 0 }}>
              How a Year Plays in The Old King’s Crown
            </h3>
            <p>
              <strong>Goal:</strong> Accrue the most <strong>Influence (👑)</strong>{' '}
              across 4, 5, or 6 Years. Ties break in favour of the{' '}
              <strong>Kingdom’s Favour (⚜️)</strong> holder, then highest on the
              Order Track.
            </p>
            <ul>
              <li>
                <strong>Start of the Year (Years 2+):</strong> Draw up to your Hand
                Size (reshuffling Discard triggers <em>Attrition</em>, reducing Hand
                Size by 1 down to 3). Adjust Order Track descending by Influence
                (reversing tied order).
              </li>
              <li>
                <strong>Spring:</strong> (1) Secretly Bid 1 Hand card to acquire a
                Kingdom Card from the Great Road, Steal an opponent’s Occupied
                Kingdom Card with higher Strength, or return Bid to Hand. (2) Place
                Heralds in turn order. (3) Secretly place 1 Faction Card next to
                Highlands, Plateau, and Lowlands. (4) Deploy Supporters (+1 Clash
                Strength each) and trigger Spring Actions.
              </li>
              <li>
                <strong>Summer:</strong> The player <em>last</em> on the Order Track
                places Clash Markers I, II, III. Each Region reveals cards, runs Day
                Actions (<strong>Ambush</strong>, <strong>Retreat</strong>,{' '}
                <strong>Flank</strong>), triggers Night Effects &{' '}
                <strong>Deadly</strong> (blocked by <strong>Invulnerable</strong>;{' '}
                <strong>Resilient</strong> goes to Discard instead of Lost), and
                awards the winner a Location’s Herald Reward + Location Reward.
              </li>
              <li>
                <strong>Autumn:</strong> In turn order, <strong>Govern</strong> once
                (add Votes to Relics, Secrets, or Oaths), <strong>Journey</strong>{' '}
                once (send card to Lost — or Discard if <strong>Pathfinder</strong>{' '}
                — for Lore 🔑), buy Site of Power upgrades, and use{' '}
                <strong>Rally</strong> / <strong>Deploy</strong>.
              </li>
              <li>
                <strong>Winter:</strong> Heralds return, Map Supporters move to
                Lost, Deployed cards shed 1 Influence to stay Active, and all other
                Active cards Discard.
              </li>
            </ul>
          </div>
        )}

        {tab === 'factions' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {FACTION_LIST.map((fid) => (
              <div key={fid}>
                <h4 style={{ margin: '0 0 6px', color: FACTIONS[fid].accent }}>
                  {FACTIONS[fid].name} — Favour: {FACTIONS[fid].favourTitle}
                </h4>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {Object.values(FACTION_CARDS)
                    .filter((c) => c.faction === fid && !!c.loreCost)
                    .map((c) => (
                      <FactionCardArt
                        key={c.id}
                        faction={fid}
                        sheetIndex={c.sheetIndex}
                        width={110}
                        onClick={() =>
                          onInspect({ kind: 'faction', defId: c.id })
                        }
                      />
                    ))}
                  {Object.values(HQ_CARDS)
                    .filter((h) => h.faction === fid)
                    .map((h) => (
                      <HqCardArt
                        key={h.id}
                        sheetIndex={h.sheetIndex}
                        width={110}
                        onClick={() => onInspect({ kind: 'hq', defId: h.id })}
                      />
                    ))}
                </div>
              </div>
            ))}
          </div>
        )}

        {tab === 'kingdom' && (
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {BASE_KINGDOM_CARDS.map((k) => (
              <KingdomCardArt
                key={k.id}
                defId={k.id}
                width={168}
                onClick={() => onInspect({ kind: 'kingdom', defId: k.id })}
              />
            ))}
          </div>
        )}

        {tab === 'wild' && (
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {WILD_KINGDOM_CARDS.map((k) => (
              <KingdomCardArt
                key={k.id}
                defId={k.id}
                width={185}
                onClick={() => onInspect({ kind: 'kingdom', defId: k.id })}
              />
            ))}
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
};

export const HandPileModal: React.FC<{
  player: OkcPlayerState;
  tab: 'deck' | 'discard' | 'lost';
  setTab: (t: 'deck' | 'discard' | 'lost') => void;
  onClose: () => void;
  onInspect: (t: InspectTarget) => void;
}> = ({ player, tab, setTab, onClose, onInspect }) => {
  const cardsToShow = tab === 'discard' ? player.discard : player.lost;
  return createPortal(
    <div
      className="okc-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Hand Piles Inspector"
      onClick={onClose}
    >
      <div
        className="okc-modal-box"
        style={{ maxWidth: 720 }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 8,
            flexWrap: 'wrap',
            marginBottom: 14,
          }}
        >
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <button
              className={`okc-btn ${tab === 'deck' ? 'okc-btn-gold' : ''}`}
              onClick={() => setTab('deck')}
            >
              Draw Deck ({player.deck.length})
            </button>
            <button
              className={`okc-btn ${tab === 'discard' ? 'okc-btn-gold' : ''}`}
              onClick={() => setTab('discard')}
            >
              Discard ({player.discard.length})
            </button>
            <button
              className={`okc-btn ${tab === 'lost' ? 'okc-btn-gold' : ''}`}
              onClick={() => setTab('lost')}
            >
              Lost ({player.lost.length})
            </button>
          </div>
          <button className="okc-btn" onClick={onClose}>
            <X size={15} /> Close
          </button>
        </div>

        {tab === 'deck' ? (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 18,
              flexWrap: 'wrap',
              padding: '8px 4px',
            }}
          >
            <FactionCardArt
              faction={player.faction}
              sheetIndex={19}
              faceDown
              width={96}
            />
            <div style={{ flex: 1, minWidth: 220, fontSize: '0.86rem', lineHeight: 1.55 }}>
              <div style={{ fontWeight: 800, color: '#f8dc94', marginBottom: 4 }}>
                {possessiveName(player.name)} Draw Deck — {player.deck.length}{' '}
                {player.deck.length === 1 ? 'Card' : 'Cards'} Remaining
              </div>
              <p style={{ margin: '0 0 8px', color: '#d8d0be' }}>
                Deck order is secret. At the Start of each Year you draw up to
                your Hand Size (<strong>{player.handSize}</strong>).
              </p>
              <p style={{ margin: 0, color: '#cbd5e1', fontSize: '0.8rem' }}>
                <strong>Attrition:</strong> Whenever your Draw Deck empties and
                you reshuffle your Discard pile, your maximum Hand Size decreases
                by 1 (down to a minimum of 3).
              </p>
            </div>
          </div>
        ) : cardsToShow.length === 0 ? (
          <div
            style={{
              padding: '24px 12px',
              textAlign: 'center',
              color: 'rgba(226, 214, 188, 0.68)',
              fontSize: '0.86rem',
            }}
          >
            No cards in {tab === 'discard' ? 'Discard' : 'Lost'} pile.
          </div>
        ) : (
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            {cardsToShow.map((card) => {
              const def = getEffectiveCardDef(card);
              return (
                <div
                  key={card.uid}
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: 4,
                    width: 108,
                  }}
                >
                  <FactionCardArt
                    faction={card.originalFaction}
                    sheetIndex={def.sheetIndex}
                    width={102}
                    onClick={() =>
                      onInspect({ kind: 'faction', defId: card.defId })
                    }
                    title={`Click to inspect ${def.title}`}
                  />
                  <span
                    style={{
                      fontSize: '0.7rem',
                      fontWeight: 700,
                      color: '#f5e4bc',
                      textAlign: 'center',
                    }}
                  >
                    {def.title}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
};
