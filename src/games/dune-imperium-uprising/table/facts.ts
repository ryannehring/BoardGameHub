/**
 * What the table asks about a match. The 2-4 player game (std) and the game in two teams (six) have engines
 * of their own; the table is the same, so every difference between them is answered here.
 */
import { SEAT_COLORS as STD_COLORS, STD_ASSETS } from '../std/assets';
import { chooseAction as chooseStd } from '../std/ai';
import * as stdLayout from '../std/boardLayout';
import * as stdData from '../std/data';
import * as std from '../std/engine';
import type { StdAction, StdOption, StdPlayer, StdPrompt, StdSpaceId, StdState } from '../std/types';
import { SEAT_COLORS as SIX_COLORS, SIX_ASSETS } from '../six/assets';
import { chooseAction as chooseSix } from '../six/ai';
import * as sixLayout from '../six/boardLayout';
import * as sixData from '../six/data';
import * as six from '../six/engine';
import type { Eff, FactionIcon, LeaderId, Prompt, PromptOption, SixAction, SixPlayer, SixState, SpaceId, Team, WonCard } from '../six/types';

export type Seat = number;
export type Mode = 'std' | 'six';
export type AnyState = StdState | SixState;
export type AnyAction = StdAction | SixAction;
export type AnyPlayer = StdPlayer | SixPlayer;
export type AnyPrompt = StdPrompt | Prompt;
export type AnyOption = StdOption | PromptOption;
export type SpaceKey = StdSpaceId | SpaceId;

/** Names, texts and cards. A few words differ, because the six-player board has other Factions. */
export const book = (mode: Mode) => (mode === 'six' ? sixData : stdData);

/** What a prize gives. In a match without contracts their symbol is worth 2 Solari. */
export const prizeText = (s: AnyState, list: readonly Eff[]): string =>
  book(s.mode).effsText(list.map((e) => (e.k === 'contract' && s.mode === 'std' && !s.choam ? { k: 'gain', solari: 2 } : e)));

export const TEAM_NAMES: Record<Team, string> = { muaddib: 'Muad’Dib’s team', shaddam: 'Shaddam’s team' };
/** Short enough for a small tile, and what people call them. */
export const SHORT_NAMES: Record<LeaderId, string> = {
  muaddib: 'Muad’Dib', shaddam: 'Shaddam', staban: 'Staban', amber: 'Lady Amber', gurney: 'Gurney', margot: 'Lady Margot', irulan: 'Irulan', feyd: 'Feyd', jessica: 'Jessica',
};

export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
export const small = (t: string) => t.charAt(0).toLowerCase() + t.slice(1);

// ---- Steps --------------------------------------------------------------------------
export const act = (s: AnyState, a: AnyAction): AnyState =>
  s.mode === 'six' ? six.applyAction(s, a as SixAction) : std.applyAction(s, a as StdAction);

export const waitingSeat = (s: AnyState): Seat | null => (s.mode === 'six' ? six.waitingSeat(s) : std.waitingSeat(s));

/** One step of a computer player. A move that is refused gives way to the simplest one that works. */
export function computerStep(s: AnyState): AnyState {
  const attempt = (find: () => AnyAction[]): AnyState | null => {
    try {
      for (const a of find()) {
        try { return act(s, a); } catch { /* the next one */ }
      }
    } catch { /* no idea at all */ }
    return null;
  };
  return attempt(() => [s.mode === 'six' ? chooseSix(s) : chooseStd(s)])
    ?? attempt(() => (s.mode === 'six' ? six.legalActions(s) : std.legalActions(s)).reverse())
    ?? s;
}

// ---- Players ------------------------------------------------------------------------
export const playerAt = (s: AnyState, seat: Seat): AnyPlayer => s.players[seat]!;
export const nameOf = (s: AnyState, seat: Seat): string => s.players[seat]?.name ?? '';
/** Short enough for compact tiles and rows when a computer player carries a full printed leader name. */
export const tileName = (s: AnyState, seat: Seat): string => {
  const { name, leader } = playerAt(s, seat);
  return name === book(s.mode).LEADERS[leader].name ? SHORT_NAMES[leader] : name;
};
/** "You" for the one who reads it. */
export const who = (s: AnyState, seat: Seat, me: Seat | null): string => (seat === me ? 'You' : nameOf(s, seat));
export const colorOf = (mode: Mode, seat: Seat): string => (mode === 'six' ? SIX_COLORS : STD_COLORS)[seat] ?? '#cdbb9c';
/** The tiles: in turn order, or team by team. */
export const seatOrder = (s: AnyState): Seat[] => (s.mode === 'six' ? [0, 2, 4, 3, 5, 1] : std.seatsOf(s));
export const agentsLeft = (s: AnyState, seat: Seat): number => (s.mode === 'six' ? s.players[seat]!.agents.length : s.players[seat]!.agents);
export const isCommander = (s: AnyState, seat: Seat): boolean => s.mode === 'six' && six.isCommander(seat);
export const strengthOf = (s: AnyState, seat: Seat): number => (s.mode === 'six' ? six.strengthOf(s, seat) : std.strengthOf(s, seat));
export const teamPoints = (s: SixState, team: Team): number => s.players.reduce((n, p) => n + (p.team === team ? p.vp : 0), 0);
/** Who fights in this round, the strongest first. */
export const fighters = (s: AnyState): { seat: Seat; strength: number }[] =>
  seatOrder(s).map((seat) => ({ seat, strength: strengthOf(s, seat) })).filter((x) => x.strength > 0).sort((a, b) => b.strength - a.strength);
/** The card of a player that has the same picture as this round's prize. */
export const pairFor = (s: AnyState, seat: Seat, conflict: string): WonCard | undefined => (s.mode === 'six' ? six.pairFor(s, seat, conflict) : std.pairFor(s, seat, conflict));
export const wonName = std.wonName;
export const hasHooks = (s: AnyState, seat: Seat): boolean => (s.mode === 'six' ? six.hooksFor(s, seat) : s.players[seat]!.hooks);
/** Somebody has the points that end the match, or this was the last prize card. */
export const isLastRound = (s: AnyState): boolean => (s.phase === 'turns' || s.phase === 'combat') && (s.players.some((p) => p.vp >= 10) || !s.conflictDeck.length);

export interface Track { name: string; level: number; alliance: boolean }
export function tracksOf(s: AnyState, seat: Seat): Track[] {
  if (s.mode === 'std') return stdData.FACTIONS.map((f) => ({ name: stdData.FACTION_NAMES[f], level: s.players[seat]!.influence[f], alliance: s.alliances[f] === seat }));
  const own = seat === 0 ? 'fremen' : seat === 3 ? 'emperor' : null;
  return [...sixData.BOARD_TRACKS, ...(own ? [own] as const : [])].map((t) => ({ name: sixData.TRACK_NAMES[t], level: six.trackInfluence(s, seat, t), alliance: s.alliances[t] === seat }));
}

// ---- Turns --------------------------------------------------------------------------
/** One way to send an Agent with a card: a Commander also chooses the Ally whom it helps. */
export interface Way { label: string; detail: string; action: AnyAction }

const SPY_LETS_IN = 'Somebody is there already. Your Spy next to it lets you in and comes back to you.';

export function canSend(s: AnyState, seat: Seat, uid: string, space: SpaceKey): { ok: boolean; reason?: string } {
  return s.mode === 'six' ? six.checkSend(s, seat, uid, space as SpaceId) : std.checkSend(s, seat, uid, space as StdSpaceId);
}
export const spaceIds = (mode: Mode): SpaceKey[] => (mode === 'six' ? sixData.SPACE_IDS : stdData.SPACE_IDS);
export const placesFor = (s: AnyState, seat: Seat, uid: string): SpaceKey[] => spaceIds(s.mode).filter((x) => canSend(s, seat, uid, x).ok);

export function waysTo(s: AnyState, seat: Seat, uid: string, space: SpaceKey): Way[] {
  if (s.mode === 'std') {
    const c = std.checkSend(s, seat, uid, space as StdSpaceId);
    // With two Spies next to the space the engine asks which one comes back.
    return c.ok ? [{ label: 'Send an Agent', detail: c.infiltrate.length ? SPY_LETS_IN : '', action: { type: 'send', seat, uid, space: space as StdSpaceId } }] : [];
  }
  const c = six.checkSend(s, seat, uid, space as SpaceId);
  if (!c.ok) return [];
  return c.tokens.flatMap(({ token, ally }) => (c.infiltrate.length ? c.infiltrate : [undefined]).map((recall): Way => ({
    label: `Send ${token === 'sm' ? 'the Swordmaster' : 'an Agent'}${ally != null ? ` for ${nameOf(s, ally)}` : ''}${c.infiltrate.length > 1 ? `, with the Spy at ${sixData.POST_NAMES[recall!]}` : ''}`,
    detail: [token === 'sm' ? 'The Swordmaster goes out only once in the whole match.' : '', recall ? SPY_LETS_IN : ''].filter(Boolean).join(' '),
    action: { type: 'send', seat, uid, space: space as SpaceId, token, ...(ally != null ? { ally } : {}), ...(recall ? { recall } : {}) },
  })));
}

/** Revealing the hand. A Commander also says which Ally gets the swords. */
export function revealWays(s: AnyState, seat: Seat): Way[] {
  if (s.mode === 'std' || !six.isCommander(seat)) return [{ label: '', detail: '', action: { type: 'reveal', seat } }];
  return (s.turn?.ally != null ? [s.turn.ally] : six.alliesOf(seat)).map((ally) => ({ label: `for ${nameOf(s, ally)}`, detail: '', action: { type: 'reveal', seat, ally } }));
}
export const revealPreview = (s: AnyState, seat: Seat): { persuasion: number; swords: number } => (s.mode === 'six' ? six.revealPreview(s, seat) : std.revealPreview(s, seat));

/** Playing an Intrigue card at the start of a turn, or why it does not work now. */
export function plotWays(s: AnyState, seat: Seat, uid: string): { reason: string | null; ways: Way[] } {
  const card = s.players[seat]!.intrigues.find((c) => c.uid === uid);
  if (!card) return { reason: 'It is not in your hand any more', ways: [] };
  if (s.mode === 'std') return { reason: std.plotReason(s, seat, card.id), ways: [{ label: 'Play the card', detail: '', action: { type: 'intrigue', seat, uid } }] };
  const open = six.startPlots(s, seat).find((x) => x.card.uid === uid)!;
  return {
    reason: open.reason,
    ways: open.allies.map((ally) => (ally != null && s.turn?.ally == null
      ? { label: `Play it for ${nameOf(s, ally)}`, detail: '', action: { type: 'intrigue', seat, uid, ally } }
      : { label: 'Play the card', detail: '', action: { type: 'intrigue', seat, uid } })),
  };
}

/** Whose Agents and troops a Commander's turn is about. */
export const turnAlly = (s: AnyState): Seat | null => (s.mode === 'six' ? s.turn?.ally ?? null : null);

// ---- Market -------------------------------------------------------------------------
export interface Shelf { title: string; note: string; cards: { id: string; card: string; cost: number }[] }
export function shelves(s: AnyState, viewer: Seat): Shelf[] {
  const offers = s.mode === 'six' ? six.marketFor(s, viewer) : std.marketFor(s, viewer);
  const at = (where: string) => offers.filter((o) => o.where === where);
  const throne = s.mode === 'six' ? s.throne.map((c) => ({ id: c.uid, card: c.id, cost: sixData.CARDS[c.id]!.cost })) : [];
  return [
    { title: 'Cards to buy', note: 'A new one comes for each card that is bought', cards: at('Market') },
    { title: 'Set aside for you', note: 'Only you can buy it', cards: at('Set aside for you') },
    { title: 'Throne Row', note: `Only ${six.teamOf(viewer) === 'shaddam' ? 'your team' : 'Shaddam’s team'} can buy these`, cards: throne },
    { title: 'Always there', note: `${s.prepareTheWay} and ${s.spiceMustFlow} left`, cards: at('Always there') },
  ].filter((x) => x.cards.length);
}

// ---- Board spaces -------------------------------------------------------------------
export interface SpaceFacts {
  name: string;
  /** What it gives. */
  text: string;
  /** "5 Solari", or empty when it is free. */
  price: string;
  need: string;
  symbol: string;
  faction: string;
  fight: boolean;
  /** Undefined where nobody can hold the space. */
  holder?: Seat | null;
  bonus?: number;
  here: Seat[];
  posts: { name: string; seats: Seat[] }[];
}
export function spaceFacts(s: AnyState, id: SpaceKey): SpaceFacts {
  const d = s.mode === 'six' ? sixData.SPACES[id as SpaceId] : stdData.SPACES[id as StdSpaceId];
  const nameOfFaction = (f: FactionIcon) => (s.mode === 'six' ? sixData.TRACK_NAMES[sixData.TRACK_OF[f]] : stdData.FACTION_NAMES[f]);
  return {
    name: d.name,
    text: s.mode === 'six' ? d.text : stdData.spaceText(id as StdSpaceId, s.choam),
    price: stdData.costText(s.mode === 'six' ? six.spaceCost(s, id as SpaceId) : std.spaceCost(s, id as StdSpaceId)),
    need: d.need ? `${d.need[1]} Influence with the ${nameOfFaction(d.need[0])}` : '',
    symbol: sixData.ICON_NAMES[d.icon],
    faction: 'track' in d && d.track ? sixData.TRACK_NAMES[d.track] : 'faction' in d && d.faction ? stdData.FACTION_NAMES[d.faction] : '',
    fight: Boolean(d.combat),
    ...(d.control && { holder: s.control[d.control] }),
    ...(d.maker && { bonus: (s.bonusSpice as Partial<Record<string, number>>)[id] ?? 0 }),
    here: s.mode === 'six' ? six.agentsAt(s, id as SpaceId).map((a) => a.seat) : std.agentsAt(s, id as StdSpaceId),
    posts: d.posts.map((p) => ({ name: book(s.mode).POST_NAMES[p] ?? '', seats: s.posts[p] ?? [] })),
  };
}
/** Where the space is printed, to show it big. */
export function spacePicture(mode: Mode, id: SpaceKey): { src: string; box: [number, number, number, number]; size: [number, number] } {
  if (mode === 'std') return { src: STD_ASSETS.board, box: stdLayout.SPACE_BOX[id as StdSpaceId], size: [stdLayout.BOARD_W, stdLayout.BOARD_H] };
  const own = sixLayout.PERSONAL_BOX[id as SpaceId];
  if (own) return { src: sixData.SPACES[id as SpaceId].owner === 'muaddib' ? SIX_ASSETS.fremenBoard : SIX_ASSETS.emperorBoard, box: own, size: [sixLayout.PERSONAL_W, sixLayout.PERSONAL_H] };
  return { src: SIX_ASSETS.board, box: sixLayout.SPACE_BOX[id as SpaceId]!, size: [sixLayout.BOARD_W, sixLayout.BOARD_H] };
}
/** Printed on a Commander's own board and not on the big one. */
export const onOwnBoard = (mode: Mode, id: SpaceKey): boolean => mode === 'six' && Boolean(sixData.SPACES[id as SpaceId].owner);
