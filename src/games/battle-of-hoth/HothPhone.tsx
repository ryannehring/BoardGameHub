import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Check, Layers, Map as MapIcon, Maximize2, Undo2, UserPlus } from 'lucide-react';
import { PanZoomStage, type PanZoomHandle, type PanZoomRect } from '../../hub/PanZoomStage';
import { useFreshScreen } from '../../hub/partyCoach';
import type { SetupChoreographyResult } from '../../hub/useSetupChoreography';
import { HothBoard } from './HothBoard';
import { boardSize, hexCenter, hexSize } from './hexGrid';
import { ActButton, CardRow, SeatChip, Situation, Steps, SupportKey, untouched, type HothTableView } from './HothPanel';
import { useChoice } from './usePlay';

/** A finger cannot hit anything smaller. Then the map glides to the units that matter, at a comfortable size. */
const MIN_HEX_PX = 33;
const COMFY_HEX_PX = 42;

/** The whole snowfield, as large as it gets. Two fingers zoom in. */
const PhoneMap: React.FC<{ view: HothTableView }> = ({ view: { state, play, board } }) => {
  const stage = useRef<HTMLDivElement>(null);
  const map = useRef<PanZoomHandle>(null);
  const [{ w, h }, setSize] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const el = stage.current!;
    const read = () => setSize({ w: el.clientWidth, h: el.clientHeight });
    read();
    const watcher = new ResizeObserver(read);
    watcher.observe(el);
    return () => watcher.disconnect();
  }, []);

  const { width, height } = boardSize(state);
  // Without the empty rim.
  const crop = useMemo(() => ({ x: 16, y: 10, width: width - 20, height: height - 22 }), [width, height]);
  const fit = w && h ? Math.min(w / crop.width, h / crop.height) : 0.6;
  const bounds = useMemo<PanZoomRect>(() => {
    const seen = { width: w ? w / fit : crop.width, height: h ? h / fit : crop.height };
    return { x: crop.x + (crop.width - seen.width) / 2, y: crop.y + (crop.height - seen.height) / 2, ...seen };
  }, [w, h, fit, crop]);

  const { marks, canAct } = play;
  const hexPx = hexSize(state) * Math.sqrt(3) * fit;
  const near = canAct && w > 0 && hexPx < MIN_HEX_PX;
  // Orders and targets change what is marked, but must not move the map under a finger.
  const focusKey = near ? [state.turn, state.phase, marks.unitId, w, h].join() : '';
  const focusRect = useMemo<PanZoomRect | null>(() => {
    if (!focusKey) return null;
    const spots = [
      ...[...state.units, ...state.structures].filter((spot) => marks.lit.has(spot.id) || marks.targets.has(spot.id) || spot.id === marks.unitId).map(({ col, row }) => ({ col, row })),
      ...[...marks.hexes.keys()].map((key) => ({ col: Number(key.split(',')[0]), row: Number(key.split(',')[1]) })),
    ].map(({ col, row }) => hexCenter(state, col, row));
    if (spots.length === 0) return null;
    const pad = hexSize(state) * 1.15;
    const [x0, x1] = [Math.min(...spots.map((p) => p.x)) - pad, Math.max(...spots.map((p) => p.x)) + pad];
    const [y0, y1] = [Math.min(...spots.map((p) => p.y)) - pad, Math.max(...spots.map((p) => p.y)) + pad];
    const scale = COMFY_HEX_PX / (hexSize(state) * Math.sqrt(3));
    const size = { width: Math.max(x1 - x0, w / scale), height: Math.max(y1 - y0, h / scale) };
    return { x: (x0 + x1 - size.width) / 2, y: (y0 + y1 - size.height) / 2, ...size };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusKey]);

  const [zoomed, setZoomed] = useState(false);
  const readZoom = () => window.requestAnimationFrame(() => {
    const content = stage.current?.querySelector('.hub-panzoom-content');
    if (content) setZoomed(new DOMMatrix(getComputedStyle(content).transform).a > fit * 1.06);
  });
  useEffect(() => {
    if (!focusRect) map.current?.reset();
    setZoomed(Boolean(focusRect));
  }, [focusRect, bounds]);

  return (
    <div ref={stage} className="hoth-ph-map" onPointerUp={(e) => { if (!(e.target as Element).closest('.hoth-icon')) readZoom(); }}>
      {w > 0 && (
        <PanZoomStage ref={map} contentWidth={width} contentHeight={height} bounds={bounds} focusRect={focusRect} maxScale={Math.max(2, fit * 2.4)}>
          <HothBoard {...board} lite scale={fit} minText={11.5} />
        </PanZoomStage>
      )}
      {zoomed && <button type="button" className="hoth-icon" aria-label="Show the whole map" onClick={() => { map.current?.reset(); setZoomed(false); }}><Maximize2 size={20} aria-hidden="true" /></button>}
    </div>
  );
};

interface HothPhoneProps {
  view: HothTableView;
  setup: SetupChoreographyResult;
  /** The map is on a big screen in the room, so the phone shows the cards first. */
  hasTv: boolean;
  /** The big screen plays a scene, and this player has seen enough of it. */
  onGoOn?: () => void;
}

/** One screen for every phone: the map on top or on the left, and what matters now beside it. */
export const HothPhone: React.FC<HothPhoneProps> = ({ view, setup, hasTv, onGoOn }) => {
  const { state, seat, play, line, menu, result, onSheet, onTakeSeat } = view;
  const { back, main, more, cards, canAct } = play;
  const me = seat === null ? null : state.players[seat];
  // The units of a card light up there while it is read.
  const needsMap = play.reading !== null || (canAct && !cards.from && state.phase !== 'draw' && state.phase !== 'reroll');
  const [choice, setChoice] = useChoice<boolean | null>([state.turn, state.phase, canAct, needsMap].join(), null);
  const mapOpen = !hasTv || !me || (choice ?? needsMap);
  const fresh = useFreshScreen([state.turn, state.phase, main?.label, back?.label, Boolean(onGoOn)].join());
  const { width, height } = boardSize(state);
  const handFirst = cards.from === 'hand' || untouched(state);
  // One small button needs no row of its own: there is little room.
  const tail = !main && more.length === 1 ? more[0] : null;
  const hand = me && <div className={setup.waveClass('hand', 'slide')}><CardRow view={view} uids={me.hand} side={me.side} choosing={cards.from === 'hand'} size={mapOpen ? undefined : handFirst ? 'big' : 'wide'} /></div>;

  return (
    <div className="hoth-ph" data-map={mapOpen || undefined} data-reading={play.reading !== null || undefined} style={{ '--ratio': (height - 22) / (width - 20) } as React.CSSProperties}>
      <header className={`hoth-ph-top ${setup.waveClass('hud', 'slide')}`}>
        <SeatChip view={view} seat={0} />
        <SeatChip view={view} seat={1} />
        {menu}
      </header>

      {mapOpen && <PhoneMap view={view} />}

      <section className="hoth-ph-panel">
        {line}
        <div className="hoth-ph-body">
          {canAct && <Steps state={state} />}
          {handFirst && hand}
          <Situation view={view} lines={5} skip={1}>{!handFirst && !(canAct && mapOpen) && hand}</Situation>
        </div>
        {more.length > 0 && !tail && <div className="hoth-ph-acts is-more" {...fresh}>{more.map((act) => <ActButton key={act.label} act={act} />)}</div>}
        <div className="hoth-ph-acts" data-tail={tail !== null || undefined} {...fresh}>
          {onGoOn ? <button type="button" className="hoth-btn is-main" onClick={onGoOn}><Check size={18} aria-hidden="true" /> Seen it, go on</button> : (
            <>
              {back && <ActButton key={back.label} act={back} kind="back">{back.undo ? <Undo2 size={18} aria-hidden="true" /> : <ArrowLeft size={18} aria-hidden="true" />}</ActButton>}
              {me && <SupportKey view={view} />}
              {hasTv && me && !(back && (main || tail)) && (
                <button type="button" className="hoth-btn" onClick={() => setChoice(!mapOpen)}>{mapOpen ? <><Layers size={18} aria-hidden="true" /> Cards</> : <><MapIcon size={18} aria-hidden="true" /> Map</>}</button>
              )}
              {main ? <ActButton key={main.label} act={main} kind="main" />
                : tail ? <ActButton key={tail.label} act={tail} />
                : me && !cards.from && state.winner === null && !(hasTv && (mapOpen || back)) && <button type="button" className="hoth-btn" onClick={() => onSheet('cards')}><Layers size={18} aria-hidden="true" /> Read cards</button>}
              {onTakeSeat && <button type="button" className="hoth-btn is-main" onClick={onTakeSeat}><UserPlus size={18} aria-hidden="true" /> Take a seat</button>}
              {result}
            </>
          )}
        </div>
      </section>
    </div>
  );
};
