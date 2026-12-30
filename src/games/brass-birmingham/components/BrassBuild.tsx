import React, { useState } from 'react';
import { TilePicture } from '../BrassBoard';
import { buildOptions, wrongCard, type BuildOption } from '../buildOptions';
import { cardName, cardNote, cardPhrase, INDUSTRY_META, LOCATION_BY_ID, ROMAN, tileTitle } from '../data';
import { checkBuildLegality, getLowestTileDef, pounds, type CoalSourcePlan, type ResourceSourceRef } from '../engine';
import { buildingFacts, cityName, incomeAfter, pointsText, priceText, shortText, whoseText, type Fact } from '../tell';
import type { BrassAction, BrassState, CardDef, PlayerState } from '../types';
import { Back, BrassWindow, Chips, Go, Option } from './BrassWindow';

export const Facts: React.FC<{ facts: readonly Fact[] }> = ({ facts }) => (
  <dl className="bb-facts">{facts.map(({ word, text }) => <div key={word}><dt>{word}</dt><dd>{text}</dd></div>)}</dl>
);

const idOf = ({ type, over }: BuildOption): string => `${type}${over ? ' over' : ''}`;
const spot = ({ locationId, slotIndex }: ResourceSourceRef): string => `${locationId}:${slotIndex}`;

interface SourceChipsProps {
  state: BrassState;
  youId: string | null;
  what: 'coal' | 'iron';
  from: readonly (ResourceSourceRef & { available: number })[];
  /** Where it comes from now, the chosen one first. */
  used: readonly ResourceSourceRef[];
  onPick: (from: ResourceSourceRef) => void;
}

/** Whose coal or iron it is. The buttons keep their places, whatever is chosen. */
export const SourceChips: React.FC<SourceChipsProps> = ({ state, youId, what, from, used, onPick }) => {
  const sources = [...from].sort((a, b) => spot(a).localeCompare(spot(b)));
  return (
    <Chips
      label={what === 'coal' ? 'Whose coal? An empty mine turns over for its owner.' : 'Whose iron? Empty works turn over for their owner.'}
      value={used.map(spot).find((id) => sources.some((s) => spot(s) === id)) ?? ''} onPick={(id) => onPick(sources.find((s) => spot(s) === id)!)}
      options={sources.map((s) => ({ id: spot(s), label: `${cityName(s.locationId)}: ${whoseText(state, state.boardTiles[s.locationId][s.slotIndex]!.ownerId, youId)} ${what === 'coal' ? 'mine' : 'works'}, ${s.available} left` }))}
    />
  );
};

/** The nearest coal has to go first. Only between mines that are equally far away there is a choice. */
function tiedMines({ candidates = [], mineSources }: CoalSourcePlan) {
  const last = mineSources[mineSources.length - 1];
  const far = candidates.find((c) => last && spot(c) === spot(last))?.dist;
  return candidates.filter((c) => c.dist === far);
}

interface BrassBuildProps {
  state: BrassState;
  me: PlayerState;
  youId: string | null;
  card: CardDef;
  locationId: string;
  /** The space that was tapped, if it was one. */
  slotIndex: number | null;
  /** Other cards on the hand that can build in this town. */
  otherCards: readonly CardDef[];
  onCard: (card: CardDef) => void;
  onBuild: (action: BrassAction) => void;
  onClose: () => void;
}

/** What to build in a town: every building with its price, and what it brings. */
export const BrassBuild: React.FC<BrassBuildProps> = ({ state, me, youId, card, locationId, slotIndex, otherCards, onCard, onBuild, onClose }) => {
  const town = LOCATION_BY_ID[locationId].name;
  const wrong = wrongCard(state, me.id, card, locationId);
  const options = wrong ? [] : buildOptions(state, me.id, card, locationId, slotIndex);
  const possible = options.filter((o) => o.check.ok);
  const [picked, setPicked] = useState<string | null>(possible.length === 1 ? idOf(possible[0]) : null);
  const [space, setSpace] = useState<number | null>(null);
  const [coal, setCoal] = useState<ResourceSourceRef | null>(null);
  const [iron, setIron] = useState<ResourceSourceRef | null>(null);

  const chosen = possible.find((o) => idOf(o) === picked) ?? null;
  const at = chosen ? (space !== null && chosen.spaces.includes(space) ? space : chosen.spaces[0]) : 0;
  const sources = { ...(coal && { coalSources: [coal] }), ...(iron && { ironSources: [iron] }) };
  const check = chosen && checkBuildLegality(state, me.id, card, locationId, at, chosen.type, sources);
  const short = check && shortText(state, me, check.totalCost);

  const pick = (option: BuildOption) => {
    setPicked(idOf(option));
    setSpace(null);
    setCoal(null);
    setIron(null);
  };

  return (
    <BrassWindow
      title={`Build in ${town}`} onClose={onClose} peek
      text={wrong ?? (possible.length ? undefined : `With ${cardPhrase(card)} you cannot build here now.`)}
      footer={(
        <>
          <Back onBack={onClose} />
          {possible.length > 0 && (
            <Go
              label={chosen ? `Build the ${INDUSTRY_META[chosen.type].label.toLowerCase()}` : 'Build'} why={chosen ? null : 'Choose a building first'}
              note={check ? `£${check.totalCost} of your £${me.money}, ${cardNote(card)}` : undefined}
              onGo={() => onBuild({ type: 'build', playerId: me.id, cardId: card.id, locationId, slotIndex: at, industryType: chosen!.type, ...sources })}
            />
          )}
        </>
      )}
    >
      {options.map((option) => {
        const def = option.check.tileDef ?? getLowestTileDef(me, option.type);
        const isChosen = option === chosen;
        const now = isChosen && check ? check : option.check;
        const { from, to } = incomeAfter(me, def?.incomeSteps ?? 0);
        return (
          <Option
            key={idOf(option) + option.spaces[0]} chosen={isChosen} why={option.check.ok ? null : option.check.reason ?? 'Not possible now.'} onPick={() => pick(option)}
            picture={def && <TilePicture type={option.type} level={def.level} color={me.color} />}
            title={def ? tileTitle(option.type, def.level) : INDUSTRY_META[option.type].label} side={option.check.ok ? `£${now.totalCost}` : undefined}
            text={def && `${option.over ? `Instead of ${whoseText(state, option.over.ownerId, youId)} level ${ROMAN[option.over.level]}${option.over.flipped ? ` with its ${pointsText(option.over.vp)}` : ''}. ` : ''}${pointsText(def.vp)}, income ${pounds(from)} → ${pounds(to)}`}
          >
            {isChosen && def && check && (
              <div className="bb-option-more">
                {option.spaces.length > 1 && (
                  <Chips
                    label="On which space?" value={at} onPick={setSpace}
                    options={option.spaces.map((s) => ({ id: s, label: `The one for ${LOCATION_BY_ID[locationId].slots[s].allowed.map((t) => INDUSTRY_META[t].label.toLowerCase()).join(' or ')}` }))}
                  />
                )}
                {check.coalPlan?.hasTie && <SourceChips state={state} youId={youId} what="coal" from={tiedMines(check.coalPlan)} used={check.coalPlan.mineSources} onPick={setCoal} />}
                {check.ironPlan?.hasChoice && <SourceChips state={state} youId={youId} what="iron" from={check.ironPlan.candidates ?? []} used={check.ironPlan.worksSources} onPick={setIron} />}
                <Facts facts={[...(def.coalCost + def.ironCost > 0 ? [{ word: 'Price', text: priceText(check) }] : []), ...buildingFacts(state, me, def)]} />
              </div>
            )}
          </Option>
        );
      })}
      {short && <p className="bb-warn">{short}</p>}
      {otherCards.length > 0 && (wrong || possible.length === 0) && (
        <div className="bb-other-cards">
          <h3>{otherCards.length === 1 ? 'This card of yours works here' : 'These cards of yours work here'}</h3>
          {otherCards.map((other) => <button key={other.id} type="button" onClick={() => onCard(other)}>Take {cardName(other)} instead</button>)}
        </div>
      )}
    </BrassWindow>
  );
};
