import React from 'react';
import { ArrowLeft, Play } from 'lucide-react';
import { savedPlayerName, savePlayerName } from '../../hub/partyCoach';
import { SeedInputRow } from '../../hub/SeedControls';
import { GuideButton } from '../../hub/tableCoach';
import { NameInput, WaysToPlay, type Way } from '../../hub/waysToPlay';
import { baseImageUrl, cardImageUrl } from './data';
import { FACTION_HERO, FACTION_STARTING_BASE } from './expansionData';
import { ALL_FACTIONS, BOX_FACTIONS, factionPlural, firstSeat, roomSettings, settingsFactions, sideColor } from './factions';
import { swdbGuide } from './guide';
import { SWDB_CUTOUT_ASSETS } from './swdbCutoutAssets';
import type { Edition, Faction, FactionId, MatchSettings } from './types';

export const AI_NAMES = ['Nora'];
export const COVER = '/assets/hub/cover_starwars.webp';

export interface SetupChoices {
  way: Way;
  name: string;
  /** Two people who share this device: whoever sits at the first side, and at the second one. */
  people: [string, string];
  /** Against the computer. */
  side: Faction;
  /** They do not want to show each other their cards. */
  handOver: boolean;
  settings: MatchSettings;
  seed: string;
}

export const firstChoices = (): SetupChoices => ({
  way: 'friends', name: savedPlayerName(), people: ['', ''], side: 'rebel', handOver: true, settings: roomSettings({ basePool: 'starter' }), seed: '',
});

/** What each side starts with. The rules leave it to chance when the two sides come from different boxes. */
const startOf = (settings: MatchSettings, seat: Faction): string => {
  const first = firstSeat(settings);
  return !first ? 'Who begins is drawn' : first === seat ? 'Begins' : 'Starts with the Force';
};

const Hero: React.FC<{ side: FactionId }> = ({ side }) => (
  <span className="sw-hero-art" aria-hidden="true"><img src={baseImageUrl(FACTION_STARTING_BASE[side])} alt="" /><img src={cardImageUrl(FACTION_HERO[side])} alt="" /></span>
);

interface SidePickerProps {
  settings: MatchSettings;
  side: Faction | null;
  onPick: (side: Faction) => void;
  /** Who has which one. */
  taken: Partial<Record<Faction, string>>;
}

export const SidePicker: React.FC<SidePickerProps> = ({ settings, side, onPick, taken }) => {
  const sides = settingsFactions(settings);
  return (
    <section className="sw-sides">
      <h2>Which side is yours?</h2>
      <div role="group" aria-label="Which side is yours?">
        {(['empire', 'rebel'] as const).map((seat) => (
          <button key={seat} type="button" aria-pressed={side === seat} onClick={() => onPick(seat)} style={{ '--side': sideColor(sides[seat]) } as React.CSSProperties}>
            <Hero side={sides[seat]} />
            <b>{factionPlural(sides[seat])}</b>
            <span>{side === seat ? 'You' : taken[seat] ?? ' '}</span>
            <small>{startOf(settings, seat)}</small>
          </button>
        ))}
      </div>
    </section>
  );
};

interface OptionRowsProps {
  settings: MatchSettings;
  onChoose: (patch: Partial<MatchSettings>) => void;
}

/** What the host decides, each with what it means. Rows for <div className="pl-options">. */
export const OptionRows: React.FC<OptionRowsProps> = ({ settings, onChoose }) => {
  const sides = settingsFactions(settings);
  const edition = settings.edition ?? 'og';
  /** The two sides are never the same: whoever had it gets the other one. */
  const setSide = (seat: Faction, id: FactionId) => {
    const other = seat === 'empire' ? 'rebel' : 'empire';
    onChoose({ factions: { ...sides, [seat]: id, ...(sides[other] === id && { [other]: sides[seat] }) } as MatchSettings['factions'] });
  };
  const yesNo = (key: 'allowAttackNeutral' | 'payOffNeutral', label: string, text: string) => (
    <div>
      <span>{label}</span>
      <select aria-label={label} value={settings[key] ? 'yes' : 'no'} onChange={(e) => onChoose({ [key]: e.target.value === 'yes' })}><option value="no">No</option><option value="yes">Yes</option></select>
      <small>{text}</small>
    </div>
  );
  return (
    <>
      <div>
        <span>Films</span>
        <select aria-label="Films" value={edition} onChange={(e) => { const next = e.target.value as Edition; onChoose({ edition: next, factions: BOX_FACTIONS[next] }); }}>
          <option value="og">Original films</option>
          <option value="cw">Clone Wars</option>
        </select>
        <small>{edition === 'og' ? 'The Empire against the Rebels. Best for a first game.' : 'The Separatists against the Republic, with cards that do more.'}</small>
      </div>
      <div>
        <span>Bases</span>
        <select aria-label="Bases" value={settings.basePool} onChange={(e) => onChoose({ basePool: e.target.value as MatchSettings['basePool'] })}>
          <option value="starter">5 for each side</option>
          <option value="full">All 10 for each side</option>
        </select>
        <small>{settings.basePool === 'starter' ? 'The simple ones, best for a first game.' : 'More to choose from when a base has fallen, and some of them do a lot.'}</small>
      </div>
      <details className="sw-more-options">
        <summary>More options</summary>
        <div className="pl-options">
          {(['empire', 'rebel'] as const).map((seat, i) => (
            <div key={seat}>
              <span>{i === 0 ? 'First side' : 'Second side'}</span>
              <select aria-label={i === 0 ? 'First side' : 'Second side'} value={sides[seat]} onChange={(e) => setSide(seat, e.target.value as FactionId)}>
                {ALL_FACTIONS.map((id) => <option key={id} value={id}>{factionPlural(id)}</option>)}
              </select>
              {i === 1 && <small>Every side can play against every other one. The gray cards come from the films you choose above.</small>}
            </div>
          ))}
          <div>
            <span>To win</span>
            <select aria-label="To win" value={settings.basesToWin} onChange={(e) => onChoose({ basesToWin: e.target.value === '4' ? 4 : 3 })}><option value={3}>Destroy 3 bases</option><option value={4}>Destroy 4 bases</option></select>
            <small>{settings.basesToWin === 3 ? 'As in the rules of the game.' : 'A longer match.'}</small>
          </div>
          {yesNo('allowAttackNeutral', 'Attack gray cards', 'Gray cards in the galaxy row can be attacked as well, for their reward.')}
          {yesNo('payOffNeutral', 'Clear gray cards', 'On your turn you may pay the price of a gray card to throw it out of the row.')}
        </div>
      </details>
    </>
  );
};

interface SwdbSetupProps {
  choices: SetupChoices;
  onChoose: (patch: Partial<SetupChoices>) => void;
  error: string | null;
  /** A match on this device that can go on. */
  unfinished: React.ReactNode;
  onOpenRoom: () => Promise<unknown>;
  onJoin: (code: string) => Promise<unknown>;
  onStart: () => void;
  onRules: () => void;
  onBackHome: () => void;
}

/** The first page: with whom, and on what. */
export const SwdbSetup: React.FC<SwdbSetupProps> = ({ choices, onChoose, error, unfinished, onOpenRoom, onJoin, onStart, onRules, onBackHome }) => {
  const { way, name, people, settings, side } = choices;
  const sides = settingsFactions(settings);
  return (
    <div className="sw-page" style={{ backgroundImage: `linear-gradient(#070c16c4, #070c16ec), url(${SWDB_CUTOUT_ASSETS.tabletopBg})` }}>
      <div className="sw-setup tc-theme" data-theme="galactic">
        <header>
          <div className="sw-setup-mark" aria-hidden="true"><Hero side={sides.empire} /><Hero side={sides.rebel} /></div>
          <div>
            <h1>Star Wars: The Deckbuilding Game</h1>
            <GuideButton guide={swdbGuide(settings)} onRules={onRules} />
          </div>
          <p>Two players, two sides. Buy ships and heroes, and destroy the bases of the other one.</p>
        </header>

        {error && <p className="sw-error" role="alert">{error}</p>}
        {unfinished}

        <WaysToPlay
          gameType="star-wars-deckbuilding" theme="galactic" ways={['friends', 'computer', 'device']} way={way} onWay={(next) => onChoose({ way: next })}
          name={name} onName={(next) => onChoose({ name: next })} onOpen={onOpenRoom} onJoin={onJoin} computersInRooms
        >
          <div className="wp-card">
            {way === 'computer' ? (
              <>
                <NameInput label="Your name" value={name} onChange={(next) => { onChoose({ name: next }); savePlayerName(next); }} />
                <SidePicker settings={settings} side={side} onPick={(next) => onChoose({ side: next })} taken={{ empire: 'The computer', rebel: 'The computer' }} />
              </>
            ) : (
              <>
                <div className="sw-setup-names">
                  <NameInput label={factionPlural(sides.empire)} value={people[0]} onChange={(next) => onChoose({ people: [next, people[1]] })} />
                  <NameInput label={factionPlural(sides.rebel)} value={people[1]} onChange={(next) => onChoose({ people: [people[0], next] })} />
                </div>
                <label className="sw-check">
                  <input type="checkbox" checked={choices.handOver} onChange={(e) => onChoose({ handOver: e.target.checked })} />
                  <span>Keep the cards secret <small>After every turn the screen is covered until the other player has the device.</small></span>
                </label>
              </>
            )}
            <div className="pl-options sw-setup-options"><OptionRows settings={settings} onChoose={(patch) => onChoose({ settings: { ...settings, ...patch } })} /></div>
            <button type="button" className="wp-go" onClick={onStart}><Play size={19} aria-hidden="true" /> Start the game</button>
            <SeedInputRow value={choices.seed} onChange={(seed) => onChoose({ seed })} style={{ marginTop: 0 }} />
          </div>
        </WaysToPlay>

        <button type="button" className="sw-big-btn sw-all-games" onClick={onBackHome}><ArrowLeft size={17} aria-hidden="true" /> All games</button>
      </div>
    </div>
  );
};
