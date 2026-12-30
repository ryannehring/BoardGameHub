import React, { useRef, useState } from 'react';
import { X } from 'lucide-react';
import { TableDialog } from '../../../hub/TableDialog';
import { useGlide } from '../../../hub/useGlide';
import { ALL_KINGDOM_CARDS, ARCHETYPE_NAMES, FACTION_CARDS, FACTIONS, HQ_CARDS, SEASON_WORDS, TACTICS } from '../data';
import { powerFor, whyNot } from '../powers';
import { count, getEffectiveCardDef, getOccupyingStrength, playerHasKingdom, playerOf, priceOf, titleOf } from '../rules';
import { capital, type Words } from '../tell';
import type { CardInstance, OkcPlayerState, OkcState } from '../types';
import { cardImage, CardPic, colorOf, hqImage, kingdomImage, LoreMark, Seal, tacticImage, Thing, TOKENS, type InspectTarget, type Travel } from './OkcBits';

interface OkcRealmProps {
  state: OkcState;
  player: OkcPlayerState;
  me: OkcPlayerState | null;
  words: Words;
  travel: Travel;
  onView: (playerId: string) => void;
  onUse: (power: string) => void;
  onLook: (target: InspectTarget) => void;
}

/** Everything that belongs to one player: numbers, Kingdom cards, Tactics, headquarters and the Site of Power. */
export const OkcRealm: React.FC<OkcRealmProps> = ({ state, player, me, words, travel, onView, onUse, onLook }) => {
  const [pile, setPile] = useState<'discard' | 'lost' | null>(null);
  const mine = player.id === me?.id;
  const people = FACTIONS[player.faction];
  const name = words.name(player.id);
  /** What can be done with it now, or why nothing. */
  const use = (power: string, without?: string) => {
    if (!mine || !me) return null;
    if (!powerFor(state, me, power)) return without ? <em className="okc-why">{without}</em> : null;
    const why = whyNot(state, me, power);
    return why === null ? <button type="button" className="okc-use" onClick={() => onUse(power)}>Use it</button> : <em className="okc-why">{why}</em>;
  };
  const holds = state.favourHolderId === player.id;
  const site = [...player.siteOfPowerCards, ...player.siteOfPowerHqs].sort((a, b) => priceOf(a) - priceOf(b));
  const cards = pile && player[pile];
  /** Binding Stone: the Sites of Power of the others are open too. */
  const canBuyHere = me && !mine && playerHasKingdom(me, 'wkg_binding_stone');
  const buy = (id: string) => {
    if (!me || !(mine || canBuyHere)) return null;
    if (!mine && HQ_CARDS[id]) return <em className="okc-why">Binding Stone only buys cards, not Headquarters.</em>;
    const why = whyNot(state, me, `buy:${id}`);
    return why === null ? <button type="button" className="okc-use" onClick={() => onUse(`buy:${id}`)}>Buy it for {priceOf(id)} Lore</button> : <em className="okc-why">{why}</em>;
  };
  const root = useRef<HTMLElement>(null);
  useGlide(root, `${travel.board} ${player.id}`, travel);
  return (
    <section ref={root} className="okc-panel okc-realm" style={colorOf(player.faction)}>
      <nav aria-label="Whose realm">
        {[...state.players].sort((a, b) => Number(b.id === me?.id) - Number(a.id === me?.id)).map((p) => (
          <button key={p.id} type="button" style={colorOf(p.faction)} aria-pressed={p.id === player.id} onClick={() => onView(p.id)}>{words.name(p.id)}</button>
        ))}
      </nav>
      <h2>{people.name}</h2>
      <p className="okc-lead">{people.tagline}</p>
      <dl className="okc-stock">
        <div><dt>Influence</dt><dd><Seal n={player.influence} /></dd></div>
        <div><dt>Lore</dt><dd><LoreMark n={player.lore} /></dd></div>
        <div><dt>Supporters</dt><dd>{player.supportersReady} ready{player.supportersLost > 0 && <small>{player.supportersLost} lost</small>}</dd></div>
        <div><dt>Hand size</dt><dd>{player.handSize}</dd></div>
        <div><dt>Deck</dt><dd>{player.deck.length}</dd></div>
        <div><dt>Discarded</dt><dd>{mine && player.discard.length > 0 ? <button type="button" onClick={() => setPile('discard')}>{player.discard.length}, look</button> : player.discard.length}</dd></div>
        <div><dt>Lost</dt><dd>{player.lost.length > 0 ? <button type="button" onClick={() => setPile('lost')}>{player.lost.length}, look</button> : 0}</dd></div>
      </dl>

      <h3>Kingdom cards</h3>
      {player.occupiedKingdom.length + player.supplyKingdom.length === 0 && <p className="okc-empty">{name === 'You' ? 'You have' : `${name} has`} none. They come from the Great Road, with a bid in spring.</p>}
      <ul className="okc-things">
        {player.occupiedKingdom.map((slot, i) => {
          const { title, rulesText, season } = ALL_KINGDOM_CARDS[slot.kingdomDefId];
          return (
            <Thing
              key={slot.kingdomDefId} image={kingdomImage(slot.kingdomDefId)} title={title} text={rulesText} glide={`kingdom-${slot.kingdomDefId}`}
              kicker={<>{SEASON_WORDS[season]} · {slot.occupyingCard ? `${titleOf(slot.occupyingCard)} guards it with ${getOccupyingStrength(player, i)}` : 'guarded with 10'}</>}
              onLook={() => onLook({ kind: 'kingdom', id: slot.kingdomDefId })}
            >
              {use(`kingdom:${slot.kingdomDefId}`)}
            </Thing>
          );
        })}
        {player.supplyKingdom.map(({ defId }) => (
          <Thing key={defId} image={kingdomImage(defId)} title={ALL_KINGDOM_CARDS[defId].title} text={ALL_KINGDOM_CARDS[defId].rulesText} kicker={SEASON_WORDS[ALL_KINGDOM_CARDS[defId].season]} glide={`kingdom-${defId}`} onLook={() => onLook({ kind: 'kingdom', id: defId })} />
        ))}
      </ul>

      <h3>The Kingdom’s Favour</h3>
      <ul className="okc-things">
        <Thing
          image={TOKENS.kingdomsFavour} title={people.favourTitle} text={people.favourText} dim={!holds}
          kicker={holds ? `${name === 'You' ? 'You hold' : `${name} holds`} the Favour: ${count(state.favourUses, 'use')} left` : 'It comes with the Harvest Field, for three uses'}
          onLook={() => onLook({ kind: 'favour', people: player.faction })}
        >
          {use('favour', 'You do not hold it')}
        </Thing>
      </ul>

      <h3>Tactics</h3>
      <ul className="okc-things">
        {player.tactics.map((t) => {
          const def = TACTICS[t.defId];
          const gone = t.burned || t.exhausted;
          return (
            <Thing
              key={t.defId} image={tacticImage(t.defId)} title={def.title} text={def.rulesText} dim={gone}
              kicker={`${t.burned ? 'Burned' : t.exhausted ? 'Used up' : `${SEASON_WORDS[def.season]}${def.setupMarkers ? `, ${count(t.markers, 'use')} left` : ', once in the match'}`}`}
              onLook={() => onLook({ kind: 'tactic', id: t.defId })}
            >
              {!gone && use(`tactic:${t.defId}`)}
            </Thing>
          );
        })}
      </ul>

      {player.hqs.length > 0 && (
        <>
          <h3>Headquarters</h3>
          <ul className="okc-things">
            {player.hqs.map((h) => (
              <Thing key={h.defId} shape="tall" image={hqImage(h.defId)} title={HQ_CARDS[h.defId].title} text={HQ_CARDS[h.defId].rulesText} kicker={SEASON_WORDS[HQ_CARDS[h.defId].season]} onLook={() => onLook({ kind: 'hq', id: h.defId })}>
                {use(`hq:${h.defId}`)}
              </Thing>
            ))}
          </ul>
        </>
      )}

      <h3>Site of Power</h3>
      <p className="okc-lead">{site.length === 0 ? 'Everything is bought. At the end, every 2 Lore count 1 Influence.' : 'Strong cards of this people. They are bought with Lore, in autumn.'}</p>
      <ul className="okc-things">
        {site.map((id) => {
          const def = FACTION_CARDS[id];
          return def ? (
            <Thing key={id} shape="tall" image={cardImage(id)} title={def.title} kicker={`${def.strength} · ${ARCHETYPE_NAMES[def.archetype]} · costs ${priceOf(id)} Lore`} text={def.rulesText} onLook={() => onLook({ kind: 'card', card: { defId: id } })}>{buy(id)}</Thing>
          ) : (
            <Thing key={id} shape="tall" image={hqImage(id)} title={HQ_CARDS[id].title} kicker={`Headquarters · costs ${priceOf(id)} Lore`} text={HQ_CARDS[id].rulesText} onLook={() => onLook({ kind: 'hq', id })}>{buy(id)}</Thing>
          );
        })}
      </ul>

      {cards && (
        <Pile title={pile === 'lost' ? `${capital(words.whose(playerOf(state, player.id).id))} lost cards` : 'Your discard pile'} note={pile === 'lost' ? 'They do not come back by themselves.' : 'It becomes your new deck when the old one runs out.'} cards={cards} onClose={() => setPile(null)} />
      )}
    </section>
  );
};

const Pile: React.FC<{ title: string; note: string; cards: readonly CardInstance[]; onClose: () => void }> = ({ title, note, cards, onClose }) => (
  <TableDialog label={title} onDismiss={onClose} maxWidth={560} className="bgh-dialog tc-dialog">
    <header>
      <h2>{title}</h2>
      <button type="button" className="tc-close" onClick={onClose} aria-label={`Close: ${title}`}><X size={22} /></button>
    </header>
    <p>{note}</p>
    <ul className="okc-pile">
      {cards.map((c) => <li key={c.uid}><CardPic card={c} /><span>{getEffectiveCardDef(c).title}</span></li>)}
    </ul>
  </TableDialog>
);
