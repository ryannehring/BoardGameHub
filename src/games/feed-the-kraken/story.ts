import { useRef } from 'react';
import { useStory as usePlayback, type Step, type Story as Playback } from '../../hub/useStory';
import { listNames, numberWord, personOf, type Person } from '../../hub/words';
import { FACTION_META, getMapNode, MAP_ACTION_INFO, NAV_EFFECT_INFO } from './data';
import { getPlayer, gunsFrom, passedOver, ritualRound } from './engine';
import type { Faction, FeedTheKrakenState, MutinyBid, NavColor, StoryEvent, StoryKind } from './types';

/** Bags open from the emptiest to the fullest, so the count can tip over until the last one. */
export const bagOrder = (bids: readonly MutinyBid[]): MutinyBid[] => [...bids].sort((a, b) => a.guns - b.guns);

export const totalGuns = (bids: readonly MutinyBid[]) => bids.reduce((n, b) => n + b.guns, 0);

/** The first step hides the moment the cult leader's finger left the screen. */
const hushMs = (e: StoryEvent) => 3400 + (e.id % 5) * 450;

/** Scenes with a picture of their own. The others are a line of text over the sea chart. */
export const isScene = (kind: StoryKind) =>
  !['course', 'gun_change', 'mermaid', 'telescope', 'no_vote', 'tie_broken', 'ritual_fizzles', 'victory'].includes(kind);

export function planScene(e: StoryEvent, brisk = false, crew = 0): Step[] {
  const show = (name: string, ms: number): Step => ({ name, ms, shows: true });
  const hush: Step = { name: 'hush', ms: hushMs(e) };
  if (brisk) {
    if (e.kind === 'ritual_done') return [hush, show('wake', 2600)];
    if (e.kind === 'course') return [show('sail', 1900), show('arrive', 1700)];
    if (e.kind === 'victory') return [show('done', 400)];
    return [show(LAST_STEP[e.kind], 2300)];
  }
  switch (e.kind) {
    case 'mutiny':
      return [
        { name: 'closed', ms: 2000 },
        ...bagOrder(e.bids).map((b, i) => ({ name: `bag-${i}`, ms: b.guns ? 1350 : 750 })),
        ...(totalGuns(e.bids) ? [{ name: 'count', ms: 1200 }] : []),
        show('verdict', totalGuns(e.bids) ? 4600 : 3000),
      ];
    case 'course':
      return [{ name: 'dealt', ms: 1900 }, { name: 'turn', ms: 850 }, { name: 'read', ms: 1700 }, show('sail', 2900), show('arrive', e.action === 'none' ? 3600 : 4800)];
    case 'captain_drunk': return [{ name: 'hic', ms: 2200 }, show('pass', 3400)];
    case 'cabin_searched': return [{ name: 'knock', ms: 1500 }, show('known', 3400)];
    case 'flogged': return [{ name: 'oath', ms: 2600 }, show('truth', 3800)];
    case 'tongue_cut': return [{ name: 'grab', ms: 1700 }, show('mute', 3600)];
    case 'crossroads': return [show('show', 5600)];
    case 'fed': return [{ name: 'plank', ms: 3600 }, { name: 'sea', ms: 3000 }, { name: 'drop', ms: 720 }, { name: 'fall', ms: 1900 }, show('truth', 4000)];
    case 'overboard': return [{ name: 'plank', ms: 3000 }, show('splash', 3600)];
    case 'ritual_begins': return [show('dark', 3800)];
    case 'ritual_done': return [hush, show('wake', e.gifts ? 6000 : 4800)];
    case 'victory':
      return [
        { name: 'hush', ms: 2200 },
        show('winner', 3400),
        ...Array.from({ length: crew }, (_, i) => show(`role-${i}`, 850)),
        show('done', 600),
      ];
    default: return [show('show', 3200)];
  }
}

const LAST_STEP: Record<StoryKind, string> = {
  mutiny: 'verdict', course: 'arrive', captain_drunk: 'pass', cabin_searched: 'known', flogged: 'truth', tongue_cut: 'mute',
  fed: 'truth', overboard: 'splash', ritual_begins: 'dark', ritual_done: 'wake', victory: 'done',
  tie_broken: 'show', no_vote: 'show', gun_change: 'show', mermaid: 'show', telescope: 'show', ritual_fizzles: 'show', crossroads: 'show',
};

/** The table after one event. Only what everybody can see changes here. */
export function applyEvent(state: FeedTheKrakenState, e: StoryEvent): FeedTheKrakenState {
  const { captainId = state.captainId, shipNodeId, guns } = e.after ?? {};
  return {
    ...state,
    captainId,
    // A new captain picks a new crew.
    ...((e.kind === 'mutiny' || e.kind === 'tie_broken') && e.newCaptainId && { lieutenantId: null, navigatorId: null }),
    ...(shipNodeId && { shipNodeId, shipHistory: [...state.shipHistory, shipNodeId] }),
    players: state.players.map((p) => ({
      ...p,
      guns: guns?.[p.id] ?? p.guns,
      overboard: p.overboard || ((e.kind === 'fed' || e.kind === 'overboard') && e.playerId === p.id),
      silenced: p.silenced || (e.kind === 'tongue_cut' && e.playerId === p.id),
      floggedNotFaction: e.kind === 'flogged' && e.playerId === p.id ? e.notFaction : p.floggedNotFaction,
    })),
  };
}

// ---- Words ----

export const person = (state: FeedTheKrakenState, id: string | null | undefined, meId: string | null): Person =>
  personOf(getPlayer(state, id)?.name ?? 'Somebody', Boolean(id) && id === meId);

export const guns = (n: number) => (n === 0 ? 'no guns' : `${n} ${n === 1 ? 'gun' : 'guns'}`);

export { listNames };

export const COURSE: Record<NavColor, { name: string; way: string; goal: string; faction: Faction }> = {
  red: { name: 'Red', way: 'west', goal: 'Crimson Cove', faction: 'pirate' },
  yellow: { name: 'Yellow', way: 'north', goal: 'the Kraken', faction: 'cult' },
  blue: { name: 'Blue', way: 'east', goal: 'Bluewater Bay', faction: 'sailor' },
};

/** "Yellow or blue" */
const courseNames = (colors: NavColor[]) => colors.map((c, i) => (i ? c : COURSE[c].name)).join(' or ');

/** “You, Sam and Lena” */
export const meFirst = (ids: readonly string[], state: FeedTheKrakenState, meId: string | null) =>
  listNames([...ids].sort((a, b) => Number(b === meId) - Number(a === meId)).map((id) => person(state, id, meId).name));

export const NOT_A: Record<Faction, string> = { sailor: 'not a sailor', pirate: 'not a pirate', cult: 'not in the cult' };

export interface Caption { title: string; text?: string }

/** What this step says on the big screen. `phones`: the players have their own screens. */
export function captionOf(e: StoryEvent, step: string, state: FeedTheKrakenState, meId: string | null, phones: boolean): Caption {
  const who = (id: string | null | undefined) => person(state, id, meId);
  switch (e.kind) {
    case 'mutiny': {
      const cap = who(e.captainId);
      const total = totalGuns(e.bids);
      if (step === 'closed') return { title: 'All bags are closed', text: `With ${e.threshold} guns or more, ${cap.low} will not be captain any more.` };
      if (step.startsWith('bag-')) {
        const at = Number(step.slice(4));
        const open = bagOrder(e.bids).slice(0, at + 1);
        const last = open[at];
        return { title: `${who(last.playerId).name}: ${guns(last.guns)}${last.guns > 1 ? '!' : ''}`, text: `${totalGuns(open)} so far. It takes ${e.threshold}.` };
      }
      if (step === 'count') return { title: `${guns(total)} in all…`, text: `It takes ${e.threshold}.` };
      if (total === 0) return { title: 'Nobody put in a gun', text: `${cap.name} stay${cap.s} captain.` };
      if (total < e.threshold) {
        return { title: 'The mutiny fails', text: `${cap.name} stay${cap.s} captain, and everybody takes their guns back.` };
      }
      const passed = passedOver(e.bids.map((b) => ({ ...b, name: who(b.playerId).name })));
      const because = passed.length ? `${listNames(passed)} put in more, but a silenced player can’t be captain. ` : '';
      if (e.tied.length) {
        const each = e.bids.find((b) => b.playerId === e.tied[0])!.guns;
        return { title: 'Mutiny! But it’s a tie', text: `${because}${meFirst(e.tied, state, meId)} put in ${guns(each)} each. ${cap.name} cross${cap.me ? '' : 'es'} somebody out.` };
      }
      const next = who(e.newCaptainId);
      return { title: `Mutiny! ${next.name} ${next.is} the new captain`, text: because || `${cap.name} lose${cap.s} the job, and all ${total} guns are gone.` };
    }
    case 'no_vote':
      return { title: 'No vote this time', text: `The others have ${e.guns === 0 ? 'no guns' : `only ${guns(e.guns)}`} left, and a mutiny takes ${e.threshold}.` };
    case 'tie_broken': {
      const [by, dropped] = [who(e.byId), who(e.droppedId)];
      const out = `${by.name} cross${by.me ? '' : 'es'} out ${dropped.low}`;
      if (!e.newCaptainId) return { title: out, text: `Now ${dropped.low} cross${dropped.me ? '' : 'es'} out the next one.` };
      const next = who(e.newCaptainId);
      return { title: `${next.name} ${next.is} the new captain`, text: `${out}.` };
    }
    case 'course': {
      const nav = who(e.navigatorId);
      const to = getMapNode(state.journey, e.to);
      const c = COURSE[e.card.color];
      // The words wait until the card has turned all the way.
      if (step === 'dealt' || step === 'turn') return { title: `${nav.name} ${nav.has} chosen`, text: 'One card is on the table. The other one sinks into the sea.' };
      if (step === 'arrive') {
        if (to.harborWinner) return { title: `The ship has reached ${to.name}!` };
        const space = MAP_ACTION_INFO[e.action];
        return e.action === 'none'
          ? { title: to.name, text: `${space.brief} The card: ${NAV_EFFECT_INFO[e.card.effect].brief}` }
          : { title: `${to.name}: ${space.title}`, text: `${space.brief} Then the card: ${NAV_EFFECT_INFO[e.card.effect].brief}` };
      }
      return { title: `${c.name}!`, text: to.harborWinner ? `The ship is heading straight for ${to.harborWinner === 'cult' ? 'the Kraken' : to.name}…` : `The ship sails ${c.way}, toward ${c.goal}.` };
    }
    case 'captain_drunk': {
      const [from, to] = [who(e.fromId), who(e.toId)];
      if (step === 'hic') return { title: `${from.name} had too much rum`, text: 'A drunk captain has to hand over the logbook.' };
      const equals = state.players.filter((p) => !p.overboard && !p.silenced && p.id !== e.fromId && p.captainResumes === e.turns).length;
      return {
        title: `${to.name} ${to.is} the new captain`,
        text: `Next is whoever was captain least often.${equals > 1 ? ` ${numberWord(equals)} are equal, so it’s the first one after ${from.low} in the crew list.` : ''}`,
      };
    }
    case 'gun_change': {
      const p = who(e.playerId);
      if (e.change === 0) return { title: `${p.name} ${p.has} no gun to lose`, text: 'The card says: disarmed.' };
      return { title: `${p.name} ${e.change > 0 ? `get${p.s} a gun` : `lose${p.s} a gun`}`, text: `The card says: ${e.change > 0 ? 'armed' : 'disarmed'}.` };
    }
    case 'cabin_searched': {
      const [cap, p] = [who(e.captainId), who(e.playerId)];
      if (step === 'knock') return { title: `${cap.name} search${cap.me ? '' : 'es'} ${p.whose} cabin…` };
      return { title: `${cap.name} know${cap.s} ${p.whose} team now`, text: `Will ${cap.low} tell the truth about it? One thing is sure: the cult can’t recruit ${p.low} any more.` };
    }
    case 'flogged': {
      const [cap, p] = [who(e.captainId), who(e.playerId)];
      if (step === 'oath') return { title: `${cap.name} turn${cap.s} over a card…`, text: `Which team ${p.me ? 'are you' : `is ${p.name}`} NOT on?` };
      return { title: `${p.name} ${p.is} ${NOT_A[e.notFaction]}!`, text: `That is certain. The cult can’t recruit ${p.low} any more, either.` };
    }
    case 'tongue_cut': {
      const [cap, p] = [who(e.captainId), who(e.playerId)];
      if (step === 'grab') return { title: `${cap.name} ${cap.has} heard enough of ${p.low}` };
      return { title: `${p.name} must be silent now`, text: `No more talking, and never captain again. But waving, pointing and making faces are allowed!` };
    }
    case 'fed': {
      const [cap, p] = [who(e.captainId), who(e.playerId)];
      if (step === 'plank') return { title: `${p.name} walk${p.s} the plank`, text: `${cap.name} feed${cap.s} ${p.low} to the Kraken.` };
      if (step === 'sea' || step === 'drop') return { title: 'The sea begins to boil…', text: 'If this is the cult leader, the cult wins here and now.' };
      if (step === 'fall') return { title: 'Splash!', text: `${p.me ? 'Were you' : `Was ${p.name}`} the cult leader…?` };
      if (e.wasLeader) return { title: `${p.name} ${p.me ? 'WERE' : 'WAS'} the cult leader!`, text: 'That is exactly what the cult wanted.' };
      return { title: 'The sea goes quiet again', text: `${p.name} ${p.me ? 'were' : 'was'} not the cult leader. ${p.name} ${p.is} out of the game, but can still win with the team.` };
    }
    case 'overboard': {
      const p = who(e.playerId);
      if (step === 'plank') return { title: `${p.name} refuse${p.s} to steer!`, text: 'Both cards go into the sea. Nobody finds out what they were.' };
      return { title: `${p.name} jumped overboard!`, text: `${p.name} ${p.is} out, but can still win with the team. The captain names a new navigator, without a vote.` };
    }
    case 'mermaid': {
      const p = who(e.playerId);
      return { title: `A mermaid whispers to ${p.low}`, text: `${p.name} see${p.s} the last ${e.count === 1 ? 'card that was' : `${e.count} cards that were`} thrown away.` };
    }
    case 'telescope': {
      const p = who(e.playerId);
      return { title: `${p.name} ${p.has} seen the next card`, text: e.kept ? 'It stays on the deck.' : 'It goes into the sea.' };
    }
    case 'ritual_begins':
      return { title: 'The cult awakes', text: phones ? 'Everyone: eyes on your own phone. No peeking at your neighbors!' : 'The cult leader acts in secret.' };
    case 'ritual_done': {
      if (step === 'hush') return { title: 'The chanting goes on…', text: phones ? 'Keep your eyes on your own phone.' : undefined };
      if (e.ritual === 'conversion') return { title: 'Somebody has joined the cult', text: phones ? 'There is a secret letter on every phone. Read yours alone.' : 'One of the crew is on a new team now.' };
      if (e.ritual === 'guns_stash') {
        const found = Object.entries(e.gifts ?? {}).map(([id, n], i) => `${i ? who(id).low : who(id).name} found ${guns(n)}`);
        return { title: 'Three hidden guns have turned up', text: found.length ? `${listNames(found)}. Only the cult leader knows why.` : 'Look who has more guns than before.' };
      }
      return { title: 'The cult leader has searched the crew', text: 'They know the teams of this round’s captain, lieutenant and navigator.' };
    }
    case 'ritual_fizzles':
      return {
        title: 'The ritual fails',
        text: { no_cards: 'The cult has used up all its rituals.', no_leader: 'The cult leader is no longer on board.', no_target: 'There is nobody left who could join.' }[e.why],
      };
    case 'crossroads': {
      const colors = Object.keys(e.ends) as NavColor[];
      const winners = [...new Set(Object.values(e.ends))];
      const ways = winners.map((f) => `${courseNames(colors.filter((c) => e.ends[c] === f))}: ${FACTION_META[f].team.toLowerCase()} win${f === 'cult' ? 's' : ''}.`);
      const lost = e.lost.map((f) => `${FACTION_META[f].team} can’t get home from here any more.`);
      return { title: colors.length === 3 ? 'The next card ends the voyage!' : 'The next card can end the voyage', text: [...ways, ...lost].join(' ') };
    }
    case 'victory':
      if (step === 'hush') return { title: 'The voyage is over', text: 'Who was who?' };
      return { title: `${FACTION_META[e.winner].team} win${e.winner === 'cult' ? 's' : ''}!`, text: winReason(state, e.winner) };
  }
}

/** One line for whoever was not looking. Null: not worth repeating. */
export function recapOf(e: StoryEvent, state: FeedTheKrakenState, meId: string | null): string | null {
  const who = (id: string) => person(state, id, meId);
  switch (e.kind) {
    case 'course': {
      const bet = meId ? e.bets?.[meId] : undefined;
      const mine = !bet ? '' : bet === e.card.color ? ' You saw it coming!' : ` You had bet on ${bet}.`;
      return `${who(e.navigatorId).name} played ${e.card.color}. The ship is at ${getMapNode(state.journey, e.to).name} now.${mine}`;
    }
    case 'mutiny': {
      const total = totalGuns(e.bids);
      if (!total) return 'Nobody put in a gun.';
      const from = gunsFrom(e.bids.map((b) => ({ ...b, name: who(b.playerId).name })));
      const end = total < e.threshold ? 'The mutiny failed' : e.newCaptainId ? `Mutiny! ${who(e.newCaptainId).name} ${who(e.newCaptainId).is} the new captain` : 'Mutiny! But it’s a tie';
      return `${end}. Guns: ${from}.`;
    }
    case 'tie_broken': {
      const { title, text } = captionOf(e, 'show', state, meId, true);
      return `${e.newCaptainId ? `${text} ${title}` : title}.`;
    }
    case 'gun_change': return e.change === 0 ? `${who(e.playerId).name} ${who(e.playerId).has} no gun to lose.` : `${captionOf(e, 'show', state, meId, true).title}, because of the card.`;
    case 'captain_drunk': return `${who(e.fromId).name} had too much rum. ${who(e.toId).name} ${who(e.toId).is} the new captain.`;
    case 'fed': return `${who(e.playerId).name} went to the Kraken${e.wasLeader ? '.' : ' and turned out not to be the cult leader.'}`;
    case 'ritual_begins':
    case 'victory': return null;
    default: {
      const { title } = captionOf(e, LAST_STEP[e.kind], state, meId, true);
      return /[.!?”]$/.test(title) ? title : `${title}.`;
    }
  }
}

export function winReason(state: FeedTheKrakenState, winner: Faction): string {
  const leader = state.players.find((p) => p.initialRole === 'cult_leader');
  if (winner === 'cult' && !getMapNode(state.journey, state.shipNodeId).harborWinner) return `${leader?.name ?? 'The cult leader'} was fed to the Kraken, just as the cult had hoped.`;
  return `The ship has reached ${getMapNode(state.journey, state.shipNodeId).name}.`;
}

// ---- Playback ----

export type Story = Playback<FeedTheKrakenState, StoryEvent>;

/** A ritual lasts until everybody has tapped a name, or its end would tell who was done first. But never longer than this. */
const LONGEST_HUSH = 60_000;

/**
 * How many people have had their tap in this ritual. A leader is done once they have chosen, and looks like everybody
 * else. A phone that is asleep counts, too: without it, a leader's phone would be the only one the game still waits for.
 */
export function tapsOf(s: FeedTheKrakenState): { done: number; of: number } {
  const round = ritualRound(s);
  const people = s.players.filter((p) => !p.isAi && !p.overboard);
  const done = round !== null && s.hurried === round ? people : people.filter((p) => (p.initialRole === 'cult_leader' ? !s.phase.startsWith('ritual_') : s.guesses?.some((g) => g.by === p.id && g.round === round)));
  return { done: done.length, of: people.length };
}

interface Watching {
  brisk: boolean;
  /** Everyone has a screen of their own. */
  phones: boolean;
  /** This device's last tap has not reached the others yet. */
  hold: boolean;
}

export const useStory = (
  state: FeedTheKrakenState | null, { brisk, phones, hold }: Watching, onStep?: (event: StoryEvent, step: string, ms: number) => void
): Story | null => {
  // After the last tap it stays quiet for as long as after the leader's own. So being last gives nobody away.
  const quiet = useRef({ all: false, since: 0 });
  const taps = state && tapsOf(state);
  const all = Boolean(taps && taps.done >= taps.of);
  if (all !== quiet.current.all) quiet.current = { all, since: Date.now() };
  return usePlayback<FeedTheKrakenState, StoryEvent>(state, {
    steps: (e, s) => planScene(e, brisk, s.players.length),
    apply: applyEvent,
    waits: (e, step, _, ms) => phones && e.kind === 'ritual_done' && step === 'hush' && ms < LONGEST_HUSH
      && (!quiet.current.all || Date.now() - quiet.current.since < hushMs(e)),
    onStep,
    hold,
  });
};
