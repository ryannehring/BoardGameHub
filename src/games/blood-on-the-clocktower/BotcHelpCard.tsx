import React, { useEffect, useState } from 'react';
import { BookOpen, Moon, Shield, Skull, Smartphone, Tv, Users, X } from 'lucide-react';
import { getTeamTokenAsset } from './assets';
import { PLAYER_DISTRIBUTION, SCRIPTS, TEAM_META, TRAVELLER_LIST } from './data';
import type { CharacterTeam, ScriptId } from './types';

export interface BotcHelpCardProps {
  onClose: () => void;
  initialTab?: 'rules' | 'script' | 'jackbox';
  /** Script to open on */
  scriptId?: ScriptId;
}

const TEAM_ORDER: CharacterTeam[] = ['townsfolk', 'outsider', 'minion', 'demon'];

export const BotcHelpCard: React.FC<BotcHelpCardProps> = ({
  onClose,
  initialTab = 'script',
  scriptId = 'trouble-brewing',
}) => {
  const [list, setList] = useState<ScriptId | 'travellers'>(scriptId);
  const characters = list === 'travellers' ? TRAVELLER_LIST : SCRIPTS[list].characters;
  const [tab, setTab] = useState<'rules' | 'script' | 'jackbox'>(initialTab);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  return (
    <div
      className="botc-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Blood on the Clocktower Script & Rules"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="botc-help-modal">
        <div className="botc-help-head">
          <div>
            <div className="botc-kicker">{SCRIPTS[scriptId].name.toUpperCase()} · 5–20 PLAYERS</div>
            <h2>Ravenswood Bluff Grimoire & Script</h2>
          </div>
          <button
            type="button"
            className="botc-icon-close"
            onClick={onClose}
            aria-label="Close rules and script reference"
          >
            <X size={18} />
          </button>
        </div>

        <div className="botc-help-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'script'}
            className={`botc-tab-btn${tab === 'script' ? ' is-active' : ''}`}
            onClick={() => setTab('script')}
          >
            <BookOpen size={14} /> Characters
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'rules'}
            className={`botc-tab-btn${tab === 'rules' ? ' is-active' : ''}`}
            onClick={() => setTab('rules')}
          >
            <Shield size={14} /> How to Play
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'jackbox'}
            className={`botc-tab-btn${tab === 'jackbox' ? ' is-active' : ''}`}
            onClick={() => setTab('jackbox')}
          >
            <Tv size={14} /> TV + Phone Jackbox Setup
          </button>
        </div>

        <div className="botc-help-body">
          {tab === 'script' && (
            <div className="botc-seg-btns botc-sp-help-seg" role="group" aria-label="Characters from">
              {[...Object.values(SCRIPTS), { id: 'travellers' as const, name: 'Travellers' }].map((s) => (
                <button
                  key={s.id}
                  type="button"
                  aria-pressed={list === s.id}
                  className={list === s.id ? 'is-active' : ''}
                  onClick={() => setList(s.id)}
                >
                  {s.name}
                </button>
              ))}
            </div>
          )}
          {tab === 'script' && (
            <div className="botc-script-grid">
              {(list === 'travellers' ? (['traveller'] as CharacterTeam[]) : TEAM_ORDER).map((team) => {
                const roles = characters.filter((c) => c.team === team);
                const meta = TEAM_META[team];
                return (
                  <section key={team} className="botc-script-section">
                    <h3 style={{ color: meta.color }}>
                      <img
                        src={getTeamTokenAsset(team)}
                        alt=""
                        className="botc-help-team-tok"
                      />
                      {meta.label} ({roles.length})
                    </h3>
                    <div className="botc-role-list">
                      {roles.map((r) => (
                        <div
                          key={r.id}
                          className="botc-role-row"
                          style={{ borderColor: meta.border }}
                        >
                          <div className="botc-role-row-head">
                            <strong>{r.name}</strong>
                            <span className="botc-role-night-pill">
                              {r.wakesFirstNight && r.wakesOtherNights
                                ? 'Every Night'
                                : r.wakesFirstNight
                                ? 'Night 1'
                                : r.wakesOtherNights
                                ? 'Night 2+'
                                : r.hasDayAbility
                                ? 'Day Ability'
                                : 'Passive'}
                            </span>
                          </div>
                          <p>{r.ability}</p>
                        </div>
                      ))}
                    </div>
                  </section>
                );
              })}
            </div>
          )}

          {tab === 'rules' && (
            <div className="botc-rules-prose">
              <div className="botc-rule-cards">
                <div className="botc-rule-card">
                  <h4>
                    <Moon size={15} /> 1. Night Phase
                  </h4>
                  <p>
                    Everyone checks their private phone or secret card. Active roles (Poisoner,
                    Monk, Imp, Fortune Teller, Butler) choose targets first; then information roles
                    (Washerwoman, Librarian, Investigator, Chef, Empath, Undertaker, Spy) receive
                    their visions privately.
                  </p>
                </div>
                <div className="botc-rule-card">
                  <h4>
                    <Users size={15} /> 2. Day Discussion & Nominations
                  </h4>
                  <p>
                    At Dawn, the clocktower announces who died in the night (without revealing roles).
                    Anyone may share claims—or lie! Each living player may nominate once per day,
                    and each player may be nominated once per day.
                  </p>
                </div>
                <div className="botc-rule-card">
                  <h4>
                    <Skull size={15} /> 3. Death Is Never Elimination
                  </h4>
                  <p>
                    Dead players keep talking, keep bluffing, and hold <strong>1 Ghost Vote</strong>{' '}
                    to spend on a crucial late-game nomination!
                  </p>
                </div>
                <div className="botc-rule-card">
                  <h4>
                    <Shield size={15} /> 4. Winning the Game
                  </h4>
                  <p>
                    <strong>Good Wins</strong> by executing the Demon (or reaching Final 3 with a
                    living Mayor and no execution). <strong>Evil Wins</strong> when only 2 players
                    remain alive—or if the town executes the Saint!
                  </p>
                </div>
              </div>

              <div className="botc-rule-cards">
                <div className="botc-rule-card">
                  <h4>Travellers</h4>
                  <p>
                    Up to 5 Travellers can join. Everyone knows their character, but only they know
                    if they are good or evil. They nominate and vote, but can only be exiled: any
                    player may call for it, alive or dead, and half of all players must agree. An
                    exile costs no vote. Travellers don’t count when only 2 players are left.
                  </p>
                </div>
                <div className="botc-rule-card">
                  <h4>Madness</h4>
                  <p>
                    A player who is “mad” about something must try to convince the town of it. A
                    human Storyteller judges this with “Execute now”. The automatic Storyteller reads
                    only the town feed: post the claim you were given before the day ends.
                  </p>
                </div>
              </div>

              <h4>Setup by number of players, not counting Travellers</h4>
              <div className="botc-dist-table-wrap">
                <table className="botc-dist-table">
                  <thead>
                    <tr>
                      <th>Players</th>
                      {Object.keys(PLAYER_DISTRIBUTION).map((n) => (
                        <th key={n}>{n}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>Townsfolk</td>
                      {Object.values(PLAYER_DISTRIBUTION).map((d, i) => (
                        <td key={i}>{d.townsfolk}</td>
                      ))}
                    </tr>
                    <tr>
                      <td>Outsiders</td>
                      {Object.values(PLAYER_DISTRIBUTION).map((d, i) => (
                        <td key={i}>{d.outsiders}</td>
                      ))}
                    </tr>
                    <tr>
                      <td>Minions</td>
                      {Object.values(PLAYER_DISTRIBUTION).map((d, i) => (
                        <td key={i}>{d.minions}</td>
                      ))}
                    </tr>
                    <tr>
                      <td>Demons</td>
                      {Object.values(PLAYER_DISTRIBUTION).map((d, i) => (
                        <td key={i}>{d.demons}</td>
                      ))}
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === 'jackbox' && (
            <div className="botc-rules-prose">
              <div className="botc-rule-cards">
                <div className="botc-rule-card">
                  <h4>
                    <Tv size={15} /> Step 1: Project the Main Screen
                  </h4>
                  <p>
                    Connect your laptop to a TV or projector and click{' '}
                    <strong>Launch TV / Jackbox Room</strong>. The big screen displays the circular
                    Ravenswood Bluff Town Square, live voting clock, and a scannable QR code—with
                    <strong> zero secret role leaks</strong>.
                  </p>
                </div>
                <div className="botc-rule-card">
                  <h4>
                    <Smartphone size={15} /> Step 2: Friends Join on Phones
                  </h4>
                  <p>
                    Everyone scans the QR code (or visits the Hub URL and enters
                    the 4-letter Room Code). Each phone becomes a private controller for secret role
                    peeks, midnight actions, detective notes, nominations, and live hand-raising!
                  </p>
                </div>
                <div className="botc-rule-card">
                  <h4>
                    <Moon size={15} /> Step 3: Auto-Storyteller or Human Storyteller
                  </h4>
                  <p>
                    Choose <strong>Auto-Storyteller</strong> so everybody in the room can play as a
                    villager (even adding AI villagers to fill out small 2–4 person groups!). Or
                    choose <strong>Human Storyteller</strong> so one player runs the full interactive
                    Grimoire from their phone or tablet.
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
