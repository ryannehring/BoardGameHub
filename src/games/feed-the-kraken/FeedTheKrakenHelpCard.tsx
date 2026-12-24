import React, { useState } from 'react';
import { PartyDialog } from '../../hub/PartyDialog';
import { SPACE_ICON } from './assets';
import { NextStop } from './CrewBoard';
import { buildNavigationDeck, FACTION_META, MAP_ACTION_INFO, NAV_EFFECT_INFO, teamCounts } from './data';
import { CourseCard } from './pieces';
import { OnBoard, TEAM_ART } from './Secrets';
import { listNames } from './story';
import type { FeedTheKrakenState, JourneyType, MapNode, NavColor, NavEffect } from './types';

const SPACES = ['cabin_search', 'flogging', 'off_with_tongue', 'feed_the_kraken'] as const;

const CARDS: readonly [NavColor, NavEffect][] = [
  ['blue', 'drunk'], ['blue', 'disarmed'], ['red', 'drunk'], ['red', 'mermaid'], ['red', 'telescope'], ['red', 'armed'], ['yellow', 'cult_uprising'],
];

/** “9 red, 5 yellow and 5 blue” */
const deckOf = (journey: JourneyType) => {
  const deck = buildNavigationDeck(journey);
  return `${listNames((['red', 'yellow', 'blue'] as const).map((c) => `${deck.filter((x) => x.color === c).length} ${c}`))} cards.`;
};

/** One space on the chart: what happens there, and where the three colors lead. */
const Space: React.FC<{ state: FeedTheKrakenState; node: MapNode }> = ({ state, node }) => {
  const image = node.action !== 'none' && SPACE_ICON[node.action];
  const now = state.phase.startsWith('map_') && state.shipNodeId === node.id;
  const used = state.consumedActionNodes.includes(node.id) && !now;
  if (node.harborWinner) {
    const team = FACTION_META[node.harborWinner];
    return (
      <div className="ftk-help-row"><img src={TEAM_ART[node.harborWinner]} alt="" /><p>When the ship gets here, <b style={{ color: team.color }}>{team.team.toLowerCase()} win{node.harborWinner === 'cult' ? 's' : ''}</b>.</p></div>
    );
  }
  return (
    <>
      <div className="ftk-help-row">{image && <img src={image} alt="" />}<p><b>{MAP_ACTION_INFO[node.action].title}.</b> {used ? 'This has already happened, so the space is used up.' : MAP_ACTION_INFO[node.action].description}{now && ' It is happening right now.'}</p></div>
      <NextStop state={{ ...state, shipNodeId: node.id }} title="From here…" />
    </>
  );
};

const PAGES = ['The game', 'Cards', 'Spaces'] as const;

export const FeedTheKrakenHelpCard: React.FC<{ state: FeedTheKrakenState | null; node: MapNode | null; onClose: () => void }> = ({ state, node, onClose }) => {
  const [page, setPage] = useState<(typeof PAGES)[number]>('The game');
  if (node && state) return <PartyDialog title={node.name} onClose={onClose} className="ftk-pop"><Space state={state} node={node} /></PartyDialog>;
  return (
    <PartyDialog title="How to play" onClose={onClose} maxWidth={760} className="ftk-pop">
      <div className="ftk-pages" role="tablist" aria-label="Pages">
        {PAGES.map((p) => <button key={p} type="button" role="tab" aria-selected={p === page} onClick={() => setPage(p)}>{p}</button>)}
      </div>
      {page === 'The game' && (
        <>
          <ul className="ftk-teams">
            {(['pirate', 'cult', 'sailor'] as const).map((f) => (
              <li key={f} style={{ '--team': FACTION_META[f].color } as React.CSSProperties}>
                <img src={TEAM_ART[f]} alt="" /><b>{FACTION_META[f].team}</b><p>{FACTION_META[f].summary}</p>
              </li>
            ))}
          </ul>
          {state ? <OnBoard crew={state.players.length} /> : (
            <details className="ftk-more">
              <summary>How many of each?</summary>
              <ul>{[5, 6, 7, 8, 9, 10, 11].map((n) => { const t = teamCounts(n); return <li key={n}><b>{n} players:</b> {t.sailors}, {t.pirates}, {t.cult}</li>; })}</ul>
            </details>
          )}
          <h3>Every round</h3>
          <ol className="ftk-steps">
            <li><b>Crew.</b> The captain picks a lieutenant and a navigator. Whoever steered last round has to rest: the navigator, with 7 or more players also the lieutenant, and with 9 or more also the captain.</li>
            <li><b>Vote.</b> Everyone else secretly puts guns in a bag. With enough guns (3 for up to 7 players, 4 for 8 or 9, 5 for 10 or 11) there is a mutiny: the captain loses the job but stays in the game, and whoever put in the most becomes captain and picks a new crew. The guns are gone for good then. With too few, everyone gets their guns back.</li>
            <li><b>Steer.</b> The captain sees two cards and puts one in the logbook. The lieutenant does the same with two more. The navigator sees both cards from the logbook and plays one. All other cards are thrown away unseen.</li>
            <li><b>Sail.</b> The ship follows the color. First the space does something, then the card.</li>
          </ol>
          <p><b>A tie in a mutiny?</b> The old captain crosses out one of the tied players. Whoever is crossed out crosses out the next one. The last one left is captain.</p>
          <p><b>No guns left?</b> New ones only turn up with an “armed” card, which is only on board on a long trip, or in a cult ritual.</p>
          <p><b>No good card at the wheel?</b> The navigator can refuse and jump overboard. They are out of the game, but can still win with their team.</p>
          <p>You may say anything you like about your team and your cards, true or not.</p>
        </>
      )}
      {page === 'Cards' && (
        <>
          <p>The color says where the ship goes. The rest happens afterwards.</p>
          <div className="ftk-courses" data-n="many">{CARDS.map(([color, effect]) => <CourseCard key={color + effect} card={{ color, effect }} />)}</div>
          <ul className="ftk-effects">{[...new Set(CARDS.map(([, effect]) => effect))].map((e) => <li key={e}><b>{NAV_EFFECT_INFO[e].title}.</b> {NAV_EFFECT_INFO[e].description}</li>)}</ul>
          <h3>How many are there?</h3>
          <ul className="ftk-effects">
            {(['quick', 'long'] as const).map((j) => <li key={j}><b>{j === 'quick' ? 'Short trip' : 'Long trip'}:</b> {deckOf(j)}</li>)}
          </ul>
          <p>A card that was played is gone for good. When fewer than four cards are left on the deck, all the cards from the sea are shuffled back in.</p>
          <h3>Cult rituals</h3>
          <p>There are five, in secret order: three times the cult leader recruits a player, once they hide three guns, and once they find out the teams of the captain, the lieutenant and the navigator.</p>
        </>
      )}
      {page === 'Spaces' && (
        <>
          {SPACES.map((id) => <div key={id} className="ftk-help-row"><img src={SPACE_ICON[id]} alt="" /><p><b>{MAP_ACTION_INFO[id].title}.</b> {MAP_ACTION_INFO[id].description}</p></div>)}
          <p>Every space works only once. Tap a space on the chart to see where it leads.</p>
        </>
      )}
    </PartyDialog>
  );
};
