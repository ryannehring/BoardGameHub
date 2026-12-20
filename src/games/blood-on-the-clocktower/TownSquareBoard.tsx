import React from 'react';
import { Check, Crown, Hand, Moon, Skull, Sun } from 'lucide-react';
import { BOTC_ASSETS, getTeamTokenAsset } from './assets';
import { CHARACTERS, TEAM_META } from './data';
import { displayAlive, isTraveller, living } from './scriptCore';
import { shownVotes, votesNeeded } from './scriptEngine';
import type { BotcGameState, PlayerState } from './types';

export interface TownSquareBoardProps {
  state: BotcGameState;
  /** True ONLY on Game Over, Storyteller Grimoire, or Spy's private view (NEVER on TV Screen during play!). */
  revealGrimoire?: boolean;
  /** Local player ID (highlighted softly on Desktop/Solo view; omitted on TV screen). */
  viewerPlayerId?: string | null;
  /** Currently selected target player IDs (for night actions or nomination). */
  selectedTargetIds?: string[];
  /** Optional click handler for clicking a villager medallion around the circle. */
  onSelectPlayer?: (player: PlayerState) => void;
  /** True when projected on a large TV / Jackbox screen (scales typography & contrast up). */
  tvMode?: boolean;
}

/**
 * Physical circular Ravenswood Bluff Town Square tabletop board.
 * Renders the 90° flat cobblestone & brass clock bezel with concentric seat medallions,
 * animated brass clock hands during nominations, and 3D cutout death/ghost/gallows tokens.
 */
export const TownSquareBoard: React.FC<TownSquareBoardProps> = ({
  state,
  revealGrimoire = false,
  viewerPlayerId = null,
  selectedTargetIds = [],
  onSelectPlayer,
  tvMode = false,
}) => {
  const count = state.players.length;
  // Deaths in the night stay hidden from everyone but the Storyteller until dawn.
  const isAlive = (p: PlayerState) => (revealGrimoire && state.v2 ? living(p) : displayAlive(state, p));
  const aliveCount = state.players.filter(isAlive).length;
  const isNight =
    state.phase === 'night_actions' ||
    state.phase === 'night_ravenkeeper' ||
    state.phase === 'night_info';
  const showGrim = revealGrimoire || state.phase === 'game_over';

  const nom = state.nomination;
  const nomineeIdx = nom ? state.players.findIndex((p) => p.id === nom.nomineeId) : -1;
  const nominatorIdx = nom ? state.players.findIndex((p) => p.id === nom.nominatorId) : -1;
  const yesVotes = shownVotes(state);
  const decidedVotes = nom ? Object.keys(nom.votes).length : 0;

  // Seat angle in radians: Seat 0 at 12 o'clock (-PI/2), moving clockwise
  const angleForIndex = (idx: number) => -Math.PI / 2 + (idx / Math.max(1, count)) * Math.PI * 2;
  const degForIndex = (idx: number) => (idx / Math.max(1, count)) * 360;

  // Minute hand sweeps through decided voters during voting
  const sweepIdx =
    nom && nomineeIdx >= 0
      ? (nomineeIdx + Math.max(1, decidedVotes)) % Math.max(1, count)
      : 0;

  const readyCount = state.players.filter((p) => p.nightReady).length;
  const onBlockPlayer = state.onTheBlock
    ? state.players.find((p) => p.id === state.onTheBlock!.playerId)
    : null;

  return (
    <div
      className={`botc-board-stage${isNight ? ' is-night' : ' is-day'}${tvMode ? ' is-tv' : ''}${
        count > 15 ? ' is-crowded' : ''
      }`}
      aria-label="Ravenswood Bluff Town Square"
    >
      {/* Physical Circular Painted Cobblestone & Brass Clock Bezel */}
      <img
        src={BOTC_ASSETS.townSquareBoard}
        alt=""
        aria-hidden="true"
        className="botc-board-surface"
        draggable={false}
      />

      {/* Concentric SVG Clock Overlay & Animated Brass Voting Hands */}
      <svg className="botc-board-svg" viewBox="0 0 1000 1000" aria-hidden="true">
        <defs>
          <radialGradient id="botcNightTint" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="rgba(12, 16, 38, 0.25)" />
            <stop offset="100%" stopColor="rgba(8, 10, 26, 0.56)" />
          </radialGradient>
          <linearGradient id="botcBrassHand" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#8b6226" />
            <stop offset="50%" stopColor="#f6d580" />
            <stop offset="100%" stopColor="#9c6c28" />
          </linearGradient>
          <linearGradient id="botcCrimsonHand" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#7f1d1d" />
            <stop offset="50%" stopColor="#ef4444" />
            <stop offset="100%" stopColor="#991b1b" />
          </linearGradient>
        </defs>

        {isNight && <circle cx="500" cy="500" r="452" fill="url(#botcNightTint)" />}

        {/* Subtle circular seat track ring */}
        <circle
          cx="500"
          cy="500"
          r="356"
          fill="none"
          stroke={isNight ? 'rgba(148, 163, 218, 0.22)' : 'rgba(226, 184, 102, 0.28)'}
          strokeWidth="2"
          strokeDasharray="6 10"
        />

        {/* Animated Clock Hands during Nomination Trial */}
        {nom && nomineeIdx >= 0 && (
          <g className="botc-clock-hands">
            {/* Crimson Hour Hand pointing to the Nominee */}
            <g transform={`rotate(${degForIndex(nomineeIdx)} 500 500)`}>
              <polygon
                points="491,500 509,500 503,235 500,210 497,235"
                fill="url(#botcCrimsonHand)"
                stroke="#fde68a"
                strokeWidth="1.5"
              />
            </g>
            {/* Brass Minute Hand sweeping clockwise around voters */}
            <g
              className="botc-minute-hand"
              transform={`rotate(${degForIndex(sweepIdx)} 500 500)`}
            >
              <polygon
                points="495,500 505,500 502,165 500,145 498,165"
                fill="url(#botcBrassHand)"
                stroke="#3b260b"
                strokeWidth="1.2"
              />
            </g>
            {/* Subtle dotted line from Nominator to Nominee */}
            {nominatorIdx >= 0 && (() => {
              const a1 = angleForIndex(nominatorIdx);
              const a2 = angleForIndex(nomineeIdx);
              return (
                <line
                  x1={500 + Math.cos(a1) * 320}
                  y1={500 + Math.sin(a1) * 320}
                  x2={500 + Math.cos(a2) * 320}
                  y2={500 + Math.sin(a2) * 320}
                  stroke="rgba(248, 113, 113, 0.55)"
                  strokeWidth="3"
                  strokeDasharray="8 8"
                />
              );
            })()}
          </g>
        )}
      </svg>

      {/* Center Antique Parchment Clocktower Hub */}
      <div className={`botc-center-dial${isNight ? ' is-night' : ''}`}>
        {state.phase === 'game_over' ? (
          <>
            <Crown size={tvMode ? 32 : 24} color={state.winner === 'good' ? '#38bdf8' : '#f87171'} />
            <div className={`botc-dial-title tone-${state.winner ?? 'good'}`}>
              {state.winner === 'good' ? 'GOOD WINS!' : 'EVIL WINS!'}
            </div>
            <div className="botc-dial-sub">Grimoire Revealed</div>
          </>
        ) : nom ? (
          <>
            <div className="botc-dial-kicker">{nom.exile ? 'EXILE' : 'ON TRIAL'}</div>
            <div className="botc-dial-title tone-evil">
              {state.players[nomineeIdx]?.name ?? 'Suspect'}
            </div>
            <div className="botc-dial-votes">
              <strong>{yesVotes}</strong> / {nom.votesRequired} needed
            </div>
            <div className="botc-dial-sub">
              {decidedVotes}/{count} hands counted
            </div>
          </>
        ) : isNight ? (
          <>
            <Moon size={tvMode ? 30 : 22} color="#93c5fd" />
            <div className="botc-dial-kicker">NIGHT {state.day}</div>
            <div className="botc-dial-title">
              {state.phase === 'night_info' ? 'Whispers Sent' : 'Town Sleeps'}
            </div>
            <div className="botc-dial-sub">
              {state.v2 && state.phase === 'night_actions'
                ? 'Keep your choices secret'
                : `${readyCount} / ${count} phones ready`}
            </div>
          </>
        ) : (
          <>
            <Sun size={tvMode ? 28 : 20} color="#f59e0b" />
            <div className="botc-dial-kicker">DAY {state.day}</div>
            <div className="botc-dial-title">{aliveCount} Alive</div>
            {onBlockPlayer ? (
              <div className="botc-dial-block-pill">
                <img src={BOTC_ASSETS.tokens.gallows} alt="" className="botc-mini-tok" />
                <span>
                  {onBlockPlayer.name} ({state.onTheBlock?.votes})
                </span>
              </div>
            ) : (
              <div className="botc-dial-sub">
                {state.v2 ? votesNeeded(state) : Math.ceil(aliveCount / 2)}{' '}
                {state.v2 && votesNeeded(state) === 1 ? 'vote' : 'votes'} to execute
              </div>
            )}
          </>
        )}
      </div>

      {/* Circular Ring of Villager Seat Medallions */}
      {state.players.map((player, idx) => {
        const angle = angleForIndex(idx);
        const radiusPct = count > 15 ? 41 : count >= 11 ? 37.8 : 35.8;
        const leftPct = 50 + Math.cos(angle) * radiusPct;
        const topPct = 50 + Math.sin(angle) * radiusPct;

        const isSelected = selectedTargetIds.includes(player.id);
        const isViewer = viewerPlayerId === player.id;
        const isNominee = nom?.nomineeId === player.id;
        const isOnBlock = state.onTheBlock?.playerId === player.id;
        const voteState = nom?.votes[player.id];
        const roleDef = CHARACTERS[player.roleId];
        const alive = isAlive(player);
        const guest = isTraveller(player);
        const claimDef = player.publicClaim ? CHARACTERS[player.publicClaim] : null;

        // Determine medallion emblem: ONLY show true alignment token if revealGrimoire/game_over or viewer's own seat (when not tvMode)
        let emblemSrc: string = BOTC_ASSETS.tokens.townsfolk;
        if (!alive) {
          emblemSrc = BOTC_ASSETS.tokens.shroud;
        } else if (showGrim) {
          emblemSrc = getTeamTokenAsset(roleDef.team);
        } else if (isViewer && !tvMode) {
          emblemSrc = getTeamTokenAsset(CHARACTERS[player.perceivedRoleId].team);
        } else if (guest) {
          emblemSrc = BOTC_ASSETS.tokens.traveller;
        } else if (isOnBlock) {
          emblemSrc = BOTC_ASSETS.tokens.gallows;
        }

        const seatClasses = [
          'botc-seat-node',
          !alive ? 'is-dead' : 'is-alive',
          isSelected ? 'is-selected' : '',
          isViewer && !tvMode ? 'is-viewer' : '',
          isNominee ? 'is-nominee' : '',
          isOnBlock ? 'is-on-block' : '',
          voteState === 'yes' ? 'is-voted-yes' : '',
          voteState === 'no' ? 'is-voted-no' : '',
          onSelectPlayer ? 'is-clickable' : '',
        ]
          .filter(Boolean)
          .join(' ');

        return (
          <div
            key={player.id}
            className={seatClasses}
            style={{
              left: `${leftPct}%`,
              top: `${topPct}%`,
            }}
          >
            <button
              type="button"
              className="botc-seat-btn"
              onClick={() => onSelectPlayer?.(player)}
              disabled={!onSelectPlayer}
              aria-label={`${player.name}, ${guest ? `${roleDef.name}, ` : ''}${alive ? 'Alive' : 'Dead'}${
                isOnBlock ? ', On the Block' : ''
              }${voteState === 'yes' ? ', Voted Yes' : ''}`}
            >
              <span className="botc-seat-medallion" aria-hidden="true">
                <img src={emblemSrc} alt="" className="botc-seat-token-img" draggable={false} />
                {!alive && player.hasGhostVote && (
                  <img
                    src={BOTC_ASSETS.tokens.ghostVote}
                    alt="Ghost vote available"
                    className="botc-seat-ghost-badge"
                    draggable={false}
                  />
                )}
                {!alive && !player.hasGhostVote && (
                  <span className="botc-seat-dead-skull" title="Ghost vote spent">
                    <Skull size={12} />
                  </span>
                )}
                {isOnBlock && alive && (
                  <img
                    src={BOTC_ASSETS.tokens.gallows}
                    alt="On the block"
                    className="botc-seat-gallows-badge"
                    draggable={false}
                  />
                )}
                {isNight && player.nightReady && (
                  <span className="botc-seat-ready-dot" title="Phone Ready">
                    <Check size={11} />
                  </span>
                )}
                {voteState === 'yes' && (
                  <span className="botc-seat-hand-badge" title="Hand Raised (YES)">
                    <Hand size={13} />
                  </span>
                )}
              </span>

              <span className="botc-seat-nameplate">
                <span className="botc-seat-name">{player.name}</span>
                {showGrim || guest ? (
                  <span
                    className="botc-seat-role-tag"
                    style={{
                      color: TEAM_META[roleDef.team].color,
                      borderColor: TEAM_META[roleDef.team].border,
                    }}
                  >
                    {roleDef.name}
                    {showGrim && player.isDrunk ? ' (Drunk)' : ''}
                    {showGrim && player.isPoisoned ? ' ☠' : ''}
                  </span>
                ) : claimDef ? (
                  <span className="botc-seat-claim-tag">“{claimDef.name}”</span>
                ) : isViewer && !tvMode ? (
                  <span className="botc-seat-claim-tag is-you">You</span>
                ) : null}
              </span>
            </button>
          </div>
        );
      })}
    </div>
  );
};
