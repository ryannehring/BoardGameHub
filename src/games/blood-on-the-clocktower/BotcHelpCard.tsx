import React, { useState } from 'react';
import { PartyDialog } from '../../hub/PartyDialog';
import { getDistribution, SCRIPTS } from './data';
import { TEAM_WORDS } from './help';
import { CharacterList, TEAM_TOKEN } from './pieces';
import { claimedBy, TeamCounts } from './Secrets';
import { isTraveller } from './scriptCore';
import { WHISPERS_A_DAY } from './scriptEngine';
import type { BotcGameState, ScriptId } from './types';

const PAGES = ['The game', 'Characters', 'Good to know'] as const;

export const BotcHelpCard: React.FC<{ state: BotcGameState | null; scriptId: ScriptId; onClose: () => void }> = ({ state, scriptId, onClose }) => {
  const [page, setPage] = useState<(typeof PAGES)[number]>('The game');
  const script = SCRIPTS[state?.scriptId ?? scriptId];
  return (
    <PartyDialog title="How to play" onClose={onClose} maxWidth={820} className="ct-pop">
      <div className="ct-pages" role="tablist" aria-label="Pages">
        {PAGES.map((p) => <button key={p} type="button" role="tab" aria-selected={p === page} onClick={() => setPage(p)}>{p}</button>)}
      </div>
      {page === 'The game' && (
        <>
          <ul className="ct-sides">
            {(['townsfolk', 'outsider', 'minion', 'demon'] as const).map((t) => <li key={t} data-team={t}><img src={TEAM_TOKEN[t]} alt="" /><b>{TEAM_WORDS[t].many}</b><p>{TEAM_WORDS[t].text}</p></li>)}
          </ul>
          <p><b>Good</b> wins when the Demon is dead. <b>Evil</b> wins when only two players are left alive.</p>
          {state ? <TeamCounts state={state} usual /> : (
            <details className="ct-more">
              <summary>How many of each?</summary>
              <ul>{[5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15].map((n) => { const d = getDistribution(n); return <li key={n}><b>{n} players:</b> {d.townsfolk} Townsfolk, {d.outsiders} {d.outsiders === 1 ? 'Outsider' : 'Outsiders'}, {d.minions} {d.minions === 1 ? 'Minion' : 'Minions'}, 1 Demon</li>; })}</ul>
            </details>
          )}
          <h3>Every day and night</h3>
          <ol className="ct-steps">
            <li><b>Night.</b> Everybody taps something on their phone. For some it is only a guess, so that nobody can tell who has something to do. In the morning, everybody gets a message.</li>
            <li><b>Talk.</b> Say who you are and what you know. You may lie, and evil players have to. {WHISPERS_A_DAY} times a day, your phone can also whisper to one other player: everybody sees that, but not what it says.</li>
            <li><b>Nominate.</b> Every living player can nominate one player a day, and everybody can be nominated once a day.</li>
            <li><b>Vote.</b> Everybody says yes or no in secret, and then the clock hand counts. It takes at least half as many votes as there are living players.</li>
            <li><b>Execute.</b> At the end of the day, whoever got the most votes dies. With a tie, nobody dies. The day ends when more than half of the people are ready for the night.</li>
          </ol>
        </>
      )}
      {page === 'Characters' && (
        <>
          <p>{script.name}: everybody in this game is one of these, and nobody is there twice. Tap one for a tip.</p>
          <CharacterList scriptId={script.id} guests={state?.players.filter(isTraveller).map((p) => p.roleId) ?? []} said={state ? (c) => claimedBy(state, c, null) : undefined} />
        </>
      )}
      {page === 'Good to know' && (
        <dl className="ct-know">
          <div><dt>I’m dead. Am I out?</dt><dd>No! You keep talking, you win or lose with your team, and you have one last vote for the rest of the game. You only can’t nominate any more, and most abilities stop: a dead Slayer can’t shoot.</dd></div>
          <div><dt>Is everything true that my phone tells me?</dt><dd>Mostly. But a player who is drunk or poisoned may get false information, and nobody tells them. The Drunk even thinks they are somebody else.</dd></div>
          <div><dt>Who knows whom?</dt><dd>With seven or more players, the evil ones know each other from the start, and the Demon knows three characters that nobody has. Good players know nobody.</dd></div>
          <div><dt>Who are my neighbors?</dt><dd>The players next to you on the clock. Some characters only count living neighbors: then the dead ones are skipped.</dd></div>
          <div><dt>Do we learn who somebody was when they die?</dt><dd>No. If the game goes on, the Demon is still alive. That is all you know for sure.</dd></div>
          <div><dt>What are Travellers?</dt><dd>Guests for people who come late or leave early. Everybody sees their character. The town can send them away with half of all votes, and dead players can vote on that for free.</dd></div>
          <div><dt>What does the Storyteller do?</dt><dd>Keep the secrets, wake people up, and decide what is left open. The app can do that, or one of you.</dd></div>
        </dl>
      )}
    </PartyDialog>
  );
};
