import React, { useState } from 'react';
import { BRASS_ASSETS } from './assets';
import { TilePicture } from './BrassBoard';
import { Back, BrassWindow } from './components/BrassWindow';
import { BrassMarkets, coalPrice, ironPrice } from './components/BrassMarkets';
import { costText } from './components/BrassModals';
import { ALL_INDUSTRY_TYPES, edgeEnds, INDUSTRY_META, INDUSTRY_TILES, LINK_EDGES, LOCATION_BY_ID } from './data';
import { pounds } from './engine';
import { buildingIn, cityName, giftText, incomeAfter, pointsText, whoseText } from './tell';
import type { BrassState, BuiltTile, IndustryTileDef, IndustryType, PlayerState } from './types';

export type HelpPage = { page: 'rules' } | { page: 'buildings'; type?: IndustryType } | { page: 'market' } | { page: 'town'; id: string };

const RULES = (rounds: number | null): { title: string; text: string }[] => [
  { title: 'What you play for', text: 'The most points win. Points come from buildings that have turned over, and from canals and railways. They are counted twice: when the canals end, and at the end of the game. Money brings no points.' },
  { title: 'Your turn', text: 'You do two things on your turn. In the very first round it is only one. Each costs a card from your hand, whatever the card says. After your turn you draw new cards until you hold 8, as long as there are any.' },
  { title: 'The round', text: `After the last player of a round, everybody gets their income. Whoever has spent least money in the round begins the next one. ${rounds ? `There are ${rounds} rounds with canals and ${rounds} with railways.` : 'With 2 players there are 10 rounds with canals and 10 with railways, with 3 players 9 and 9, with 4 players 8 and 8.'}` },
  { title: 'Build', text: 'Put a building from your stock on the map. It is always the lowest level that you have left. A card with a city builds in that city. A card with a building builds it where you have a building or a link already. While there are canals, you can have only one building in each city. A space just for this building is used before a space that takes two kinds.' },
  { title: 'Build over', text: 'You can put a better building of the same kind over one of yours. Over the coal mine or the iron works of somebody else you can build only when there is no coal or iron left on the map and in the market.' },
  { title: 'Link', text: 'A canal costs £3. A railway costs £5 and 1 coal. Two railways at once cost £15, 2 coal and 1 beer. A link has to touch a town where you have a building or a link. Everybody may use it.' },
  { title: 'Develop', text: 'Take one or two old tiles out of your stock, so that you can build the better ones below them. Each costs 1 iron. A tile with a light bulb cannot go this way.' },
  { title: 'Sell', text: 'Cotton mills, manufacturers and potteries sell to a merchant town that buys what they make. They need a way to it along any canals or railways, and most of them need beer. You can sell from several buildings with one card.' },
  { title: 'Loan, Scout and Pass', text: 'A loan brings £30, and you earn £3 less in every round after it. To scout, you give 3 cards for 2 jokers: one for any city, one for any building. That is not possible while you hold a joker. To pass, you give a card and do nothing.' },
  { title: 'Coal and iron', text: 'Coal comes along canals and railways from the nearest coal mine, no matter whose it is, and it is free. If no mine is linked, it comes from the market, but only with a link to a merchant town. Iron needs no links: it comes free from any iron works on the map, or from the market.' },
  { title: 'Beer', text: 'It comes from your own breweries, wherever they are, or from other breweries that are linked. When you sell, you can also take the beer of the merchant. That brings a gift, and the merchant has it only once until the railways begin.' },
  { title: 'When a building turns over', text: 'Cotton mills, manufacturers and potteries turn over when you sell. Coal mines, iron works and breweries turn over when they are empty, no matter who has used it all. Then their owner earns more in every round, and they bring points.' },
  { title: 'When the canals end', text: 'The points are counted. Then all canals and all level I buildings leave the map. Level II and higher stay, and count again at the end. The merchants get new beer, and everybody gets 8 new cards.' },
  { title: 'Points for links', text: 'A canal or a railway counts what stands at its two ends: 1 or 2 points for most buildings that have turned over, and 2 points for a merchant town.' },
  { title: 'Interest', text: 'With loans your income can fall below zero. Then you pay after every round. If your money is not enough, you have to sell buildings for half their price. If you have none left, every £1 that is missing costs you a point.' },
  { title: 'If two have as many points', text: 'Then the higher income wins, and after that more money.' },
];

const notesOf = (def: IndustryTileDef): string[] => [
  ...(def.level === 1 ? ['Leaves the map when the canals end.'] : []),
  ...(def.railOnly ? ['Only once there are railways.'] : []),
  ...(def.cannotDevelop ? ['Light bulb: cannot be developed away.'] : []),
];

/** What each building costs and brings, for the one who reads it. */
const Buildings: React.FC<{ first: IndustryType; me: PlayerState | null }> = ({ first, me }) => {
  const [type, setType] = useState(first);
  const { label, many, sellable, goods, description } = INDUSTRY_META[type];
  return (
    <>
      <div className="bb-tabs" role="group" aria-label="Which building">
        {ALL_INDUSTRY_TYPES.map((t) => (
          <button key={t} type="button" aria-pressed={t === type} onClick={() => setType(t)}><img src={BRASS_ASSETS.industries[t]} alt="" draggable={false} /> {INDUSTRY_META[t].label}</button>
        ))}
      </div>
      <p className="bb-window-text">{description}</p>
      <ul className="bb-levels" aria-label={`All ${many}`}>
        {INDUSTRY_TILES[type].map((def) => {
          const { from, to } = me ? incomeAfter(me, def.incomeSteps) : { from: 0, to: 0 };
          return (
            <li key={def.id}>
              <TilePicture type={type} level={def.level} color={me?.color ?? '#e0a938'} size={46} />
              <div>
                <b>{costText(def)}</b> {pointsText(def.vp)}{me && `, income ${pounds(from)} → ${pounds(to)}`}
                <small>
                  {[
                    sellable ? (def.beerToSell ? `Takes ${def.beerToSell} beer to sell.` : 'Needs no beer to sell.')
                      : `Gives ${def.resourceProduced} ${goods}${def.railEraResourceProduced && def.railEraResourceProduced !== def.resourceProduced ? `, with railways ${def.railEraResourceProduced}` : ''}.`,
                    ...(def.linkVp ? [`Links to it count ${pointsText(def.linkVp)} more.`] : []),
                    ...notesOf(def),
                  ].join(' ')}
                </small>
              </div>
            </li>
          );
        })}
      </ul>
      {me && <p className="bb-window-text">The income is what this {label.toLowerCase()} would bring you now.</p>}
    </>
  );
};

/** What a building on the map does now. */
function tileText(state: BrassState, tile: BuiltTile, youId: string | null): string {
  const whose = whoseText(state, tile.ownerId, youId);
  const { goods, sellable } = INDUSTRY_META[tile.type];
  const links = tile.linkVp ? ` Links to it count ${pointsText(tile.linkVp)} more.` : '';
  if (tile.flipped) return `It is ${whose === 'your' ? 'yours' : `${whose}`} and has turned over: ${pointsText(tile.vp)}.${links}`;
  return `It is ${whose === 'your' ? 'yours' : `${whose}`}. ${sellable ? `It waits for a buyer${tile.beerToSell ? `, and for ${tile.beerToSell} beer` : ''}.` : `It has ${tile.resources} ${goods} left.`} When it turns over: ${pointsText(tile.vp)}.`;
}

const Town: React.FC<{ state: BrassState; id: string; youId: string | null }> = ({ state, id, youId }) => {
  const loc = LOCATION_BY_ID[id];
  const buyers = state.merchants[id] ?? [];
  const links = LINK_EDGES.filter((e) => edgeEnds(e).includes(id));
  return (
    <>
      {loc.isMerchant ? (
        <>
          <p className="bb-window-text">
            {buyers.some((b) => b.demand !== 'blank') ? 'A merchant town. You can sell here what it buys.' : 'Nobody buys anything here in this game.'} Every link to it counts 2 points, and whoever is linked to it can buy coal from the market.
          </p>
          <ul className="bb-spaces">
            {buyers.map((b) => (
              <li key={b.slotIndex}>
                {b.demand === 'blank' ? <i /> : b.demand === 'wild' ? <strong>All</strong> : <img src={BRASS_ASSETS.industries[b.demand]} alt="" draggable={false} />}
                <div>
                  <b>{b.demand === 'blank' ? 'No buyer in this game' : b.demand === 'wild' ? 'Buys cotton, goods and pottery' : `Buys ${INDUSTRY_META[b.demand].goods}`}</b>
                  {b.demand !== 'blank' && <small>{b.beerAvailable ? `Has 1 beer. If you use it to sell, you get a gift: ${giftText(id)}.` : 'The beer is gone.'}</small>}
                </div>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <>
          <p className="bb-window-text">{loc.isFarmBrewery ? 'A farm with room for a brewery. You build here with a brewery card, or with the joker for any building.' : `${loc.slots.length === 1 ? 'One building fits' : `${loc.slots.length} buildings fit`} into this city.`}</p>
          <ul className="bb-spaces">
            {loc.slots.map(({ slotIndex, allowed }) => {
              const tile = state.boardTiles[id]?.[slotIndex];
              return (
                <li key={slotIndex}>
                  {tile ? <TilePicture type={tile.type} level={tile.level} color={state.players.find((p) => p.id === tile.ownerId)?.color ?? '#888'} /> : <img src={BRASS_ASSETS.industries[allowed[0]]} alt="" draggable={false} />}
                  <div>
                    <b>{tile ? buildingIn(tile.type, tile.level, id) : `Free for ${allowed.map((a) => INDUSTRY_META[a].label.toLowerCase()).join(' or ')}`}</b>
                    {tile && <small>{tileText(state, tile, youId)}</small>}
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      )}
      <h3>Links</h3>
      <ul className="bb-links">
        {links.map((edge) => {
          const built = state.links[edge.id];
          const what = built?.era === 'canal' ? 'canal' : 'railway';
          return (
            <li key={edge.id}>
              <b>{edgeEnds(edge).filter((end) => end !== id).map(cityName).join(' and ')}</b>
              <span>{built ? `${whoseText(state, built.ownerId, youId)} ${what}` : edge.modes.length === 2 ? 'free' : edge.modes[0] === 'rail' ? 'free, only for a railway' : 'free, only for a canal'}</span>
            </li>
          );
        })}
      </ul>
    </>
  );
};

const TITLES = { rules: 'Rules', buildings: 'Buildings', market: 'Market' } as const;

interface BrassHelpCardProps {
  /** Without a match, there are only the rules. */
  state: BrassState | null;
  me: PlayerState | null;
  youId: string | null;
  start: HelpPage;
  onClose: () => void;
}

export const BrassHelpCard: React.FC<BrassHelpCardProps> = ({ state, me, youId, start, onClose }) => {
  const [{ page }, setPage] = useState<{ page: HelpPage['page'] }>(start);
  const footer = <Back label={state ? 'Back to the game' : 'Back'} onBack={onClose} />;
  if (page === 'town' && start.page === 'town' && state) {
    return <BrassWindow title={cityName(start.id)} onClose={onClose} footer={footer}><Town state={state} id={start.id} youId={youId} /></BrassWindow>;
  }
  return (
    <BrassWindow title={page === 'town' ? 'Rules' : TITLES[page]} wide onClose={onClose} footer={footer}>
      <div className="bb-tabs" role="group" aria-label="What to read">
        {(['rules', 'buildings', ...(state ? ['market' as const] : [])] as const).map((p) => <button key={p} type="button" aria-pressed={p === page} onClick={() => setPage({ page: p })}>{TITLES[p]}</button>)}
      </div>
      {page === 'rules' && <div className="bb-rules">{RULES(state?.maxRoundsPerEra ?? null).map(({ title, text }) => <section key={title}><h3>{title}</h3><p>{text}</p></section>)}</div>}
      {page === 'buildings' && <Buildings first={(start.page === 'buildings' && start.type) || 'cotton'} me={me} />}
      {page === 'market' && state && (
        <>
          <p className="bb-window-text">
            The next coal costs £{coalPrice(state)}, the next iron £{ironPrice(state)}. Each one that somebody buys makes the next one dearer or as dear. When somebody builds a coal mine with a link to a merchant town, or an iron works anywhere, the market buys what it has room for, and pays these prices.
          </p>
          <BrassMarkets state={state} />
          <p className="bb-window-text">You need the market only when no mine or iron works on the map can help you: what stands on the map is free.</p>
        </>
      )}
    </BrassWindow>
  );
};
