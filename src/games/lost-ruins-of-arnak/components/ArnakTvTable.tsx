import React from 'react';
import { CARD_BACK_URL, PLAYER_COLOR_HEX, assistantUrl, guardianUrl } from '../assets';
import { ARNAK_DELUXE_ASSETS } from '../arnakCutoutAssets';
import { boardSide } from '../data/board';
import { assistantDef, guardianDef, scorePlayer } from '../engine/arnakEngine';
import { TvTable, type TvTableProps } from '../../../hub/tvRoom';
import { seatStatus, tvPrompt } from '../tvStatus';
import type { ArnakState } from '../types';
import { ArnakBoard, ArnakMarketRow, ArnakResearchTrack } from './ArnakBoard';
import { SupplyAssistantsBox } from './ArnakModals';
import { ResStrip } from './ArnakPhone';
import '../arnakTv.css';

interface ArnakTvTableProps extends Pick<TvTableProps, 'gameType' | 'roomId' | 'connected' | 'menu' | 'showJoin' | 'onShowJoin'> {
  state: ArnakState;
  freshSite: number | null;
  waveClass: (wave: string, motion?: 'slide' | 'deal' | 'drop') => string;
}

const NO_TARGETS = {};
const NO_HANDLERS = {};

/** The shared screen: island, card row, research track and every camp. Nothing here changes the game; the phones do. */
export const ArnakTvTable: React.FC<ArnakTvTableProps> = ({ state, freshSite, waveClass, ...room }) => {
  const prompt = tvPrompt(state);
  const actor = prompt.player === null ? null : state.players[prompt.player];
  const portrait = (color: ArnakState['players'][number]['color']) => ARNAK_DELUXE_ASSETS.archaeologists[color];
  return (
    <TvTable
      {...room}
      kicker={boardSide(state).name}
      phase={`Round ${state.round} of 5`}
      prompt={{
        title: prompt.title,
        text: prompt.text,
        color: actor ? PLAYER_COLOR_HEX[actor.color] : undefined,
        image: actor ? portrait(actor.color) : undefined,
      }}
      background={ARNAK_DELUXE_ASSETS.tabletopBg}
      accent="#e7c273"
      side={
        <>
          <ArnakResearchTrack
            state={state}
            targets={NO_TARGETS}
            handlers={NO_HANDLERS}
            setupClassName={waveClass('tracks', 'drop')}
          />
          <SupplyAssistantsBox state={state} onHover={() => {}} setupClassName={waveClass('market', 'slide')} />
        </>
      }
      board={
        <div className="arnak-tv-board">
          <div className="arnak-tv-row">
            <ArnakMarketRow
              state={state}
              targets={NO_TARGETS}
              handlers={NO_HANDLERS}
              setupClassName={waveClass('market', 'slide')}
            />
            <ol className="arnak-tv-log" aria-label="Latest events">
              {state.log
                .slice(-3)
                .reverse()
                .map((entry) => (
                  <li key={entry.n}>
                    <span>{entry.text}</span>
                  </li>
                ))}
            </ol>
          </div>
          <ArnakBoard
            state={state}
            targets={NO_TARGETS}
            handlers={NO_HANDLERS}
            freshSite={freshSite}
            rewardStrip
            setupClassName={waveClass('board', 'slide')}
          />
        </div>
      }
      seats={state.players.map((p, i) => ({
        id: p.id,
        name: p.name,
        color: PLAYER_COLOR_HEX[p.color],
        image: portrait(p.color),
        status: seatStatus(state, i),
        active: !state.gameOver && i === state.turn.player,
        stats: [
          { label: 'VP', value: scorePlayer(p, state).total },
          { label: 'In hand', value: p.hand.length, icon: <img src={CARD_BACK_URL} alt="" /> },
        ],
        extra: (
          <>
            <ResStrip state={state} player={p} idx={i} />
            {p.assistants.length + p.guardians.length > 0 && (
              <div className="arnak-tv-crew">
                {p.assistants.map((a, n) => (
                  <img
                    key={`a${n}`}
                    className={a.exhausted ? 'is-spent' : ''}
                    src={assistantUrl(a.id, a.gold)}
                    alt={`${assistantDef(a.id).name}${a.exhausted ? ', used' : ''}`}
                  />
                ))}
                {p.guardians.map((g, n) => (
                  <img
                    key={`g${n}`}
                    className={g.boonUsed ? 'is-spent' : ''}
                    src={guardianUrl(g.id)}
                    alt={`${guardianDef(g.id).name}${g.boonUsed ? ', boon used' : ''}`}
                  />
                ))}
              </div>
            )}
          </>
        ),
      }))}
    />
  );
};
