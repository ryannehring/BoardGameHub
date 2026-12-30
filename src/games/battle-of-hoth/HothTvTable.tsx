import React from 'react';
import { TvTable } from '../../hub/tvRoom';
import { getHothCardImage, HOTH_CARD_BACK_IMG, HOTH_EMBLEM_IMG, HOTH_MEDAL_IMG, HOTH_TABLE_IMG } from './hothAssets';
import { HothBoard, SIDE_COLOR } from './HothBoard';
import { cardDef, cardLabel, goalHexes, seatToAct } from './hothEngine';
import { Steps, type HothTableView } from './HothPanel';
import { count, countdowns, newsSince, seatDetail, seatStatus, sideName, tableNow, winsByGoal } from './story';

interface HothTvTableProps {
  view: HothTableView;
  roomId: string;
  connected: boolean;
  /** What a scene tells right now. */
  story: string | null;
  showJoin: boolean;
  onShowJoin: (open: boolean) => void;
}

/** The TV during play: the map, the card of this turn, and only what everybody may know. */
export const HothTvTable: React.FC<HothTvTableProps> = ({ view, roomId, connected, story, showJoin, onShowJoin }) => {
  const { state, board, menu, result } = view;
  const { players } = state;
  const acting = players[seatToAct(state)];
  const now = tableNow(state);
  const uid = state.strike?.card ?? state.pendingCardId;
  const { side } = players[state.active];
  const news = newsSince(state, null);
  const goals = [...new Set(goalHexes(state.setup.scenarioId).map((goal) => goal.text)), ...countdowns(state)];
  return (
    <TvTable
      gameType="battle-of-hoth" roomId={roomId} connected={connected} kicker={`Turn ${state.turn}`} phase={state.scenarioName}
      prompt={{ title: story ?? now.title, text: story ? undefined : now.text, color: state.winner !== null ? SIDE_COLOR[players[state.winner].side] : SIDE_COLOR[acting.side], image: HOTH_EMBLEM_IMG[state.winner !== null ? players[state.winner].side : acting.side] }}
      menu={<>{result}{menu}</>}
      board={<div className="hoth-tv-board"><HothBoard {...board} minText={19} parts /></div>}
      side={(
        <>
          {uid && state.winner === null ? (
            <section className={`hoth-tv-card is-${side}`}>
              <Steps state={state} />
              <img src={getHothCardImage(side, cardDef(uid).id)} alt="" />
              <h2>{cardLabel(uid).name}</h2>
              <p>{cardLabel(uid).text}</p>
            </section>
          ) : (
            <section className="hoth-tv-card">
              <h2>How to win</h2>
              {players.map((p) => <p key={p.id}><b className={`is-${p.side}`}>{sideName(p.side)}:</b> {winsByGoal(p) ? 'the mission goal' : count(p.medalGoal, 'medal')}</p>)}
              {goals.map((text) => <p key={text}>{text}</p>)}
            </section>
          )}
        </>
      )}
      log={news.map((text, i) => ({ id: `${news.length - i} ${text}`, text }))}
      seats={players.map((p) => ({
        id: p.id, name: p.name, color: SIDE_COLOR[p.side], image: HOTH_EMBLEM_IMG[p.side], detail: seatDetail(p), status: seatStatus(state, p),
        active: state.winner === null && acting.id === p.id,
        stats: [
          { label: 'Units', value: state.units.filter((unit) => unit.side === p.side).length },
          { label: 'Support cards', value: p.campaign.length },
        ],
        extra: (
          <div className="hoth-tv-counts">
            <div role="img" aria-label={winsByGoal(p) ? count(p.medals, 'medal') : `${p.medals} of ${p.medalGoal} medals`}>
              {Array.from({ length: winsByGoal(p) ? p.medals : Math.max(p.medalGoal, p.medals) }, (_, n) => <img key={n} src={HOTH_MEDAL_IMG} alt="" data-open={n >= p.medals || undefined} />)}
            </div>
            <div role="img" aria-label={`${count(p.hand.length, 'card')} in the hand`}>
              {p.hand.map((card) => <img key={card} src={HOTH_CARD_BACK_IMG} alt="" className="is-card" />)}
            </div>
          </div>
        ),
      }))}
      background={HOTH_TABLE_IMG} accent="#7dd3fc" showJoin={showJoin} onShowJoin={onShowJoin}
    />
  );
};
