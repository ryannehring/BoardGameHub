import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Layers } from 'lucide-react';
import { PanZoomStage, type PanZoomHandle, type PanZoomRect } from '../../../hub/PanZoomStage';
import { useFreshScreen } from '../../../hub/partyCoach';
import { CARD_BACK_URL, PLAYER_COLOR_HEX, cardImageUrl } from '../assets';
import { cardDef } from '../data/cards';
import { canPlayCard, cardPrice, scorePlayer, scoreRival } from '../engine/arnakEngine';
import { campHelps, choicePlace, hasFreeAction, priceNow, whyCardDoesNothing } from '../engine/hints';
import type { BoardTargets } from '../engine/targets';
import type { ArnakAction, ArnakState } from '../types';
import { ArnakBoard, ArnakMarketRow, ArnakResearchTrack, type BoardHandlers } from './ArnakBoard';
import { AssistantOffer, CampView, ResStrip } from './ArnakCamp';
import { NowLine, type NowLineProps } from './ArnakLine';
import { Cost, plural } from './ArnakPieces';

// ---------------------------------------------------------------- The map, to pinch and drag

const PhoneSiteMap: React.FC<React.ComponentProps<typeof ArnakBoard> & {
  /** Where a choice on the map can be made: the map moves there. */
  focusSites: number[] | null;
}> = ({ focusSites, ...board }) => {
  const hostRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<PanZoomHandle>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [focusRect, setFocusRect] = useState<PanZoomRect | null>(null);

  // The island is laid out to exactly fill the space, so the opening view shows every site.
  useLayoutEffect(() => {
    const el = hostRef.current;
    if (!el) return;
    const read = () => setSize({ w: el.clientWidth, h: Math.max(el.clientHeight, 250) });
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const focusKey = focusSites?.join() ?? '';
  useEffect(() => {
    const host = hostRef.current;
    if (!host || !size) return;
    const boxes = focusKey
      ? focusKey.split(',').flatMap((i) => {
          const el = host.querySelector<HTMLElement>(`[data-site='${i}']`);
          const tier = el?.offsetParent as HTMLElement | null;
          if (!el || !tier) return [];
          return [
            {
              x: el.offsetLeft + tier.offsetLeft,
              y: el.offsetTop + tier.offsetTop,
              r: el.offsetLeft + tier.offsetLeft + el.offsetWidth,
              b: el.offsetTop + tier.offsetTop + el.offsetHeight,
            },
          ];
        })
      : [];
    if (!boxes.length) {
      setFocusRect(null);
      mapRef.current?.reset();
      return;
    }
    const pad = 18;
    const x = Math.min(...boxes.map((b) => b.x)) - pad;
    const y = Math.min(...boxes.map((b) => b.y)) - pad;
    setFocusRect({
      x,
      y,
      width: Math.max(...boxes.map((b) => b.r)) + pad - x,
      height: Math.max(...boxes.map((b) => b.b)) + pad - y,
    });
  }, [focusKey, size]);

  return (
    <div className="arnak-ph-map" ref={hostRef}>
      {size && (
        <PanZoomStage
          key={`${size.w}x${size.h}`}
          ref={mapRef}
          className="arnak-ph-map-stage"
          contentWidth={size.w}
          contentHeight={size.h}
          focusRect={focusRect}
          maxScale={1.7}
        >
          <ArnakBoard {...board} />
        </PanZoomStage>
      )}
    </div>
  );
};

// ---------------------------------------------------------------- The phone table

type PhoneTab = 'map' | 'market' | 'research' | 'camp';

export interface ArnakPhoneTableProps {
  /** The table is on a TV: this phone shows the hand and camp, and the board opens when a move needs it. */
  handheld?: boolean;
  state: ArnakState;
  /** The seat of this phone, or null for somebody who only watches. */
  me: number | null;
  /** The seat that is called "You": nobody's when the phone goes round. */
  you: number | null;
  canAct: boolean;
  targets: BoardTargets;
  handlers: BoardHandlers;
  rowBefore: (string | null)[];
  latestSite: number | null;
  /** Something covers the table. */
  hold: boolean;
  line: NowLineProps;
  tip: React.ReactNode;
  menu: React.ReactNode;
  act: (a: ArnakAction) => void;
  onPass: () => void;
  onCard: (uid: string) => void;
  onTopCard: () => void;
  onCamp: (idx: number) => void;
  onInspectCard: (id: string) => void;
  waveClass: (wave: string, motion?: 'slide' | 'deal' | 'drop') => string;
}

export const ArnakPhoneTable: React.FC<ArnakPhoneTableProps> = ({
  handheld, state, me: seat, you, canAct, targets, handlers, rowBefore, latestSite, hold, line, tip, menu, act, onPass, onCard, onTopCard, onCamp, onInspectCard, waveClass,
}) => {
  const [tab, setTab] = useState<PhoneTab>(handheld && seat !== null ? 'camp' : 'map');
  const panelRef = useRef<HTMLDivElement>(null);
  const me = seat === null ? null : state.players[seat];
  const pend = canAct ? state.pending : null;
  const place = choicePlace(pend);

  // A choice opens the tab it is made in. After a move the board stays open, so that the player sees what came
  // of it; with a TV the hand comes back when the turn is over.
  useEffect(() => {
    if (place) setTab(place);
  }, [place]);
  const wasActing = useRef(false);
  useEffect(() => {
    if (handheld && wasActing.current && !canAct) setTab('camp');
    wasActing.current = canAct;
  }, [handheld, canAct]);

  // The pictures of the cards to buy are there before their tab is opened.
  const { cardRow } = state.board;
  const row = cardRow.join();
  useEffect(() => {
    for (const id of cardRow) if (id) new Image().src = cardImageUrl(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [row]);

  // The track climbs from the bottom: open it at what the player can reach, or at their own markers.
  useEffect(() => {
    const panel = panelRef.current;
    if (panel) panel.scrollTop = 0;
    if (tab !== 'research' || !panel) return;
    const reach = [...panel.querySelectorAll('.arnak-track-cell.target')];
    const lowest = reach.pop() ?? panel.querySelector(`[data-space='${me?.book}'], .start-row`);
    if (!lowest) return;
    // Beside a TV the track is still sliding in, so it is measured from its own top.
    const track = panel.querySelector<HTMLElement>('.arnak-research-panel')!;
    const start = track.getBoundingClientRect().top - track.offsetTop;
    const low = lowest.getBoundingClientRect();
    const { top } = (reach[0] ?? lowest).getBoundingClientRect();
    // Both markers can be far apart: then the lower one has to do.
    const from = low.bottom - top > panel.clientHeight ? low.top : top;
    panel.scrollTop = (from + low.bottom - panel.clientHeight) / 2 - start;
    // Only when the player opens the tab: later moves must not scroll it under their finger.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);

  const mapSites = [
    ...new Set([
      ...(targets.spaces ?? []).map((s) => s.site),
      ...(targets.archaeologists ?? []).map((s) => s.site),
      ...(targets.discover ?? []),
      ...(targets.sites ?? []),
      ...(targets.guardians ?? []),
    ]),
  ].sort((a, b) => a - b);
  // Without a TV the hand is in sight on every tab, so the dot is only about the camp.
  const campTab = { id: 'camp' as const, label: handheld ? 'Hand' : 'Camp', dot: canAct && !pend && (handheld ? hasFreeAction : campHelps)(state, seat!) };
  const boardTabs: { id: PhoneTab; label: string; dot: boolean }[] = [
    { id: 'map', label: 'Map', dot: mapSites.length > 0 },
    { id: 'market', label: 'Cards', dot: Boolean(targets.rowSlots?.length) },
    { id: 'research', label: 'Research', dot: Boolean(targets.research?.length || targets.temple?.length) },
  ];
  const tabs = !me ? boardTabs : handheld ? [campTab, ...boardTabs] : [...boardTabs, campTab];
  const freshActions = useFreshScreen(`${state.turn.player}-${state.turn.mainDone}-${Boolean(state.pending)}`, 600);
  const price = (id: string) => (canAct ? priceNow(state, id) : cardPrice(id, 0));

  const hand = me && (
    <div className={`arnak-ph-hand ${waveClass('player', 'slide')}`} aria-label="Your hand">
      {me.hand.map((c) => {
        const helps = canAct && !pend && !canPlayCard(state, seat!, c.uid) && !whyCardDoesNothing(state, seat!, c.uid);
        return (
          <button key={c.uid} type="button" className={helps ? 'playable' : ''} aria-label={cardDef(c.id).name} onClick={() => onCard(c.uid)}>
            <img src={cardImageUrl(c.id, me.color)} alt="" draggable={false} />
          </button>
        );
      })}
      {me.hand.length === 0 && <p className="arnak-muted">No cards left in your hand. You draw new ones when the next round starts.</p>}
    </div>
  );

  return (
    <>
      <header className="arnak-ph-bar">
        <div className="arnak-ph-round" role="img" aria-label={`Round ${state.round} of 5`}>
          {Math.min(state.round, 5)}
          <small>/5</small>
        </div>
        <div className="arnak-ph-rivals">
          {state.players.map((p, i) =>
            i === seat ? null : (
              <button
                key={p.id}
                type="button"
                className={`arnak-ph-chip${i === state.turn.player && !state.rivalTurn && !state.gameOver ? ' active' : ''}${p.passed ? ' passed' : ''}`}
                style={{ ['--c' as string]: PLAYER_COLOR_HEX[p.color] }}
                data-glide-spot={`camp-${i}`}
                onClick={() => onCamp(i)}
                aria-label={`${p.name}: ${plural(scorePlayer(p, state).total, 'point')}, ${plural(p.hand.length, 'card')} in hand${p.passed ? ', passed' : ''}`}
              >
                <span>{p.name}</span>
                <b>{scorePlayer(p, state).total}</b>
                {p.passed ? (
                  <i>✓</i>
                ) : (
                  <i>
                    <img src={CARD_BACK_URL} alt="" />
                    {p.hand.length}
                  </i>
                )}
              </button>
            )
          )}
          {state.rival && (
            <button
              type="button"
              className={`arnak-ph-chip${state.rivalTurn ? ' active' : ''}`}
              style={{ ['--c' as string]: '#9aa3ad' }}
              data-glide-spot="camp--1"
              onClick={() => onCamp(-1)}
              aria-label={`The rival: ${plural(scoreRival(state)?.total ?? 0, 'point')}`}
            >
              <span>Rival</span>
              <b>{scoreRival(state)?.total ?? 0}</b>
            </button>
          )}
        </div>
        {menu}
      </header>

      <NowLine
        {...line}
        short
        noSkip={place !== null && tab !== place}
        extra={
          place &&
          tab !== place && (
            <button type="button" className="arnak-btn emerald" onClick={() => setTab(place)}>
              {tabs.find((t) => t.id === place)?.label}
            </button>
          )
        }
      />

      <nav className="arnak-ph-tabs" role="tablist" aria-label="Parts of the table">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            className={`${tab === t.id ? 'on' : ''}${place === t.id ? ' wanted' : ''}`}
            onClick={() => setTab(t.id)}
          >
            {t.label}
            {t.id === 'camp' && me && <small>{scorePlayer(me, state).total}</small>}
            {t.dot && <i role="img" aria-label="Something to do here" />}
          </button>
        ))}
      </nav>

      <main className={`arnak-ph-stage is-${tab}`} ref={panelRef}>
        {tip}
        {tab === 'map' && (
          <PhoneSiteMap
            state={state}
            targets={targets}
            handlers={handlers}
            latestSite={latestSite}
            hold={hold}
            setupClassName={waveClass('board', 'slide')}
            focusSites={place === 'map' ? mapSites : null}
          />
        )}
        {tab === 'market' && (
          <>
            {pend?.type === 'buy' && pend.topCard && (
              <button type="button" className="arnak-row arnak-topcard" onClick={onTopCard}>
                <img src={cardImageUrl(pend.topCard)} alt="" />
                <span>
                  <strong>Top of the deck: {cardDef(pend.topCard).name}</strong>
                  <br />
                  <Cost bag={price(pend.topCard)} />
                </span>
              </button>
            )}
            <ArnakMarketRow
              state={state}
              rowBefore={rowBefore}
              you={you}
              targets={targets}
              handlers={handlers}
              hold={hold}
              setupClassName={waveClass('market', 'slide')}
              priceLabel={(id) => (
                <span className="arnak-ph-price">
                  <Cost bag={price(id)} />
                  <em aria-label={plural(cardDef(id).points, 'point')}>{cardDef(id).points}</em>
                </span>
              )}
            />
          </>
        )}
        {tab === 'research' && <ArnakResearchTrack state={state} targets={targets} handlers={handlers} hold={hold} />}
        {tab === 'camp' && me && (
          <>
            {handheld && hand}
            <CampView state={state} player={me} idx={seat!} act={{ canAct, run: act }} onInspectCard={onInspectCard} />
            <section className="arnak-camp">
              <div className="arnak-field-label">Assistants to win</div>
              <AssistantOffer state={state} />
              <button type="button" className="arnak-btn ghost" onClick={handlers.onPiles}>
                <Layers size={16} /> Cards and decks
              </button>
            </section>
          </>
        )}
      </main>

      {me && (
        <div className="arnak-ph-actions" {...freshActions}>
          <ResStrip state={state} player={me} idx={seat!} />
          {!state.gameOver &&
            (canAct && !pend ? (
              state.turn.mainDone ? (
                <button type="button" className="arnak-btn emerald" onClick={() => act({ t: 'endTurn' })}>
                  End Turn
                </button>
              ) : (
                <button type="button" className="arnak-btn ghost" onClick={onPass}>
                  Pass
                </button>
              )
            ) : (
              <button type="button" className="arnak-btn ghost" disabled>
                {pend ? 'Choose' : me.passed ? 'Passed' : 'Wait'}
              </button>
            ))}
        </div>
      )}

      {!handheld && hand}
    </>
  );
};
