import React, { useState } from 'react';
import { Plus, Undo2 } from 'lucide-react';
import { listNames } from '../../../hub/words';
import { TilePicture } from '../BrassBoard';
import { INDUSTRY_META, INDUSTRY_TILES, ROMAN, tileTitle } from '../data';
import { buildingsToSell, canDevelopIndustry, planIronSupply, saleChoices, type ResourceSourceRef, type SellableTileOption } from '../engine';
import { beerText, buildingIn, cityName, incomeAfter, incomeChange, pointsText, shortText, whoseText } from '../tell';
import type { BrassAction, BrassState, IndustryTileDef, IndustryType, PlayerState, SellTileSelection } from '../types';
import { INDUSTRY_ORDER } from '../viewHelpers';
import { SourceChips } from './BrassBuild';
import { Back, BrassWindow, Go, Option } from './BrassWindow';

interface ChoiceProps {
  state: BrassState;
  me: PlayerState;
  youId: string | null;
}

const upper = (text: string): string => text[0].toUpperCase() + text.slice(1);

/** Who buys, and with whose beer. */
export const BrassSale: React.FC<ChoiceProps & { option: SellableTileOption; before: readonly SellTileSelection[]; onSale: (sale: SellTileSelection) => void; onClose: () => void }> = ({
  state, me, youId, option, before, onSale, onClose,
}) => {
  const { locationId, slotIndex, tile } = option;
  return (
    <BrassWindow
      title={`Sell the ${INDUSTRY_META[tile.type].goods} from ${cityName(locationId)}`} onClose={onClose} peek footer={<Back onBack={onClose} />}
      text={`Who buys, and where does the beer come from? Beer from the merchant brings a gift. The ${INDUSTRY_META[tile.type].label.toLowerCase()} turns over: ${incomeChange(incomeAfter(me, tile.incomeSteps))}, and ${pointsText(tile.vp)} at the next count.`}
    >
      {saleChoices(option, state, before).map((choice) => (
        <Option
          key={JSON.stringify(choice)} title={`To ${cityName(choice.merchantId)}`} text={`${upper(beerText(state, choice.beerSources, youId))}.`}
          onPick={() => onSale({ locationId, slotIndex, ...choice })}
        />
      ))}
    </BrassWindow>
  );
};

/** The second railway takes a beer. */
export const BrassBeer: React.FC<ChoiceProps & { sources: readonly ResourceSourceRef[]; onBeer: (from: ResourceSourceRef) => void; onClose: () => void }> = ({ state, youId, sources, onBeer, onClose }) => (
  <BrassWindow title="Whose beer?" text="Two railways at once take 1 beer. A brewery turns over when its last beer is gone." onClose={onClose} peek footer={<Back onBack={onClose} />}>
    {sources.map(({ locationId, slotIndex }) => {
      const tile = state.boardTiles[locationId][slotIndex]!;
      return (
        <Option
          key={`${locationId}:${slotIndex}`} picture={<TilePicture type="brewery" level={tile.level} color={state.players.find((p) => p.id === tile.ownerId)!.color} />}
          title={`${upper(whoseText(state, tile.ownerId, youId))} brewery in ${cityName(locationId)}`}
          text={tile.resources === 1 ? 'Its last beer. It turns over.' : `It has ${tile.resources} beer.`} onPick={() => onBeer({ locationId, slotIndex })}
        />
      );
    })}
  </BrassWindow>
);

/** The tile below the one that would go. */
function nextOf(player: PlayerState, type: IndustryType, gone: number): IndustryTileDef | null {
  let left = gone;
  for (const [i, stack] of player.mat[type].entries()) {
    if (left < stack.remaining) return INDUSTRY_TILES[type][i];
    left -= stack.remaining;
  }
  return null;
}

/** Which old tiles leave the stock: for iron, or one of them as a gift from Gloucester. */
export const BrassDevelop: React.FC<{ state: BrassState; me: PlayerState; youId: string | null; /** What is given for it. Without it, it is a gift. */ card: string | null; onDevelop: (types: IndustryType[], iron: ResourceSourceRef | null) => void; onNo: () => void }> = ({
  state, me, youId, card, onDevelop, onNo,
}) => {
  const gift = card === null;
  const [chosen, setChosen] = useState<IndustryType[]>([]);
  const [iron, setIron] = useState<ResourceSourceRef | null>(null);
  const most = gift ? 1 : 2;
  const plan = planIronSupply(state, chosen.length || 1, iron ? [iron] : []);
  const dear = !gift && plan.totalCost > me.money;
  const free = plan.worksSources.reduce((n, s) => n + s.count, 0);
  const works = listNames([...new Set(plan.worksSources.map((s) => cityName(s.locationId)))]);
  const paid = [...(free ? [`${free} iron from ${works} for free`] : []), ...(plan.marketCount ? [`£${plan.totalCost} for ${plan.marketCount} iron`] : []), card].join(', ');
  const count = (type: IndustryType) => chosen.filter((t) => t === type).length;
  const slots = Array.from({ length: most }, (_, i) => {
    const type = chosen[i];
    return type ? { type, def: canDevelopIndustry(me, type, chosen.slice(0, i).filter((t) => t === type).length).tileDef } : null;
  });
  const short = gift ? null : shortText(state, me, plan.totalCost);
  const one = planIronSupply(state, 1);
  const ironText = chosen.length === 2
    ? free === 2 ? `now both are free, from the iron works in ${works}.`
      : free === 1 && plan.marketCount === 1 ? `now 1 is free from the iron works in ${works}, and the other is £${plan.totalCost} at the market.`
      : `now both cost £${plan.totalCost} together at the market.`
    : free > 0 ? `now it is free, from the iron works in ${works}.`
    : `now that is £${plan.totalCost} at the market.`;
  return (
    <BrassWindow
      title={gift ? 'Gift from Gloucester' : 'Develop'} peek onClose={gift ? undefined : onNo}
      text={gift
        ? 'You may take one old tile out of your stock for free, so that you can build the better one below it.'
        : `Take one or two old tiles out of your stock, so that you can build the better ones below them. Each costs 1 iron: ${ironText}`}
      footer={(
        <>
          <Back label={gift ? 'No, thanks' : 'Back'} onBack={onNo} />
          <Go
            label={chosen.length === 2 ? 'Take both out' : 'Take it out'} note={gift ? 'For free' : paid}
            why={chosen.length === 0 ? 'Choose a tile first' : dear ? `The iron costs £${plan.totalCost}, and you have £${me.money}.` : null} onGo={() => onDevelop(chosen, iron)}
          />
        </>
      )}
    >
      <div className="bb-leaving">
        <span>{chosen.length === 0 ? 'Nothing leaves yet' : `${chosen.length === 1 ? 'This one leaves' : 'These two leave'} your stock. Tap ${chosen.length === 1 ? 'it' : 'one'} to put it back.`}</span>
        {slots.map((slot, i) => (slot?.def ? (
          <button key={i} type="button" onClick={() => setChosen(chosen.filter((_, j) => j !== i))} aria-label={`Put the ${tileTitle(slot.type, slot.def.level)} back`}>
            <TilePicture type={slot.type} level={slot.def.level} color={me.color} size={44} /> <Undo2 size={16} aria-hidden="true" />
          </button>
        ) : <i key={i}><Plus size={18} aria-hidden="true" /></i>))}
      </div>
      {!gift && one.hasChoice && <SourceChips state={state} youId={youId} what="iron" from={one.candidates ?? []} used={plan.worksSources} onPick={setIron} />}
      {INDUSTRY_ORDER.map((type) => {
        const { ok, tileDef, reason } = canDevelopIndustry(me, type, count(type));
        const next = ok ? nextOf(me, type, count(type) + 1) : null;
        return (
          <Option
            key={type} picture={tileDef && <TilePicture type={type} level={tileDef.level} color={me.color} size={44} />} title={tileDef ? tileTitle(type, tileDef.level) : INDUSTRY_META[type].label}
            why={ok ? (chosen.length === most ? (gift ? 'Only one can go.' : 'Two are the most.') : null) : reason ?? null} onPick={() => setChosen([...chosen, type])}
            text={next ? (next.id === tileDef?.id ? 'Below it is another one of the same level.' : `Below it: level ${ROMAN[next.level]}, £${next.cost}, ${pointsText(next.vp)}`) : 'Your last one. Nothing is below it.'}
          />
        );
      })}
      {short && <p className="bb-warn">{short}</p>}
    </BrassWindow>
  );
};

/** Somebody owes interest and has not enough money. */
export const BrassDebt: React.FC<{ state: BrassState; me: PlayerState; onSell: (action: BrassAction) => void }> = ({ state, me, onSell }) => {
  const [picked, setPicked] = useState<string | null>(null);
  const buildings = buildingsToSell(state, me.id);
  const chosen = buildings.find((b) => b.tile.uid === picked);
  const owed = state.debts?.[0].owed ?? 0;
  return (
    <BrassWindow
      title={`You owe £${owed}`} peek text="You cannot pay the interest for your loans. Sell a building for half its price. It leaves the map. If it brings more than you owe, you keep the rest."
      footer={(
        <Go
          label={chosen ? `Sell the ${INDUSTRY_META[chosen.tile.type].label.toLowerCase()}` : 'Sell'} why={chosen ? null : 'Choose a building first'}
          note={chosen && `It brings £${chosen.value}${chosen.value > owed ? `, so you keep £${chosen.value - owed}` : chosen.value < owed ? `, so you still owe £${owed - chosen.value}` : ', just enough'}`}
          onGo={() => onSell({ type: 'sell-building', playerId: me.id, locationId: chosen!.locationId, slotIndex: chosen!.slotIndex })}
        />
      )}
    >
      {buildings.map(({ tile, locationId, value }) => (
        <Option
          key={tile.uid} picture={<TilePicture type={tile.type} level={tile.level} color={me.color} />} title={buildingIn(tile.type, tile.level, locationId)} side={`£${value}`}
          text={tile.flipped ? `It has turned over. You lose its ${pointsText(tile.vp)}.` : 'It has not turned over yet.'} chosen={tile.uid === picked} onPick={() => setPicked(tile.uid)}
        />
      ))}
    </BrassWindow>
  );
};
