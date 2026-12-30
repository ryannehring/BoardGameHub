import React, { useEffect, useRef, useState } from 'react';
import { CloudUpload, Hourglass, ListTree, Smartphone, WifiOff, X } from 'lucide-react';
import { readingMs } from './autoCloseCutscenes';
import { buzz, HowToCards, useSavedFlag, useScreenAwake, type HowToCard } from './partyCoach';
import type { GameMenuTheme } from './GameMenu';
import { TableDialog } from './TableDialog';
import { holdTaps } from './taps';
import { useAwaySeats } from './useAwaySeats';
import './gameMenu.css';
import './tableCoach.css';

/*
 * Help for the board games: people open a link on their phone, and many have never played the game.
 * The rules are one tap away all the time, a phone says when its turn has come, and the table goes on
 * when somebody has left.
 */

/** What a first-time guest needs to know: a few cards in plain words, before the full rules. */
export interface GameGuide {
  name: string;
  cards: readonly HowToCard[];
}

const seenKey = (guide: GameGuide) => `bgh.guide.${guide.name}`;

/** The rules, always in sight. It stands out until this device has opened it once. */
export const GuideButton: React.FC<{
  guide: GameGuide;
  /** Opens the game's own full rules. */
  onRules?: () => void;
  rulesLabel?: string;
}> = ({ guide, onRules, rulesLabel = 'All the rules' }) => {
  const [open, setOpen] = useState(false);
  const [seen, setSeen] = useSavedFlag(seenKey(guide), false);
  const close = () => setOpen(false);
  return (
    <>
      <button type="button" className="tc-help" data-new={!seen || undefined} aria-label={`How to play ${guide.name}`} title="How to play" onClick={() => { setOpen(true); setSeen(true); }}>?</button>
      {open && (
        <TableDialog label={`How to play ${guide.name}`} onDismiss={close} maxWidth={560} className="bgh-dialog tc-dialog">
          <header>
            <h2>How to play</h2>
            <button type="button" className="tc-close" onClick={close} aria-label="Close: How to play"><X size={22} /></button>
          </header>
          <HowToCards cards={guide.cards} label={`How to play ${guide.name}`} />
          <footer>
            {onRules && <button type="button" onClick={() => { close(); onRules(); }}>{rulesLabel}</button>}
            <button type="button" className="is-go" onClick={close}>Back to the game</button>
          </footer>
        </TableDialog>
      )}
    </>
  );
};

/**
 * One plain line in the same place on every tab: whose turn it is, and what this player does now. `last` is
 * the latest move of somebody else, told with a name: "Hank took a bear and put it by the river". As a list
 * (newest first), it is everything since this player's last turn, and a tap shows all of it.
 */
export const TurnLine: React.FC<{ mine: boolean; theme?: GameMenuTheme; className?: string; last?: string | readonly string[] | null; children: React.ReactNode }> = ({
  mine, theme, className = '', last, children,
}) => {
  const [open, setOpen] = useState(false);
  const news = (typeof last === 'string' ? [last] : last ?? []).filter(Boolean);
  return (
    <div className={`tc-turn tc-theme ${className}`.trim()} data-theme={theme} data-mine={mine || undefined}>
      <div role="status" aria-live="polite">
        <span key={String(mine)}>{children}</span>
        {news.length > 0 && <small key={`${news.length} ${news[0]}`}>{news[0]}</small>}
      </div>
      {news.length > 1 && <button type="button" onClick={() => setOpen(true)} aria-label={`See all ${news.length} moves since your last turn`}><ListTree size={20} aria-hidden="true" />{news.length}</button>}
      {open && (
        <TableDialog label="Since your last turn" onDismiss={() => setOpen(false)} maxWidth={520} className="bgh-dialog tc-dialog">
          <header>
            <h2>Since your last turn</h2>
            <button type="button" className="tc-close" onClick={() => setOpen(false)} aria-label="Close: Since your last turn"><X size={22} /></button>
          </header>
          <ol className="tc-news">{[...news].reverse().map((line, i) => <li key={i}>{line}</li>)}</ol>
        </TableDialog>
      )}
    </div>
  );
};

/**
 * A line across the table for a moment that changes the game: a new round, the last turn. It takes no taps,
 * leaves by itself, and does not come back after a reload. `id` changes with every such moment.
 */
export const Moment: React.FC<{ id: string | number; title: string; text?: string; theme?: GameMenuTheme; /** Something else is on the screen: wait with it. */ hold?: boolean }> = ({
  id, title, text = '', theme, hold = false,
}) => {
  const [seen, setSeen] = useState(id);
  const on = id !== seen && !hold;
  const ms = 900 + readingMs(`${title} ${text}`);
  useEffect(() => {
    if (!on) return;
    const timer = window.setTimeout(() => setSeen(id), ms);
    return () => window.clearTimeout(timer);
  }, [on, id, ms]);
  if (!on) return null;
  return (
    <div key={id} className="tc-moment tc-theme" data-theme={theme} role="status" style={{ '--ms': `${ms}ms` } as React.CSSProperties}>
      <strong>{title}</strong>
      {text && <span>{text}</span>}
    </div>
  );
};

/** “Are you sure?”, for something that costs a lot and cannot be taken back. Say in `children` what it costs. */
export const AskFirst: React.FC<{ title: string; children?: React.ReactNode; yes: string; no?: string; theme?: GameMenuTheme; onYes: () => void; onNo: () => void }> = ({
  title, children, yes, no = 'Go back', theme, onYes, onNo,
}) => (
  <div className="tc-theme" data-theme={theme}>
    <TableDialog label={title} onDismiss={onNo} maxWidth={440} className="bgh-dialog tc-dialog">
      <h2>{title}</h2>
      {children && <div className="tc-ask">{children}</div>}
      <footer>
        <button type="button" onClick={onNo}>{no}</button>
        <button type="button" className="is-go" onClick={onYes}>{yes}</button>
      </footer>
    </TableDialog>
  </div>
);

/** Online, a phone lies on the table until its turn comes: it buzzes, its tab says so, and its screen stays on. */
export function useTableTurn({ mine, online, name }: { mine: boolean; online: boolean; name: string }) {
  useScreenAwake(online);
  const last = useRef(mine);
  useEffect(() => {
    if (online && mine && !last.current) buzz([24, 60, 24]);
    last.current = mine;
  }, [mine, online]);
  const calls = online && mine;
  useEffect(() => {
    if (!calls) return;
    const before = document.title;
    document.title = `● Your turn · ${name}`;
    return () => { document.title = before; };
  }, [calls, name]);
}

/** Whoever has just moved sees what came of it, before the device goes on. */
const SEE_RESULT_MS = 2200;

/**
 * Several people share one device, and each has cards the others must not see. `holder` is the seat whose cards
 * may be on the screen. It changes only when the next player says that the device is in their hands: `cover`
 * asks for that, and goes on top of the table. `next` is the person who has to move, null while nobody has to.
 *
 * At the start of a match and after a reload nobody can know who has the device: then `holder` is null, the
 * table must not show anybody's cards, and the cover asks at once. `match` names the match, such as its seed.
 */
export function useHandOver(next: { id: string; name: string } | null, on: boolean, theme: GameMenuTheme | undefined, match: string | number): { holder: string | null; cover: React.ReactNode } {
  const [held, setHeld] = useState<{ match: string | number; by: string | null }>({ match, by: null });
  if (held.match !== match) setHeld({ match, by: null });
  const holder = held.match === match ? held.by : null;
  const [covered, setCovered] = useState(false);
  const due = on && next !== null && next.id !== holder;
  const atOnce = holder === null;
  useEffect(() => {
    if (!due) return;
    const timer = window.setTimeout(() => {
      holdTaps();
      setCovered(true);
    }, atOnce ? 0 : SEE_RESULT_MS);
    return () => {
      window.clearTimeout(timer);
      setCovered(false);
    };
  }, [due, next?.id, atOnce, match]);
  return {
    holder: on ? holder : next?.id ?? null,
    cover: due && (covered || atOnce) && (
      <div className="tc-over tc-theme" data-theme={theme} role="dialog" aria-modal="true" aria-label={`Pass it to ${next.name}`}>
        <Smartphone size={54} aria-hidden="true" />
        <h2>Pass it to {next.name}</h2>
        <p>Nobody else looks now.</p>
        <button type="button" onClick={() => setHeld({ match, by: next.id })}>I’m {next.name}</button>
      </div>
    ),
  };
}

/** A blink of the connection is not worth mentioning. */
const DROPPED_AFTER_MS = 1800;

/** Says that the connection is gone, and what happens to a tap in the meantime. */
export const ConnectionNote: React.FC<{ connected: boolean; unsent?: boolean }> = ({ connected, unsent = false }) => {
  const [show, setShow] = useState(false);
  useEffect(() => {
    if (connected) return;
    const timer = window.setTimeout(() => setShow(true), DROPPED_AFTER_MS);
    return () => {
      window.clearTimeout(timer);
      setShow(false);
    };
  }, [connected]);
  if (!show) return null;
  return (
    <div className="tc-note" data-tone="warn" role="status">
      {unsent ? <CloudUpload size={22} aria-hidden="true" /> : <WifiOff size={22} aria-hidden="true" />}
      <p><b>{unsent ? 'Your move is saved here' : 'No connection'}</b> {unsent ? 'The others get it as soon as you are online again.' : 'Trying again by itself. Your seat stays yours.'}</p>
    </div>
  );
};

export interface TableSeat {
  id: string;
  name: string;
  /** The computer plays for this person until they are back. */
  standIn?: boolean;
}

interface AwayRoom {
  roomId: string | null;
  here: readonly string[] | null;
  seatOwners: Readonly<Record<string, string>>;
  controlledPlayerId: string | null;
  clientId: string;
  lobby: { hostAsDisplay?: boolean; hostClientId: string } | null;
}

/**
 * The game waits for somebody whose phone is gone: everybody can see it, and the computer can play for
 * them. Whoever comes back takes over again when they are ready.
 */
export const AwayNote: React.FC<{
  lan: AwayRoom;
  seats: readonly TableSeat[];
  /** The seat the game is waiting for right now. */
  waitingFor: string | null;
  /** Hands a seat to the computer, or back. Leave it out in games without computer players. */
  onStandIn?: (id: string, on: boolean) => void;
  /** Instead, where people play together against the game: this device makes the choice that the table waits for. */
  onDecide?: (id: string) => void;
}> = ({ lan, seats, waitingFor, onStandIn, onDecide }) => {
  const away = useAwaySeats(lan.here, lan.seatOwners);
  if (!lan.roomId) return null;
  const me = seats.find((s) => s.id === lan.controlledPlayerId);
  if (me?.standIn && onStandIn) {
    return (
      <div className="tc-note" role="status">
        <span aria-hidden="true">🤖</span>
        <p><b>The computer plays for you</b> You were away for a while.</p>
        <button type="button" onClick={() => onStandIn(me.id, false)}>I play again</button>
      </div>
    );
  }
  const gone = seats.find((s) => s.id === waitingFor && !s.standIn && away.has(s.id));
  if (!gone) return null;
  // Whoever only looks on cannot change anything.
  const mayAct = Boolean(me) || Boolean(lan.lobby?.hostAsDisplay && lan.lobby.hostClientId === lan.clientId);
  return (
    <div className="tc-note" role="status">
      <Hourglass size={22} aria-hidden="true" />
      <p><b>Waiting for {gone.name}</b> Their phone is asleep or offline.</p>
      {mayAct && onStandIn && <button type="button" onClick={() => onStandIn(gone.id, true)}>Let the computer play for {gone.name}</button>}
      {mayAct && onDecide && <button type="button" onClick={() => onDecide(gone.id)}>Choose for {gone.name}</button>}
    </div>
  );
};
