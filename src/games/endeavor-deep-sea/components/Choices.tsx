import React from 'react';
import { personOf } from '../../../hub/words';
import { diveTokenArt, journalArt, zoneArt, zoneBackArt } from '../assets';
import { ATTR_META, ATTRIBUTES, attributeLevel, COLUMN_LETTERS, diveTokenById, scenarioFor, specialistById, zoneFor } from '../data';
import { discoverLock, fundingOptions, legalColsForDepth, legalColsForZone, legalDiscoverDepths, returnableDiscs } from '../engine';
import { anyActionLeft, canGoOn, canUseCrew, isTokenUseful, promoteStep, siteOptions, travelPlan, type SiteOption } from '../options';
import {
  ACTION_NAME, cap, count, crewName, crewText, goalText, optionText, rewardsText, spaceText, spoken, theZone, trackStepText, trackText, whyNotTexts, zoneLines,
} from '../tell';
import type { AttributeId, EndeavorState, PendingPrompt } from '../types';
import { impactSourceText } from './Impact';
import { Choice, tokenEffect, type Place, type TableView } from './parts';

interface ChoicesProps {
  view: TableView;
  /** The zone that is shown large on the map */
  zoneId: string;
  onZone: (zoneId: string) => void;
  /** Where the choice is made, if that is not in sight */
  elsewhere: Place | null;
  onGo: (place: Place) => void;
}

type Prompt<K extends PendingPrompt['kind']> = Extract<PendingPrompt, { kind: K }>;

const SHOW: Record<Place, string> = {
  ocean: 'Show the ocean', crew: 'Show your crew', hire: 'Show who you can hire', journals: 'Show the journals', impact: 'Show the Impact board', players: 'Show the players',
};

/** The Dive token that somebody has kept. It can be used at any time in the own turn. */
const KeptToken: React.FC<{ view: TableView }> = ({ view: { state, seat, act, ask } }) => {
  const id = seat === null ? null : state.players[seat].storedDiveToken;
  if (seat === null || !id) return null;
  const token = diveTokenById(id);
  const useful = isTokenUseful(state, seat, id);
  const same = token.effect.kind === 'research';
  const use = { type: 'use-stored-dive', mode: 'effect' } as const;
  return (
    <div className="eds-token">
      <img src={diveTokenArt(id)} alt="" />
      <p>The token you kept</p>
      <div className="eds-elsewhere">
        <button type="button" className="eds-btn" onClick={() => (useful ? act(use) : ask({ title: 'Use the token anyway?', text: `“${token.name}” does nothing right now. You can keep it, or trade it for ${token.research} research.`, yes: 'Use it anyway', action: use }))}>
          Use: {tokenEffect(state, seat, id)}
        </button>
        {!same && <button type="button" className="eds-btn" onClick={() => act({ type: 'use-stored-dive', mode: 'research' })}>Trade: {token.research} research</button>}
      </div>
    </div>
  );
};

/** Travel, and everything that can be done at the zone in sight. The other zones are named. */
const StepChoices: React.FC<ChoicesProps & { prompt: Prompt<'action-step'> }> = ({ view, prompt, zoneId, onZone }) => {
  const { state, act, ask } = view;
  const { seat, remaining } = prompt;
  const options = siteOptions(state, seat, remaining);
  const plan = travelPlan(state, seat, remaining);
  const boats = plan?.boats.filter((boat) => boat.to.includes(zoneId)) ?? [];
  const promote = promoteStep(state, seat, remaining);
  const possible = anyActionLeft(state, seat, remaining);
  const here = options.filter((o) => o.zoneId === zoneId);
  const others = [...new Set(options.map((o) => o.zoneId))].filter((id) => id !== zoneId);
  const arrival = rewardsText(zoneFor(state, zoneId).arrivalBonus);
  // Then the line above says it already.
  const justTravel = remaining.length === 1 && remaining[0].options.length === 1 && !remaining[0].orPromote;
  const image = (o: SiteOption) => (o.kind === 'journal' ? journalArt(o.journalId!) : undefined);
  const leaveOut = (stepIndex: number) => {
    const { options: kinds, orPromote } = remaining[stepIndex];
    const what = kinds.length === 1 && !orPromote ? ACTION_NAME[kinds[0]] : 'this action';
    const works = anyActionLeft(state, seat, [remaining[stepIndex]]);
    const action = { type: 'skip-action-step', stepIndex } as const;
    return (
      <button
        key={stepIndex} type="button" className="eds-btn"
        onClick={() => (works ? ask({ title: `Leave out ${what}?`, text: 'You can still do something with it. The disc for it is spent either way.', yes: 'Leave it out', no: 'Go back', action }) : act(action))}
      >
        Leave out {remaining.length > 1 || kinds.length === 1 ? what : 'the action'}
      </button>
    );
  };
  return (
    <>
      {!possible && <button type="button" className="eds-btn is-bright" onClick={() => act({ type: 'skip-action-step' })}>Go on</button>}
      {plan && boats.map((boat) => (
        <Choice
          key={boat.vesselId} bright symbol="travel" title={`Sail to ${theZone(state, zoneId)}`}
          note={[boats.length > 1 ? `With the submarine at ${theZone(state, boat.zoneId)}.` : '', arrival ? `You get ${spoken(arrival)}.` : ''].filter(Boolean).join(' ') || undefined}
          onClick={() => act({ type: 'do-travel', vesselId: boat.vesselId, targetZoneId: zoneId, stepIndex: plan.stepIndex })}
        />
      ))}
      {here.map((o) => (
        <Choice key={o.id} bright={options.length === 1 && !plan && promote < 0} symbol={o.kind === 'journal' ? undefined : o.kind} image={image(o)} {...optionText(o)} onClick={() => act(o.action)} />
      ))}
      {promote >= 0 && <Choice symbol="promote" title="Promote somebody" note="The card turns over and can do more." onClick={() => act({ type: 'do-promote', stepIndex: promote })} />}
      {others.length > 0 && (
        <div className="eds-elsewhere">
          {others.map((id) => (
            <button key={id} type="button" className="eds-btn" onClick={() => onZone(id)}>{zoneFor(state, id).name}: {count(options.filter((o) => o.zoneId === id).length, 'action')}</button>
          ))}
        </div>
      )}
      {plan && boats.length === 0 && !justTravel && <p>Travel: tap a glowing zone on the map.</p>}
      {whyNotTexts(state, seat, remaining).map((text) => <p key={text}>{text}</p>)}
      <KeptToken view={view} />
      {possible && <div className="eds-elsewhere">{remaining.map((_, i) => leaveOut(i))}</div>}
    </>
  );
};

/** All the ways to draw two zones from these depths */
function depthPairs(state: EndeavorState, depths: readonly (1 | 2 | 3 | 4 | 5)[]) {
  return depths.flatMap((a, i) => depths.slice(i).filter((b) => a !== b || state.zoneDecks[a].length > 1 || depths.length === 1).map((b) => [a, b] as [typeof a, typeof b]));
}

const DrawChoices: React.FC<{ view: TableView; prompt: Prompt<'discover-draw'> }> = ({ view: { state, act }, prompt }) => {
  const depths = legalDiscoverDepths(state, prompt.minDepth, prompt.maxDepth, prompt.ignoreAbove);
  const locked = ([1, 2, 3, 4, 5] as const).filter((d) => d >= prompt.minDepth && d <= prompt.maxDepth && discoverLock(state, d) !== null);
  return (
    <>
      <div className="eds-pairs">
        {depthPairs(state, depths).map(([a, b]) => (
          <button key={`${a} ${b}`} type="button" className="eds-choice" onClick={() => act({ type: 'discover-draw', depths: [a, b] })}>
            <img src={zoneBackArt(a)} alt="" /><img src={zoneBackArt(b)} alt="" />
            <span><b>{a === b ? `Two from depth ${a}` : `Depth ${a} and depth ${b}`}</b></span>
          </button>
        ))}
      </div>
      {locked.map((d) => <p key={d}>Depth {d} opens as soon as somebody has {count(discoverLock(state, d)!, 'step')} on the Cleanup track.</p>)}
    </>
  );
};

/** The zones that were found, and the squares where each of them fits */
const PlaceChoices: React.FC<{ view: TableView; prompt: Prompt<'discover-place'> }> = ({ view: { state, act, inspect }, prompt }) => (
  <>
    {prompt.drawnIds.map((id) => {
      const def = zoneFor(state, id);
      const cols = legalColsForZone(state, id, prompt.ignoreAbove);
      const brings = rewardsText(def.discoveryBonus);
      const lines = zoneLines(state, { zoneId: id, discs: {}, diveTokens: Array<string>(def.diveCount ?? 0).fill(''), diveTokenSites: def.diveSites?.flatMap((site) => Array<string>(site.count).fill(site.id)) });
      const has = (['sonar', 'dive', 'conserve'] as const).filter((kind) => lines.some((line) => line.symbol === kind)).map((kind) => ACTION_NAME[kind]);
      const journals = def.journalSites.length;
      return (
        <section key={id} className="eds-found">
          <button type="button" className="eds-picture" aria-label={`Look closely: ${def.name}`} onClick={() => inspect({ kind: 'zone', zoneId: id })}><img src={zoneArt(id)} alt="" /></button>
          <div>
            <b>{def.name}</b> <small>depth {def.depth}</small>
            <p>{brings ? `You get ${spoken(brings)}. ` : ''}Here you can: {[...has, ...(journals > 0 ? [ACTION_NAME.journal] : [])].join(', ')}.</p>
          </div>
          <div className="eds-elsewhere">
            {cols.map((col) => <button key={col} type="button" className="eds-btn is-bright" onClick={() => act({ type: 'discover-place', zoneId: id, col })}>Place at {COLUMN_LETTERS[col]}{def.depth}</button>)}
            {cols.length === 0 && <p>There is no room for it.</p>}
          </div>
        </section>
      );
    })}
  </>
);

const TokenChoices: React.FC<{ view: TableView; prompt: Prompt<'dive-resolve'> }> = ({ view: { state, act, ask }, prompt: { seat, tokenId, spend } }) => {
  const player = state.players[seat];
  const token = diveTokenById(tokenId);
  const useful = isTokenUseful(state, seat, tokenId);
  const kept = player.storedDiveToken;
  const room = 12 - player.research;
  const use = { type: 'resolve-dive', mode: 'effect' } as const;
  return (
    <>
      <div className="eds-foundtoken"><img src={diveTokenArt(tokenId)} alt="" /><b>{token.name}</b></div>
      <Choice symbol="research" title={`Take ${token.research} research`} note={room < token.research ? `You have ${player.research}, and 12 is the most.` : undefined} onClick={() => act({ type: 'resolve-dive', mode: 'research' })} />
      {token.effect.kind !== 'research' && (
        <Choice
          symbol="dive" title={`Use it now: ${tokenEffect(state, seat, tokenId)}`} note={useful ? undefined : 'This does nothing right now.'}
          onClick={() => (useful ? act(use) : ask({ title: 'Use it anyway?', text: `“${token.name}” does nothing right now.`, yes: 'Use it anyway', no: 'Choose again', action: use }))}
        />
      )}
      {!spend && (
        <Choice
          image={diveTokenArt(tokenId)} title={kept ? `Keep it, and use “${diveTokenById(kept).name}” now` : 'Keep it for later'}
          note={kept ? 'You can keep only one token.' : 'You can use it in any of your turns. That needs no disc.'} onClick={() => act({ type: 'resolve-dive', mode: 'store' })}
        />
      )}
    </>
  );
};

const TrackChoices: React.FC<{ view: TableView; attrs: readonly AttributeId[]; seat: number }> = ({ view: { state, act }, attrs, seat }) => (
  <div className="eds-tracks-pick">
    {attrs.map((attr) => {
      const value = state.players[seat].attributes[attr];
      const { to, text } = trackStepText(attr, value);
      return <Choice key={attr} symbol={attr} title={`${ATTR_META[attr].name} ${value} → ${to}`} note={text} onClick={() => act({ type: 'choose-attr', attr })} />;
    })}
  </div>
);

/** What the player at this device can do now. The line above says what it is about. */
export const Choices: React.FC<ChoicesProps> = (props) => {
  const { view, zoneId, elsewhere, onGo } = props;
  const { state, seat, mine, act, ask } = view;
  if (!mine || seat === null) return null;
  const player = state.players[seat];
  const prompt = state.pending[0];
  const go = elsewhere && <button type="button" className="eds-btn is-bright" onClick={() => onGo(elsewhere)}>{SHOW[elsewhere]}</button>;

  if (!prompt) {
    if (state.phase === 'recruit') return go;
    const over = state.turnActivated || state.tokenUsed;
    const left = canGoOn(state, seat);
    const crewReady = !state.turnActivated && canUseCrew(state, seat);
    const pass = { type: 'pass' } as const;
    return (
      <>
        {crewReady && go}
        <KeptToken view={view} />
        {over ? (
          <button type="button" className={`eds-btn${crewReady ? '' : ' is-bright'}`} onClick={() => act({ type: 'end-turn' })}>End your turn</button>
        ) : (
          <button
            type="button" className={`eds-btn${left ? '' : ' is-bright'}`}
            onClick={() => (left ? ask({
              title: 'Pass already?', yes: 'Pass', no: 'Go on playing', action: pass,
              text: `You still have ${[player.stagingDiscs > 0 && count(player.stagingDiscs, 'disc'), player.storedDiveToken && 'a token'].filter(Boolean).join(' and ')}. After you pass, you wait ${state.round < state.maxRounds ? 'until the next round' : 'for the end of the match'}.`,
            }) : act(pass))}
          >
            Pass
          </button>
        )}
      </>
    );
  }

  switch (prompt.kind) {
    case 'any-attr':
      return <TrackChoices view={view} attrs={ATTRIBUTES} seat={seat} />;
    case 'lowest-attr':
      return <TrackChoices view={view} attrs={prompt.options} seat={seat} />;
    case 'action-step':
      return <>{go}<StepChoices {...props} prompt={prompt} /></>;
    case 'pick-launch': {
      const arrival = rewardsText(zoneFor(state, zoneId).arrivalBonus);
      const fits = state.zones.some((z) => z.zoneId === zoneId && z.depth === 1);
      return (
        <>
          {go}
          {fits && <Choice bright symbol="travel" title={`Start at ${theZone(state, zoneId)}`} note={arrival ? `You get ${spoken(arrival)}.` : undefined} onClick={() => act({ type: 'choose-launch', zoneId })} />}
        </>
      );
    }
    case 'discover-draw':
      return <DrawChoices view={view} prompt={prompt} />;
    case 'discover-place':
      return <PlaceChoices view={view} prompt={prompt} />;
    case 'move-zone': {
      const { depth } = state.zones.find((z) => z.zoneId === prompt.zoneId)!;
      return (
        <div className="eds-elsewhere">
          {legalColsForDepth(state, depth).map((col) => <button key={col} type="button" className="eds-btn is-bright" onClick={() => act({ type: 'move-zone', col })}>To {COLUMN_LETTERS[col]}{depth}</button>)}
        </div>
      );
    }
    case 'dive-keep':
      return (
        <>
          {prompt.tokenIds.map((id, index) => (
            <Choice key={index} image={diveTokenArt(id)} title={diveTokenById(id).name} note={`${cap(tokenEffect(state, seat, id))}, or ${diveTokenById(id).research} research.`} onClick={() => act({ type: 'keep-dive', index })} />
          ))}
        </>
      );
    case 'dive-resolve':
      return <TokenChoices view={view} prompt={prompt} />;
    case 'goal-option': {
      const goal = scenarioFor(state).goals.find((g) => g.id === prompt.goalId);
      return <>{goal?.options?.map((option) => <Choice key={option.id} title={option.label} note={goalText(goal, state.mode, state.players.length, option)} onClick={() => act({ type: 'choose-goal-option', optionId: option.id })} />)}</>;
    }
    case 'promote':
      return (
        <>
          {go}
          <button type="button" className="eds-btn" onClick={() => ask({ title: 'Promote nobody?', text: 'You lose this promotion.', yes: 'Promote nobody', action: { type: 'choose-promote', uid: null } })}>Promote nobody</button>
        </>
      );
    case 'impact': {
      const { printed } = scenarioFor(state);
      const source = impactSourceText(state, prompt.source);
      return (
        <>
          {source && <p>{source}</p>}
          {go}
          {printed && !printed.mustPlaceImpact && (
            <button type="button" className="eds-btn" onClick={() => ask({ title: 'Leave out this marker?', text: 'You lose it, and what its space would bring.', yes: 'Leave it out', action: { type: 'choose-impact', hexId: null } })}>Leave out this marker</button>
          )}
        </>
      );
    }
    case 'reassign':
      return (
        <>
          {go}
          <button type="button" className="eds-btn" onClick={() => ask({ title: 'Leave the rest?', text: `You can still take back ${count(prompt.remaining, 'disc')}. Whoever keeps a disc cannot work this round.`, yes: 'Leave the rest', action: { type: 'reassign-done' } })}>Leave the rest</button>
        </>
      );
    case 'copy-specialist':
      return go;
    case 'return-disc':
      return (
        <>
          {returnableDiscs(state, seat, prompt.from).map(({ zoneId: at, siteId }) => (
            <Choice key={`${at} ${siteId}`} image={zoneArt(at)} title={zoneFor(state, at).name} note={spaceText(state, at, siteId)} onClick={() => act({ type: 'return-disc', zoneId: at, siteId })} />
          ))}
        </>
      );
    case 'funding': {
      const { attrs, crew } = fundingOptions(state, seat);
      return (
        <>
          {attrs.map((attr) => {
            const value = player.attributes[attr];
            const to = Math.max(0, value - 2);
            return <Choice key={attr} symbol={attr} title={`${ATTR_META[attr].name} ${value} → ${to}`} note={trackText(attr, attributeLevel(to), personOf(player.name, seat === view.me))} onClick={() => act({ type: 'cut-track', attr })} />;
          })}
          {crew.map((sp) => (
            <Choice key={sp.uid} symbol="promote" title={`${crewName(sp.defId, true)} turns back`} note={`${crewName(sp.defId)}: ${crewText(specialistById(sp.defId), false).can || 'nothing to do before a promotion'}.`} onClick={() => act({ type: 'demote', uid: sp.uid })} />
          ))}
        </>
      );
    }
    case 'close-zone':
      return (
        <>
          {prompt.options.map((id) => (
            <Choice key={id} image={zoneArt(id)} title={`Close ${theZone(state, id)}`} note={`${count(Object.keys(state.zones.find((z) => z.zoneId === id)?.discs ?? {}).length, 'disc')} there`} onClick={() => act({ type: 'close-zone', zoneId: id })} />
          ))}
        </>
      );
  }
};
