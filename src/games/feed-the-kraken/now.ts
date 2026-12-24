import { FACTION_META, getMutinyThreshold, MAP_ACTION_INFO } from './data';
import { endsFrom, getActiveActors, getPlayer, tieChooser } from './engine';
import { captionOf, listNames, meFirst, person, winReason, type Caption, type Story } from './story';
import type { FeedTheKrakenState, GamePhase } from './types';

export interface Now extends Caption {
  /** This player has something to do. */
  mine: boolean;
}

export const PHASE_NAME: Record<GamePhase, string> = {
  role_briefing: 'Secret teams', appoint_team: 'A new crew', mutiny: 'Mutiny?', mutiny_tiebreak: 'It’s a tie',
  nav_captain: 'Steering', nav_lieutenant: 'Steering', nav_navigator: 'Steering', emergency_navigator: 'Overboard!',
  map_cabin_search: 'Cabin search', map_flogging_target: 'Flogging', map_flogging_reveal: 'Flogging', map_flogging_turn: 'Flogging', map_tongue: 'Silence',
  map_feed_kraken: 'Feed the Kraken', nav_mermaid_target: 'Mermaid', nav_telescope_target: 'Telescope', nav_telescope_decide: 'Telescope',
  ritual_conversion: 'Cult ritual', ritual_guns_stash: 'Cult ritual', ritual_cult_search: 'Cult ritual', game_over: 'The end',
};

/** The leader has already chosen, but every screen keeps still so that nobody can tell when. That goes for a tap that is still on its way, too. */
export const isHush = (story: Story | null, phones: boolean) => phones && story !== null
  && (story.held ? story.before.phase.startsWith('ritual_') : story.event?.kind === 'ritual_done' && story.step === 'hush');

const ritualNow = (meId: string | null): Now => ({
  mine: false, title: 'The cult performs a ritual',
  text: meId ? 'Read your task, then tap a name. Look only at your own phone.' : 'Everyone: read your task on your phone, then tap a name. No peeking at your neighbors!',
});

/** What is going on, and what this player does about it. `meId` is null on the TV. */
export function nowFor(state: FeedTheKrakenState, story: Story | null, meId: string | null, phones: boolean): Now {
  if (story?.held) return nowFor(story.before, null, meId, phones);
  if (isHush(story, phones)) return ritualNow(meId);
  if (story?.busy && story.event) return { mine: false, ...captionOf(story.event, story.step, state, meId, phones) };
  const actors = getActiveActors(state);
  const mine = meId !== null && actors.includes(meId);
  const who = (id: string | null | undefined) => person(state, id, meId);
  const cap = who(state.captainId);
  const [lt, nav] = [who(state.lieutenantId), who(state.navigatorId)];
  const others = actors.filter((id) => id !== meId).map((id) => getPlayer(state, id)?.name ?? '');
  const waiting = others.length > 3 ? `Waiting for ${others.length} players.` : `Waiting for ${listNames(others)}.`;
  const hush = getPlayer(state, meId)?.silenced;
  const say = (title: string, text?: string): Now => ({ mine, title, text });
  // Between a captain's picks the others have one job: talk.
  const captains = (todo: Caption, watch: Caption): Now => ({ mine, ...(mine ? todo : watch) });

  switch (state.phase) {
    case 'role_briefing':
      if (mine) return say('Find out who you are', phones ? 'Cover your phone. Nobody else may see it.' : 'And have a look at the chart. Then the voyage begins.');
      return say(meId ? 'You are ready' : 'Look at your phone: who are you?', meId ? waiting : `Keep it secret! ${waiting}`);
    case 'appoint_team': {
      const still = state.playedNavHistory.at(-1)?.captainId === state.captainId && !state.votes?.some((v) => v.round === state.round && v.won);
      const resting = state.players.filter((p) => p.offDuty && !p.overboard && p.id !== state.captainId);
      const iRest = resting.some((p) => p.id === meId);
      const crowd = !meId && resting.length > 0;
      // Both sentences have to fit on one line of the TV.
      const talk = Object.keys(endsFrom(state)).length === 3 ? `The next card ends the voyage${crowd ? '!' : '. Whom can you trust?'}` : phones ? `${crowd ? '' : 'Talk about it! '}Who can be trusted?` : '';
      const rest = iRest ? 'You steered last round, so you rest this time.'
        : crowd ? `${listNames(resting.map((p) => p.name))} just steered and ${resting.length === 1 ? 'has' : 'have'} to rest.` : '';
      return captains(
        { title: still ? 'You are still the captain. Pick a crew' : 'You are the captain! Pick your crew', text: 'Two players steer the ship with you this round.' },
        { title: `Captain ${cap.name} is picking a crew`, text: hush ? 'Point at somebody! You may not talk.' : [talk, rest].filter(Boolean).join(' ') || undefined }
      );
    }
    case 'mutiny': {
      const need = getMutinyThreshold(state.players.length);
      if (meId === state.captainId) return say('The others vote about you', `With ${need} guns or more you are not captain any more. ${waiting}`);
      if (mine) return say('Do you trust this crew?', `If not, put guns in your bag. It takes ${need} in all to get a new captain.`);
      if (meId && getPlayer(state, meId)?.guns === 0) return say('You have no guns left', `You can’t vote${hush ? '' : ', but you can talk'}. ${waiting}`);
      return say(meId ? 'Your bag is closed' : 'Do you trust this crew?', meId ? waiting : `Everyone secretly puts guns in a bag. ${need} or more, and ${cap.name} is not captain any more.`);
    }
    case 'mutiny_tiebreak': {
      const by = who(tieChooser(state));
      const between = listNames([...state.mutinyTiedIds].sort((a, b) => Number(a === meId) - Number(b === meId)).map((id) => (id === meId ? 'you' : who(id).name)));
      if (state.mutinyTiedIds.length > 2) {
        return captains(
          { title: 'It’s a tie. Cross out a name!', text: 'That player then crosses out the next one. The last one left is captain.' },
          { title: `It’s a tie, and ${by.name} crosses out a name`, text: `${meFirst(state.mutinyTiedIds, state, meId)} could be captain. Whoever is crossed out crosses out the next one, until one is left.` }
        );
      }
      return captains(
        { title: 'You decide the tie: who is captain?', text: `It is between ${between}.` },
        { title: `${by.name} decides who becomes captain`, text: `It is between ${between}.` }
      );
    }
    case 'nav_captain':
      if (state.pendingNav?.isEmergency) {
        return captains(
          { title: 'New cards! Choose again', text: 'The first ones are gone, together with the old navigator.' },
          { title: `Captain ${cap.name} chooses again`, text: 'There are new cards for the new navigator.' }
        );
      }
      return captains(
        { title: 'Choose a card for the logbook', text: 'The other one is thrown away. Nobody sees it.' },
        { title: `Captain ${cap.name} chooses a card`, text: 'Two secret cards. One goes into the logbook, one into the sea.' }
      );
    case 'nav_lieutenant':
      return captains(
        { title: 'You are the lieutenant. Choose a card', text: 'The other one is thrown away. Nobody sees it.' },
        { title: `${lt.name} ${lt.is} the lieutenant and chooses a card`, text: 'It goes into the logbook, next to the captain’s.' }
      );
    case 'nav_navigator':
      return captains(
        { title: 'You are at the wheel!', text: 'One of these cards comes from the captain, one from the lieutenant.' },
        { title: `${nav.name} ${nav.is} at the wheel`, text: 'Two cards in the logbook. One of them steers the ship.' }
      );
    case 'emergency_navigator':
      return captains(
        { title: 'Quick, name a new navigator', text: 'There is no vote this time.' },
        { title: `Captain ${cap.name} names a new navigator`, text: 'There is no vote this time.' }
      );
    case 'map_cabin_search':
      return captains(
        { title: 'Whose cabin do you search?', text: 'You will secretly see which team they are on.' },
        { title: `Captain ${cap.name} may search a cabin`, text: MAP_ACTION_INFO.cabin_search.description }
      );
    case 'map_flogging_target':
      return captains(
        { title: 'Who must tell the truth?', text: 'Everybody will find out one team they are NOT on.' },
        { title: `Captain ${cap.name} picks somebody to flog`, text: 'We will all learn one team that this player is NOT on. The cult can’t recruit them any more.' }
      );
    case 'map_flogging_reveal': {
      const p = who(state.pendingActorId);
      return captains(
        { title: 'Secretly put your own team away', text: phones ? 'Nobody else may see which card you tap.' : 'The other two cards are shuffled.' },
        { title: `${p.name} ${p.is} at the mast`, text: `Sailor, pirate or cult? ${p.name} secretly put${p.s} away the card of ${p.me ? 'your' : 'their'} own team.` }
      );
    }
    case 'map_flogging_turn': {
      const p = who(state.pendingActorId);
      return captains(
        { title: 'Turn over one of the two cards', text: `It shows a team that ${p.name} ${p.is} NOT on.` },
        { title: `Captain ${cap.name} turns over a card`, text: `It shows a team that ${p.low} ${p.is} NOT on. Nobody knows which is which.` }
      );
    }
    case 'map_tongue':
      return captains(
        { title: 'Who has to be silent?', text: 'They may not talk any more and can never be captain.' },
        { title: `Captain ${cap.name} is about to silence somebody`, text: 'That player may not talk any more and can never be captain again.' }
      );
    case 'map_feed_kraken':
      return captains(
        { title: 'Who goes to the Kraken?', text: 'You must choose. Beware: if it is the cult leader, the cult wins.' },
        { title: `Captain ${cap.name} must feed the Kraken`, text: 'Somebody goes overboard. If it is the cult leader, the cult wins at once.' }
      );
    case 'nav_mermaid_target':
      return captains(
        { title: 'Who may listen to the mermaid?', text: 'They secretly see the last cards that were thrown away.' },
        { title: `A mermaid! Captain ${cap.name} picks who may listen`, text: 'That player sees the last cards that were thrown away.' }
      );
    case 'nav_telescope_target':
      return captains(
        { title: 'Who gets the telescope?', text: 'They secretly see the next card, and may throw it away.' },
        { title: `Captain ${cap.name} hands out the telescope`, text: 'That player sees the next card, and may throw it away.' }
      );
    case 'nav_telescope_decide': {
      const p = who(state.pendingActorId);
      return captains(
        { title: 'This is the next card', text: 'Leave it, or throw it into the sea?' },
        { title: `${p.name} ${p.is} looking through the telescope`, text: 'They see the next card, and may throw it away.' }
      );
    }
    case 'ritual_conversion':
    case 'ritual_guns_stash':
    case 'ritual_cult_search':
      // The same words for everyone, so a glance at a neighbor's phone gives nobody away.
      if (!phones) return say(mine ? 'Your ritual' : 'The cult leader acts in secret', state.activeRitual?.description);
      return ritualNow(meId);
    case 'game_over':
      if (meId && state.winnerFaction) {
        const won = getPlayer(state, meId)?.faction === state.winnerFaction;
        return say(won ? 'You win!' : 'Your team lost this time', won ? 'Your team got what it wanted.' : 'Now you may all tell each other everything.');
      }
      return say(`${state.winnerFaction ? FACTION_META[state.winnerFaction].team : 'Nobody'} win${state.winnerFaction === 'cult' ? 's' : ''}!`, state.winnerFaction ? winReason(state, state.winnerFaction) : undefined);
  }
}

/** Shown on a phone while the TV has the story. It gives nothing away. */
export function lookUpText(story: Story): string {
  switch (story.event?.kind) {
    case 'mutiny': return 'The bags are being opened, one by one.';
    case 'course': return 'The ship is about to sail.';
    case 'tie_broken': return 'A name is being crossed out.';
    case 'fed': return 'Somebody is walking the plank.';
    case 'tongue_cut': return 'Somebody has talked too much.';
    case 'crossroads': return 'The next card can end the voyage.';
    case 'overboard': return 'Somebody is standing on the rail…';
    case 'flogged': return 'A card is being turned over.';
    case 'victory': return 'Who was who?';
    default: return 'Something is happening on board.';
  }
}
