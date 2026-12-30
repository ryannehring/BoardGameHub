import React, { useState } from 'react';
import { Eye, Minus, Plus, X } from 'lucide-react';
import { TableDialog } from '../../hub/TableDialog';
import { personOf } from '../../hub/words';
import { HANSA_ASSETS } from './assets';
import {
  ABILITY_META, ALL_ABILITY_TRACKS, BONUS_MARKER_META, CITY_BY_ID, PRIVILEGE_META, TARGET_COMPLETED_CITIES, TARGET_VP_END, cityName, getCityOfficeDefs, pieceWord, roadName,
} from './data';
import { getCityController, getClaimRouteOptions, getPlayerBursaMax, getPlayerById, markersLeft, type ClaimChoice } from './engine';
import { pieceImage } from './HansaBoard';
import { pushPrice, swapPairs, type House } from './map';
import { choiceWords, logText, piecesWord, plural, points } from './tell';
import type { AbilityTrack, BonusMarker, HansaAction, HansaPlayer, HansaState, PieceType } from './types';

/** A window over the table, in the colors of the game. */
export const Sheet: React.FC<{ title: string; onClose?: () => void; maxWidth?: number; footer?: React.ReactNode; children: React.ReactNode }> = ({ title, onClose, maxWidth = 560, footer, children }) => (
  <div className="tc-theme" data-theme="burgundy">
    <TableDialog label={title} onDismiss={onClose} maxWidth={maxWidth} className="bgh-dialog tc-dialog ht-dialog">
      <header>
        <h2>{title}</h2>
        {onClose && <button type="button" className="tc-close" onClick={onClose} aria-label={`Close: ${title}`}><X size={22} /></button>}
      </header>
      {children}
      {footer && <footer>{footer}</footer>}
    </TableDialog>
  </div>
);

const Choice: React.FC<{ image: string; title: string; text: string; onPick?: () => void }> = ({ image, title, text, onPick }) => (
  <li>
    <button type="button" className="ht-choice" disabled={!onPick} onClick={onPick}>
      <img src={image} alt="" />
      <span><b>{title}</b><small>{text}</small></span>
    </button>
  </li>
);

type ClaimAction = Extract<HansaAction, { type: 'resolve-claim-route' }>['choice'];

const toAction = (o: ClaimChoice): ClaimAction => (
  o.kind === 'upgrade' ? { kind: 'upgrade', track: o.track!, cityId: o.cityId }
  : o.kind === 'coellen' ? { kind: 'coellen', coellenIndex: o.coellenIndex! }
  : { kind: o.kind, cityId: o.cityId }
);

/** The road is claimed: what does it bring? */
export const ClaimDialog: React.FC<{ state: HansaState; youId: string | null; onChoose: (choice: ClaimAction) => void; onNothing: (better: boolean) => void; onLook: () => void }> = ({ state, youId, onChoose, onNothing, onLook }) => {
  const prompt = state.pendingPrompt;
  if (prompt?.kind !== 'claim-route-reward') return null;
  const options = getClaimRouteOptions(state, prompt.playerId, prompt.routeId, prompt.routePieces);
  const good = options.filter((o) => o.ok);
  const news = [
    ...(prompt.rulers ?? []).map(({ playerId, cityId }) => {
      const ruler = personOf(getPlayerById(state, playerId).name, playerId === youId);
      return `${ruler.name} got ${points(1)} for ruling ${cityName(cityId)}.`;
    }),
    ...(prompt.claimedBonusMarker ? [`You took the marker “${BONUS_MARKER_META[prompt.claimedBonusMarker.kind].title}”.`] : []),
    ...(state.endAfterClaim ? ['The game ends after this choice.'] : []),
  ];
  const row = (o: ClaimChoice, i: number) => <Choice key={i} {...choiceWords(state, prompt.playerId, o)} onPick={o.ok ? () => onChoose(toAction(o)) : undefined} />;
  return (
    <Sheet
      title={`${roadName(prompt.routeId)} is yours!`} maxWidth={620}
      footer={(
        <>
          <button type="button" onClick={() => onNothing(good.length > 0)}>{good.length ? 'Take nothing' : 'Go on'}</button>
          <button type="button" onClick={onLook}><Eye size={18} aria-hidden="true" /> Look at the map</button>
        </>
      )}
    >
      {news.length > 0 && <p className="ht-dialog-news">{news.join(' ')}</p>}
      <h3>{good.length ? 'Choose one thing' : 'It brings no office and no skill this time'}</h3>
      <ul className="ht-choices">{good.map(row)}</ul>
      {good.length < options.length && <h3 className="is-off">Not possible now</h3>}
      <ul className="ht-choices">{options.filter((o) => !o.ok).map(row)}</ul>
    </Sheet>
  );
};

export interface Payment { myPieceType: PieceType; paymentTraders: number; paymentMerchants: number }

/** Every way to pay for pushing somebody out, the cheapest first: a disc is worth more than a cube. */
export function waysToPay({ supplyTraders, supplyMerchants }: HansaPlayer, price: number): Payment[] {
  const ways: Payment[] = [];
  for (let discs = 0; discs <= price + 1; discs++) {
    const cubes = price + 1 - discs;
    if (cubes > supplyTraders || discs > supplyMerchants) continue;
    if (cubes > 0) ways.push({ myPieceType: 'trader', paymentTraders: cubes - 1, paymentMerchants: discs });
    if (discs > 0) ways.push({ myPieceType: 'merchant', paymentTraders: cubes, paymentMerchants: discs - 1 });
  }
  return ways;
}

/** Whom you push off a road, and with what you pay. */
export const PushDialog: React.FC<{ state: HansaState; me: HansaPlayer; house: House; onPay: (payment: Payment) => void; onClose: () => void }> = ({ state, me, house, onPay, onClose }) => {
  const there = state.routeSpaces[house.routeId][house.slotIndex];
  if (!there) return null;
  const { name } = getPlayerById(state, there.ownerId);
  const price = pushPrice(there);
  const what = pieceWord(there.pieceType);
  return (
    <Sheet title={`Push ${name}’s ${what} off ${roadName(house.routeId)}`} onClose={onClose}>
      <p>One of your pieces takes its place, and {price === 1 ? 'one more goes' : 'two more go'} back to your stock. {name} puts the {what} on a road nearby, and {price === 1 ? 'one more piece' : 'two more pieces'} for free.</p>
      <ul className="ht-choices">
        {waysToPay(me, price).map((way) => (
          <Choice
            key={`${way.myPieceType}${way.paymentMerchants}`} image={pieceImage(way.myPieceType, me.colorId)}
            title={`Your ${pieceWord(way.myPieceType)} goes there`} text={`You also pay ${piecesWord(way.paymentTraders, way.paymentMerchants)}.`} onPick={() => onPay(way)}
          />
        ))}
      </ul>
    </Sheet>
  );
};

const Counter: React.FC<{ image: string; word: string; value: number; most: number; room: number; onChange: (n: number) => void }> = ({ image, word, value, most, room, onChange }) => (
  <div className="ht-counter">
    <img src={image} alt="" />
    <span><b>{plural(value, word)}</b><small>{most} in stock</small></span>
    <button type="button" className="ht-icon-btn" disabled={value === 0} onClick={() => onChange(value - 1)} aria-label={`One ${word} less`}><Minus size={20} /></button>
    <button type="button" className="ht-icon-btn" disabled={value >= most || room === 0} onClick={() => onChange(value + 1)} aria-label={`One ${word} more`}><Plus size={20} /></button>
  </div>
);

/** Which pieces come back from the stock. It begins with as many as possible. */
export const IncomeDialog: React.FC<{ me: HansaPlayer; onTake: (cubes: number, discs: number) => void; onClose: () => void }> = ({ me, onTake, onClose }) => {
  const most = Math.min(getPlayerBursaMax(me), me.stockTraders + me.stockMerchants);
  const [discs, setDiscs] = useState(Math.min(most, me.stockMerchants));
  const [cubes, setCubes] = useState(Math.min(most - Math.min(most, me.stockMerchants), me.stockTraders));
  const room = most - cubes - discs;
  return (
    <Sheet
      title={`Income: take ${plural(most, 'piece')} from your stock`} onClose={onClose}
      footer={<button type="button" className="is-go" disabled={cubes + discs === 0} onClick={() => onTake(cubes, discs)}>{cubes + discs ? `Take ${piecesWord(cubes, discs)}` : 'Take something'}</button>}
    >
      <p>Then they are ready to be placed.{me.stockMerchants > 0 ? ' Discs are for the round offices and for Coellen.' : ''}</p>
      <Counter image={pieceImage('trader', me.colorId)} word="cube" value={cubes} most={me.stockTraders} room={room} onChange={setCubes} />
      <Counter image={pieceImage('merchant', me.colorId)} word="disc" value={discs} most={me.stockMerchants} room={room} onChange={setDiscs} />
    </Sheet>
  );
};

/** The marker "Better skill". */
export const SkillDialog: React.FC<{ state: HansaState; me: HansaPlayer; onPick: (track: AbilityTrack) => void; onClose: () => void }> = ({ state, me, onPick, onClose }) => (
  <Sheet title="Which skill gets better?" onClose={onClose}>
    <ul className="ht-choices">
      {ALL_ABILITY_TRACKS.map((track) => {
        const { cityId, maxSteps } = ABILITY_META[track];
        const ok = me.desk[track] < maxSteps;
        return <Choice key={track} {...choiceWords(state, me.id, { kind: 'upgrade', cityId, track, ok, reason: ok ? undefined : 'This skill is finished.' })} onPick={ok ? () => onPick(track) : undefined} />;
      })}
    </ul>
  </Sheet>
);

/** The marker "Swap offices", in one city. */
export const SwapDialog: React.FC<{ state: HansaState; me: HansaPlayer; cityId: string; onSwap: (left: number) => void; onClose: () => void }> = ({ state, me, cityId, onSwap, onClose }) => {
  const offices = state.cityOffices[cityId];
  const before = getCityController(state, cityId);
  return (
    <Sheet title={`Swap offices in ${cityName(cityId)}`} onClose={onClose}>
      <p>After a tie, the office furthest to the right decides who rules the city.</p>
      <ul className="ht-choices">
        {swapPairs(state, me.id, cityId).map((left) => {
          const [a, b] = [offices[left]!, offices[left + 1]!];
          const other = getPlayerById(state, a.ownerId === me.id ? b.ownerId : a.ownerId);
          const after = getCityController({ ...state, cityOffices: { ...state.cityOffices, [cityId]: offices.map((o, i) => (i === left ? b : i === left + 1 ? a : o)) } }, cityId);
          const ruler = after === me.id ? 'you rule the city' : `${getPlayerById(state, after!).name} rules the city`;
          return (
            <Choice
              key={left} image={pieceImage(a.ownerId === me.id ? a.pieceType : b.pieceType, me.colorId)}
              title={`Office ${left + 1} and ${left + 2}: swap with ${other.name}`}
              text={`Your office goes to the ${a.ownerId === me.id ? 'right' : 'left'}. ${after === before ? `Still, ${ruler}.` : `Then ${ruler}.`}`} onPick={() => onSwap(left)}
            />
          );
        })}
      </ul>
    </Sheet>
  );
};

/** A marker beside a road was tapped. */
export const MarkerDialog: React.FC<{ marker: BonusMarker; routeId: string; onClose: () => void }> = ({ marker, routeId, onClose }) => (
  <Sheet title={`Marker “${BONUS_MARKER_META[marker.kind].title}”`} onClose={onClose} maxWidth={480}>
    <div className="ht-explain">
      <img src={marker.gold ? HANSA_ASSETS.tokens.bonusGold : HANSA_ASSETS.tokens.bonusNormal} alt="" />
      <p>{BONUS_MARKER_META[marker.kind].text}</p>
    </div>
    <p>Whoever claims {roadName(routeId)} takes it. Markers bring points at the end, used or not: the more, the better.</p>
  </Sheet>
);

/** When the match ends, and how close that is. */
export const EndDialog: React.FC<{ state: HansaState; youId: string | null; onClose: () => void }> = ({ state, youId, onClose }) => {
  const best = Math.max(...state.players.map((p) => p.vp));
  const leaders = state.players.filter((p) => p.vp === best).map((p) => (p.id === youId ? 'you' : p.name));
  const left = markersLeft(state);
  return (
    <Sheet title="When does the game end?" onClose={onClose} maxWidth={500}>
      <p>As soon as one of these three things happens. The claim that causes it is still finished.</p>
      <ul className="ht-ends">
        <li><b>Somebody has {TARGET_VP_END} points</b><small>{best === 0 ? 'Nobody has a point yet.' : `The most now: ${best} (${leaders.join(', ')}).`}</small></li>
        <li><b>{TARGET_COMPLETED_CITIES} cities are full</b><small>All offices of a city are taken. Now: {state.completedCitiesCount}.</small></li>
        <li><b>Somebody takes a marker, and no new one is left</b><small>{left === 0 ? 'None is left. The next one that is taken ends the game.' : `${left} new ones are left.`}</small></li>
      </ul>
      <p>Then come more points: for finished skills, markers, discs in Coellen, the cities you rule and your connected offices.</p>
    </Sheet>
  );
};

/** Everything that has happened, the newest first. */
export const LogDialog: React.FC<{ state: HansaState; youId: string | null; onClose: () => void }> = ({ state, youId, onClose }) => (
  <Sheet title="What happened" onClose={onClose}>
    <ol className="ht-log">
      {[...state.log].reverse().map((entry, i, all) => (
        <li key={entry.id}>
          {all[i - 1]?.turn !== entry.turn && <h3>Round {entry.turn}</h3>}
          {logText(entry, state.players, youId)}
        </li>
      ))}
    </ol>
  </Sheet>
);

/** A city was tapped: its offices, who rules it, and what it teaches. */
export const CityDialog: React.FC<{ state: HansaState; cityId: string; youId: string | null; onClose: () => void }> = ({ state, cityId, youId, onClose }) => {
  const city = CITY_BY_ID[cityId];
  const ruler = getCityController(state, cityId);
  const nameOf = (id: string) => (id === youId ? 'You' : getPlayerById(state, id).name);
  const track = city.upgradeTrack && ABILITY_META[city.upgradeTrack];
  const firstFree = state.cityOffices[cityId].findIndex((o) => !o);
  return (
    <Sheet title={city.name} onClose={onClose}>
      <p>{ruler ? `${nameOf(ruler)} rule${ruler === youId ? '' : 's'} this city: a point whenever somebody claims a road here, and 2 at the end.` : 'Nobody rules this city yet. An office here brings a point whenever somebody claims a road at the city, and 2 at the end.'}</p>
      {track && (
        <div className="ht-explain">
          <img src={HANSA_ASSETS.trackIcon(track.id)} alt="" />
          <p><b>It teaches “{track.name}”.</b> {track.what} Claim a road here, and you can choose this instead of an office.</p>
        </div>
      )}
      {city.isEastWest && <p>The first three who link <b>Arnheim</b> and <b>Stendal</b> through cities with their offices get 7, 4 and 2 points.</p>}
      {city.isCoellen && <p>Whoever claims <b>Coellen–Warburg</b> with a disc on it can put the disc on 7, 8, 9 or 11. These points come at the end, and each place needs its office color.</p>}
      <h3>Offices, filled from left to right</h3>
      <ul className="ht-offices">
        {getCityOfficeDefs(city, state.mapVariant).map(({ privilege, pieceType, firstOfficeVp }, i) => {
          const office = state.cityOffices[cityId][i];
          const { fill, stroke, label } = PRIVILEGE_META[privilege];
          return (
            <li key={i} data-next={i === firstFree || undefined}>
              <span data-disc={pieceType === 'merchant' || undefined} style={{ background: fill, borderColor: stroke }}>
                {office && <img src={pieceImage(office.pieceType, getPlayerById(state, office.ownerId).colorId)} alt="" />}
              </span>
              <b>{office ? nameOf(office.ownerId) : `Free: ${label}, with a ${pieceWord(pieceType)}`}</b>
              {!office && firstOfficeVp && <small>+{points(firstOfficeVp)} at once</small>}
            </li>
          );
        })}
        {state.cityAnnexes[cityId].map((extra) => (
          <li key={extra.markerId}>
            <span data-disc><img src={pieceImage(extra.pieceType, getPlayerById(state, extra.ownerId).colorId)} alt="" /></span>
            <b>{nameOf(extra.ownerId)}</b><small>extra office</small>
          </li>
        ))}
      </ul>
    </Sheet>
  );
};
