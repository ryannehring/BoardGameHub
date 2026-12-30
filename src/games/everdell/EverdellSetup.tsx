import React, { useState } from 'react';
import { ArrowLeft, Play } from 'lucide-react';
import { generateShortRoomCode } from '../../hub/lanNetwork';
import { animalsOf, Stepper, useOwnAnimal } from '../../hub/partyLobby';
import { resolveGameSeed } from '../../hub/random';
import { SeedInputRow } from '../../hub/SeedControls';
import { GuideButton } from '../../hub/tableCoach';
import { roomBots, roomSeats, TableRoom } from '../../hub/tableRoom';
import type { useLanRoom } from '../../hub/useLanRoom';
import { NameInput, WaysToPlay, type Way } from '../../hub/waysToPlay';
import { distinctNames } from '../../hub/words';
import { EV_ASSETS, EV_CLANS } from './assets';
import { createEverdellGame } from './engine';
import { EVERDELL_GUIDE } from './guide';
import { WorkerShape } from './pieces';
import type { EverdellSeatConfig, EverdellState } from './types';

type Lan = ReturnType<typeof useLanRoom<EverdellState>>;
type Level = EverdellSeatConfig['aiDifficulty'];

const BOT_NAMES = ['Bramble', 'Acorn', 'Thistle'];
const CLANS = EV_CLANS.map((c) => ({ ...c, id: c.name as string, label: c.name as string, emoji: '' }));
const CLAN = 'clan';
const LEVELS: readonly { id: Level; label: string; text: string }[] = [
  { id: 'casual', label: 'Easygoing', text: 'Takes it easy and makes mistakes. Good for a first game.' },
  { id: 'sharp', label: 'Strong', text: 'Plans ahead and wastes little.' },
];

const nameless = (index: number) => `Player ${index + 1}`;

const seat = (index: number, name: string, clan: { name: string; color: string }, isAi: boolean, aiDifficulty: Level): EverdellSeatConfig =>
  ({ id: `p${index}`, name, clan: clan.name, color: clan.color, isAi, aiDifficulty });

const LevelPicker: React.FC<{ value: Level; onChange: (level: Level) => void }> = ({ value, onChange }) => (
  <>
    <span className="pl-segment" role="group" aria-label="How well the computer plays">
      {LEVELS.map((l) => <button key={l.id} type="button" aria-pressed={value === l.id} onClick={() => onChange(l.id)}>{l.label}</button>)}
    </span>
    <small>{LEVELS.find((l) => l.id === value)!.text}</small>
  </>
);

/** The waiting room, and "Who are you?" for whoever opens a running match. */
export const EverdellRoom: React.FC<{ lan: Lan; initialCode: string | null; state: EverdellState | null; seedText: string; onRules: () => void; onWatch: () => void; onTakeOver: (id: string, name: string) => void }> = ({
  lan, initialCode, state, seedText, onRules, onWatch, onTakeOver,
}) => {
  const { lobby, clientId } = lan;
  const members = lobby?.members ?? [];
  useOwnAnimal(lan.phase === 'lobby' ? members : [], clientId, CLANS, CLAN, lan.updateMember);
  const clans = animalsOf(members, CLANS, CLAN);
  const mine = clans[members.findIndex((m) => m.clientId === clientId)];
  const level = lobby?.settings?.level === 'sharp' ? 'sharp' : 'casual';
  const playing = state?.phase === 'playing';
  const ownerOf = (id: string) => members.find((m) => m.clientId !== clientId && m.meta?.[CLAN] === id);

  const start = async () => {
    if (!lobby) return;
    const people = roomSeats(lobby, lan.here, clientId, 4, BOT_NAMES);
    const animals = animalsOf(people.flatMap((p) => p.member ?? []), CLANS, CLAN);
    const free = CLANS.filter((c) => !animals.includes(c));
    const seats = people.map((p, i) => seat(i, p.name, animals[i] ?? free.shift() ?? CLANS[i], p.isAi, level));
    const owners: Record<string, string> = {};
    people.forEach((p, i) => { if (p.clientId) owners[`p${i}`] = p.clientId; });
    await lan.startGame(createEverdellGame(seats, resolveGameSeed(seedText)), owners);
  };

  return (
    <TableRoom
      lan={lan} gameType="everdell" guide={EVERDELL_GUIDE} theme="forest" cover={EV_ASSETS.cover} background={EV_ASSETS.tabletop}
      initialCode={initialCode} minPlayers={2} maxPlayers={4} computers
      options={roomBots(lobby) > 0 && <div><span>The computer plays</span><LevelPicker value={level} onChange={(next) => void lan.updateSettings({ level: next })} /></div>}
      pick={(
        <section className="pl-picks ev-clans">
          <h2>Your animals</h2>
          <div role="group" aria-label="Your animals">
            {CLANS.map((c) => (
              <button key={c.id} type="button" aria-pressed={c === mine} aria-label={c.label} disabled={Boolean(ownerOf(c.id))} onClick={() => void lan.updateMember({ meta: { [CLAN]: c.id }, uniqueMetaKey: CLAN })}>
                <WorkerShape player={{ clan: c.name, color: c.color }} />
              </button>
            ))}
          </div>
        </section>
      )}
      lookOf={(m, i) => ({ badge: m.name.trim().slice(0, 2).toUpperCase() || '?', color: (clans[members.findIndex((other) => other.clientId === m.clientId)] ?? CLANS[i % 4]).color })}
      seats={state?.players.filter((p) => !p.isAi || p.standIn || playing).map((p) => ({ id: p.id, name: p.name, look: { badge: p.name.slice(0, 2).toUpperCase(), color: p.color }, computer: p.isAi && !p.standIn }))}
      onTakeOver={playing ? onTakeOver : undefined} onStart={() => void start()} onRules={onRules} onWatch={onWatch}
    />
  );
};

/** The first page: with whom, and on what? */
export const EverdellSetup: React.FC<{
  lan: Lan;
  /** A match on this device that was not finished. */
  kept: React.ReactNode;
  /** Who has just played on this device: most likely they play again. */
  last: readonly EverdellSeatConfig[] | null;
  name: string;
  onName: (name: string) => void;
  seedText: string;
  onSeedText: (text: string) => void;
  onRules: () => void;
  onStart: (seats: EverdellSeatConfig[]) => void;
  onBackHome: () => void;
}> = ({ lan, kept, last, name, onName, seedText, onSeedText, onRules, onStart, onBackHome }) => {
  const [way, setWay] = useState<Way>(!last ? 'friends' : last.some((p) => p.isAi) ? 'computer' : 'device');
  const [count, setCount] = useState(last?.length ?? 2);
  const [level, setLevel] = useState<Level>(last?.at(-1)?.aiDifficulty ?? 'casual');
  const [clan, setClan] = useState(Math.max(0, CLANS.findIndex((c) => c.name === last?.[0].clan)));
  const [names, setNames] = useState(CLANS.map((_, i) => (way === 'device' && last?.[i]?.name !== nameless(i) && last?.[i]?.name) || ''));

  const start = () => {
    if (way === 'device') {
      const all = distinctNames(names.slice(0, count).map((n, i) => n.trim() || nameless(i)));
      return onStart(all.map((n, i) => seat(i, n, CLANS[i], false, level)));
    }
    const clans = [CLANS[clan], ...CLANS.filter((_, i) => i !== clan)];
    onStart(clans.slice(0, count).map((c, i) => seat(i, i ? BOT_NAMES[i - 1] : 'You', c, i > 0, level)));
  };

  return (
    <div className="ev-setup" style={{ backgroundImage: `linear-gradient(180deg, rgba(12,20,12,.7), rgba(10,16,10,.92)), url(${EV_ASSETS.tabletop})` }}>
      <div>
        <header className="tc-theme" data-theme="forest">
          <button type="button" className="ev-back" onClick={onBackHome}><ArrowLeft size={20} aria-hidden="true" /> All games</button>
          <GuideButton guide={EVERDELL_GUIDE} onRules={onRules} />
        </header>
        <div className="ev-hero">
          <img src={EV_ASSETS.cover} alt="" />
          <div>
            <h1>Everdell</h1>
            <p>Send your animals out for wood and berries, and build a city in the forest. Four seasons, 2 to 4 players, about 20 minutes per player.</p>
          </div>
        </div>
        {kept}
        {lan.error && <p className="ev-error" role="alert">{lan.error}</p>}
        <WaysToPlay
          gameType="everdell" theme="forest" ways={['friends', 'computer', 'device']} way={way} onWay={setWay} name={name} onName={onName} computersInRooms
          onOpen={() => lan.createLobby(generateShortRoomCode(), name)} onJoin={(code) => lan.joinRoom(code, name)}
        >
          <section className="wp-card ev-local">
            <div className="ev-row">
              <span>{way === 'device' ? 'Players' : 'Computer players'}</span>
              <Stepper value={way === 'device' ? count : count - 1} min={way === 'device' ? 2 : 1} max={way === 'device' ? 4 : 3} label="players" onChange={(n) => setCount(way === 'device' ? n : n + 1)} />
            </div>
            {way === 'device' ? names.slice(0, count).map((n, i) => (
              <div key={i} className="ev-name">
                <WorkerShape player={{ clan: CLANS[i].name, color: CLANS[i].color }} />
                <NameInput label={nameless(i)} value={n} onChange={(next) => setNames(names.map((old, at) => (at === i ? next : old)))} />
              </div>
            )) : (
              <>
                <div className="ev-row"><span>They play</span><LevelPicker value={level} onChange={setLevel} /></div>
                <section className="pl-picks ev-clans">
                  <h2>Your animals</h2>
                  <div role="group" aria-label="Your animals">
                    {CLANS.map((c, i) => <button key={c.id} type="button" aria-pressed={clan === i} aria-label={c.label} onClick={() => setClan(i)}><WorkerShape player={{ clan: c.name, color: c.color }} /></button>)}
                  </div>
                </section>
              </>
            )}
            <button type="button" className="wp-go" onClick={start}><Play size={19} aria-hidden="true" /> Start</button>
            <details><summary>Play the same cards again</summary><SeedInputRow value={seedText} onChange={onSeedText} /></details>
          </section>
        </WaysToPlay>
      </div>
    </div>
  );
};
