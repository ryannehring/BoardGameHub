import React, { useEffect, useRef } from 'react';
import { BookOpen, Crown, EyeOff, Info, Minus, Plus } from 'lucide-react';
import { useGlide } from '../../../hub/useGlide';
import { ALL_KINGDOM_CARDS, ASSET_BASE, FACTION_CARDS, LOCATIONS, REGIONS, REWARD_SHORT } from '../data';
import { clashSide, count, currentRegion, inRegion, supportersIn, theRegion } from '../rules';
import { regionNotes, type Words } from '../tell';
import type { CardInstance, LocationId, OkcPlayerState, OkcState, RegionId } from '../types';
import { CardPic, colorOf, kingdomImage, Seal, showIt, TOKENS, type InspectTarget, type Travel } from './OkcBits';

/** Where each region lies on the printed board, without the frames around the places. */
const ART: Record<RegionId, string> = {
  highlands: '415 480 770 205',
  plateau: '415 795 770 213',
  lowlands: '415 1115 770 225',
};

/** Something on the map has to be chosen now. */
export interface MapTargets {
  kind: 'region' | 'place';
  ids: readonly string[];
  picked: readonly string[];
  /** What a tap does: "Lay it here". */
  label: string;
  onTap: (id: string) => void;
}

interface OkcMapProps {
  state: OkcState;
  me: OkcPlayerState | null;
  words: Words;
  targets: MapTargets | null;
  /** My hidden cards of this spring that are not confirmed yet. */
  laid: Partial<Record<RegionId, CardInstance>>;
  /** The order of the battles while it is being chosen. */
  order: readonly RegionId[];
  /** It is my turn to send supporters. */
  placing: boolean;
  /** Whether my own hidden cards lie open here: not while others look at the same screen. */
  open: boolean;
  travel: Travel;
  onSupporter: (region: RegionId, by: 1 | -1) => void;
  onLook: (target: InspectTarget) => void;
  onPlace: (place: LocationId) => void;
}

/** Who won in a region this year. The report of the count is there only for the newest battle. */
function winnerOf(state: OkcState, region: RegionId): string | undefined {
  const won = `won the battle ${inRegion(region)}`;
  return state.log.find((e) => e.round === state.round && e.by && e.text.includes(won))?.by;
}

const Supporters: React.FC<{ n: number; player: OkcPlayerState; region: RegionId }> = ({ n, player, region }) => (
  <span className="okc-supporters" style={colorOf(player.faction)} title={count(n, 'supporter')}>
    {Array.from({ length: Math.min(n, 5) }, (_, i) => (
      <img key={i} src={TOKENS.supporter} alt="" draggable={false} data-glide={`supporter-${player.id}-${region}-${i}`} data-glide-from={`chip-${player.id}`} />
    ))}
    {n > 1 && <b>{n}</b>}
  </span>
);

const Place: React.FC<OkcMapProps & { id: LocationId }> = ({ state, words, targets, onPlace, onLook, id }) => {
  const { name, baseInfluence } = LOCATIONS[id];
  const wanted = targets?.kind === 'place' && targets.ids.includes(id);
  const picked = targets?.kind === 'place' && targets.picked.includes(id);
  const heralds = state.players.filter((p) => p.heraldLocation === id);
  const markers = state.players.filter((p) => p.secretMarkersByLocation?.[id] > 0);
  return (
    <div className="okc-place" data-wanted={wanted || undefined} data-picked={picked || undefined}>
      <button type="button" className="okc-place-tap" aria-pressed={wanted ? picked : undefined} onClick={() => (wanted ? targets!.onTap(id) : onPlace(id))}>
        <span><strong>{name}</strong> <Seal n={baseInfluence} /></span>
        <small>{REWARD_SHORT[id] && `+ ${REWARD_SHORT[id]}`}</small>
      </button>
      {(heralds.length > 0 || markers.length > 0 || state.locationAttachments[id].length > 0) && (
        <span className="okc-place-on">
          {heralds.map((p) => (
            <span key={p.id} className="okc-herald" style={colorOf(p.faction)} title={`${words.whose(p.id)} Herald`} data-glide={`herald-${p.id}`} data-glide-from={`chip-${p.id}`}>
              <img src={TOKENS.herald} alt={`${words.whose(p.id)} Herald`} draggable={false} />
            </span>
          ))}
          {markers.map((p) => (
            <span key={p.id} className="okc-marks" style={colorOf(p.faction)} title={`${words.name(p.id)}: ${p.secretMarkersByLocation[id]} of 4 markers of the Council of Secrets`}>
              <BookOpen size={12} aria-hidden="true" />{p.secretMarkersByLocation[id]}
            </span>
          ))}
          {state.locationAttachments[id].map((a) => (
            <button key={a.defId} type="button" className="okc-lying" onClick={() => onLook({ kind: 'kingdom', id: a.defId, note: `It stands on the ${name} and belongs to ${words.low(a.ownerId)}.` })} aria-label={`Show ${ALL_KINGDOM_CARDS[a.defId].title}`}>
              <img src={kingdomImage(a.defId)} alt="" draggable={false} />
            </button>
          ))}
        </span>
      )}
    </div>
  );
};

const Region: React.FC<OkcMapProps & { id: RegionId }> = (props) => {
  const { state, me, words, targets, laid, order, placing, open, onSupporter, onLook, id } = props;
  const { name, locations } = REGIONS.find((r) => r.id === id)!;
  const fights = currentRegion(state) === id;

  const wanted = targets?.kind === 'region' && targets.ids.includes(id);
  const picked = targets?.kind === 'region' && targets.picked.includes(id);
  const inOrder = state.clashOrder ? state.clashOrder.indexOf(id) : order.indexOf(id);
  const winner = winnerOf(state, id);
  const report = fights && state.phase !== 'summer_clash_day' && state.clashReport?.region === id ? state.clashReport : null;
  const notes = regionNotes(state, id, words);
  const strengthOf = (player: OkcPlayerState): number | null => {
    if (report) return report.sides.find((s) => s.playerId === player.id)?.total ?? null;
    if (!fights) return null;
    const side = clashSide(state, id, player.id);
    return side.cards.length || side.bonuses.length ? side.total : null;
  };
  return (
    <section className="okc-region" data-fights={fights || undefined} data-wanted={wanted || undefined} data-picked={picked || undefined}>
      <svg className="okc-region-art" viewBox={ART[id]} preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <image href={`${ASSET_BASE}/board.webp`} width="1600" height="1645" />
      </svg>
      <div className="okc-region-head">
        <header>
          {inOrder >= 0 && <b className="okc-battle" title={`Battle ${inOrder + 1}`}>{inOrder + 1}</b>}
          <h3>{name}</h3>
        </header>
        <div>
          {winner && <span className="okc-won"><Crown size={14} aria-hidden="true" /> {words.name(winner)} won</span>}
          {fights && !winner && <span className="okc-won">Battle now</span>}
          {state.regionAttachments[id].map((a) => (
            <button key={a.defId} type="button" className="okc-lying" onClick={() => onLook({ kind: 'kingdom', id: a.defId, note: `It lies on ${theRegion(id)} and belongs to ${words.low(a.ownerId)}.` })} aria-label={`Show ${ALL_KINGDOM_CARDS[a.defId].title}`}>
              <img src={kingdomImage(a.defId)} alt="" draggable={false} />
            </button>
          ))}
        </div>
      </div>
      {notes.length > 0 && <p className="okc-region-notes"><Info size={14} aria-hidden="true" /> {notes.join(' ')}</p>}

      <div className="okc-lanes">
        {state.players.map((p) => {
          const cards = state.regionCards[id].filter((rc) => rc.ownerId === p.id);
          const mine = p.id === me?.id;
          const ghost = mine ? laid[id] : undefined;
          const supporters = supportersIn(state, id, p.id);
          const strength = strengthOf(p);
          const canPlace = mine && placing;
          const back = canPlace && (p.placedThisTurn?.[id] ?? 0) > 0;
          return (
            <div key={p.id} className="okc-lane" style={colorOf(p.faction)} data-mine={mine || undefined} data-won={(winner === p.id && !fights) || undefined}>
              <div className="okc-lane-top">
                <span>{words.name(p.id)}</span>
                {strength !== null && <b key={strength}>{strength}</b>}
              </div>
              <div className="okc-lane-cards" data-many={cards.length > 2 || undefined}>
                {cards.map((rc) => {
                  const sees = rc.revealed || (mine && open);
                  const old = fights && (rc.tieRound ?? 0) !== (state.tieRound ?? 0);
                  return (
                    <button
                      key={rc.card.uid} type="button" className="okc-map-card" data-old={old || undefined} data-glide={`card-${rc.card.uid}`} data-glide-from={mine ? 'hand' : `chip-${p.id}`} disabled={!sees}
                      onClick={() => onLook({ kind: 'card', card: rc.card, note: !rc.revealed ? 'It lies face down. Only you can see it.' : old ? 'It has fought already. Only the new cards count now.' : undefined })}
                      aria-label={sees ? `Show ${FACTION_CARDS[rc.card.defId].title}` : `A hidden card of ${words.low(p.id)}`}
                    >
                      <CardPic card={rc.card} hidden={!sees} />
                      {sees && !rc.revealed && <i title="The others see only its back"><EyeOff size={13} aria-hidden="true" /></i>}
                    </button>
                  );
                })}
                {ghost && <span className="okc-map-card is-plan" data-glide={`card-${ghost.uid}`} data-glide-from="hand"><CardPic card={ghost} /></span>}
              </div>
              {canPlace ? (
                <div className="okc-force">
                  <button type="button" disabled={!back} onClick={() => onSupporter(id, -1)} aria-label={`Take a supporter back from ${theRegion(id)}`}><Minus size={18} /></button>
                  <Supporters n={supporters} player={p} region={id} />
                  <button type="button" disabled={p.supportersReady < 1} onClick={() => onSupporter(id, 1)} aria-label={`Send a supporter to ${theRegion(id)}`}><Plus size={18} /></button>
                </div>
              ) : <div className="okc-force">{supporters > 0 && <Supporters n={supporters} player={p} region={id} />}</div>}
            </div>
          );
        })}
      </div>

      <div className="okc-places">{locations.map((l) => <Place key={l} {...props} id={l} />)}</div>
      {wanted && (
        <button type="button" className="okc-region-tap" aria-pressed={picked} onClick={() => targets!.onTap(id)}>
          <span>{targets!.label}</span>
        </button>
      )}
    </section>
  );
};

/** Nothing lies in the regions yet, so on a phone they need less room and all six places can be seen. */
const isBare = ({ phase, regionCards, regionSupporters }: OkcState) =>
  phase !== 'spring_region_cards' && REGIONS.every((r) => !regionCards[r.id].length && !Object.values(regionSupporters[r.id]).some(Boolean));

/** The kingdom: three regions, each with two places, and what everybody has there. */
export const OkcMap: React.FC<OkcMapProps> = (props) => {
  const { state, laid, travel } = props;
  const root = useRef<HTMLDivElement>(null);
  useGlide(root, travel.board, travel);

  /** On a phone the three regions do not fit on the screen together. */
  const show = (at: number) => showIt(root.current?.children[at]);
  const fighting = currentRegion(state);
  useEffect(() => { if (fighting) show(REGIONS.findIndex((r) => r.id === fighting)); }, [fighting]);
  // the hidden card that was just laid
  const cards = REGIONS.map((r) => laid[r.id]?.uid ?? '').join();
  const before = useRef(cards);
  useEffect(() => {
    const old = before.current.split(',');
    before.current = cards;
    const fresh = cards.split(',').flatMap((uid, at) => (uid && uid !== old[at] ? [at] : []));
    if (fresh.length === 1) show(fresh[0]);
  }, [cards]);

  return (
    <div ref={root} className="okc-map" data-bare={isBare(state) || undefined}>
      {REGIONS.map((r) => <Region key={r.id} {...props} id={r.id} />)}
    </div>
  );
};
