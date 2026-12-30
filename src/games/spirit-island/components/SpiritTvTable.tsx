import React, { useRef, useState } from 'react';
import { Bird, Check, Layers, Maximize, Smartphone, Turtle, WifiOff, X } from 'lucide-react';
import { JackboxJoinCard } from '../../../hub/JackboxJoinCard';
import { useGlide } from '../../../hub/useGlide';
import { cardAtTable, ROMAN, tableBadges, terrorGoal } from '../tableRules';
import { getMaxCardPlays, getPlayerElements } from '../engine/coreOps';
import { ALL_POWERS, FEAR_CARDS } from '../engine/powers';
import { SPIRITS } from '../engine/spirits';
import type { ElementType, GameState, InvaderCard, PlayerState } from '../engine/types';
import { SPIRIT_ISLAND_DELUXE_ASSETS } from '../spiritIslandCutoutAssets';
import { logWords } from '../logWords';
import { fearText, openFearCard, openPowerCard, stepNow } from '../tableTalk';
import { seatStatus, tvPrompt } from '../tvStatus';
import { invaderCardThumb, workshopCardArt } from '../workshopArt';
import { ElementIcon } from './ElementIcon';
import { PowerCardView } from './PowerCardView';
import { SpiritPortrait } from './SpiritPortrait';
import { invaderStepOf, phaseDisplayName } from './SteamFlowBar';
import { TableDialog } from './TableDialog';
import './spiritTv.css';

const TOK = SPIRIT_ISLAND_DELUXE_ASSETS.tokens;

export function toggleFullScreen() {
  if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
  else void document.documentElement.requestFullscreen?.().catch(() => {});
}

interface SpiritTvTableProps {
  state: GameState;
  roomId: string;
  connected: boolean;
  /** Everybody waits for this player, whose phone is gone. */
  heldBy: PlayerState | null;
  menu: React.ReactNode;
  toast: React.ReactNode;
  board: React.ReactNode;
  /** Details of a land someone pressed on the TV itself. */
  drawer: React.ReactNode;
  showJoin: boolean;
  onShowJoin: (open: boolean) => void;
}

/** The shared screen: island, Invaders and every Spirit. Nothing here changes the game; the phones do. */
export function SpiritTvTable({ state, roomId, connected, heldBy, menu, toast, board, drawer, showJoin, onShowJoin }: SpiritTvTableProps) {
  const prompt = heldBy
    ? { player: heldBy, title: `Waiting for ${heldBy.name}`, text: `${heldBy.name}’s phone is asleep or offline. Somebody else can tap “Choose for ${heldBy.name}” on their own phone.` }
    : tvPrompt(state);
  const now = stepNow(state);
  const step = now && invaderStepOf(state, now);
  const events = state.log.filter(entry => !/^(---|===)/.test(entry.message)).slice(0, 4);
  const track = useRef<HTMLDivElement>(null);
  useGlide(track, `${state.seed}`);
  const [canFill] = useState(() => typeof document !== 'undefined' && Boolean(document.fullscreenEnabled));

  return <div className="si-tv">
    <header className="si-tv-top">
      {menu}
      <div className="si-tv-phase"><small>Turn {state.turn}</small><b>{phaseDisplayName(state)}</b>{step && <small>Step {step.step} of {step.total}</small>}</div>
      <div className="si-tv-prompt" role="status" aria-live="polite" style={{ '--spirit-color': prompt.player?.color ?? '#e6b85c' } as React.CSSProperties}>
        {prompt.player && <SpiritPortrait id={prompt.player.spiritId} />}
        <div><strong>{prompt.title}</strong><span>{prompt.text}</span></div>
      </div>
      {!connected && <span className="si-tv-offline"><WifiOff size={20} />Reconnecting</span>}
      <button type="button" className="si-tv-room" onClick={() => onShowJoin(true)} aria-label={`Room ${roomId}. Show the join code.`}>
        <Smartphone size={20} /><b>{roomId}</b>
      </button>
      {canFill && <button type="button" className="si-tv-room" onClick={toggleFullScreen} aria-label="Full screen"><Maximize size={20} /></button>}
    </header>

    <aside className="si-tv-side" aria-label="Invaders, Fear and Blight">
      <div className="si-tv-invaders" ref={track}>
        {state.immigrationSlot && <TvInvader label="Extra Build" card={state.immigrationCard ?? null} now={now === 'immigration'} />}
        <TvInvader label="Ravage" card={state.ravageCard} now={now === 'ravage'} />
        <TvInvader label="Build" card={state.buildCard} now={now === 'build'} />
        <TvInvader label="Explore" card={state.exploreCard} stage={state.invaderDeck[0]?.stage} now={now === 'explore'} />
      </div>
      <dl className="si-tv-stats">
        <div data-bad={state.isBlightedIsland || state.blightPool <= 2}><dt><img src={TOK.blight} alt="" />Blight left</dt><dd>{state.blightPool}</dd></div>
        <div><dt><img src={TOK.fear} alt="" />Fear</dt><dd>{Math.max(0, state.fearPoolMax - state.fearPool)}/{state.fearPoolMax}</dd></div>
        <div data-new={state.earnedFearCards.length > 0}><dt>Fear cards</dt><dd>{state.earnedFearCards.length}</dd></div>
        <div><dt>Terror</dt><dd>{ROMAN[state.terrorLevel]}</dd></div>
        {tableBadges(state).map(badge => <div key={badge.name} title={badge.title}><dt>{badge.name}</dt><dd>{badge.value}</dd></div>)}
      </dl>
      <p className="si-tv-goal">{terrorGoal(state)}</p>
      <ol className="si-tv-log" aria-label="Latest events">{events.map((entry, i) => <li key={`${entry.id}_${i}`}>{logWords(entry.message)}</li>)}</ol>
    </aside>

    <main id="si-table-island" className="si-tv-map" aria-label="Spirit Island tabletop">
      {board}
      {toast}
      <TvCard state={state} />
      {drawer}
    </main>

    <footer className="si-tv-seats" aria-label="Spirits">
      {state.players.map(player => <TvSeat key={player.id} state={state} player={player} />)}
    </footer>

    {showJoin && <TableDialog label="Join from a phone" maxWidth={720} onDismiss={() => onShowJoin(false)}>
      <div className="si-rules-heading">
        <h2 className="modal-title">Join from a phone</h2>
        <button type="button" className="btn btn-ghost" aria-label="Close join code" onClick={() => onShowJoin(false)}><X size={17} /></button>
      </div>
      <JackboxJoinCard gameType="spirit-island" roomId={roomId} title="Your phone, your spirit"
        subtitle="Scan to take your seat again, or to follow the game on your phone." />
    </TableDialog>}
  </div>;
}

/** The card that everybody talks about right now, for as long as its choices are open. */
function TvCard({ state }: { state: GameState }) {
  const power = openPowerCard(state);
  if (power) return <div className="si-tv-card" key={power}><PowerCardView card={cardAtTable(state, ALL_POWERS[power])} /></div>;
  const fear = openFearCard(state);
  const card = fear && FEAR_CARDS[fear];
  return card ? <div className="si-tv-card is-fear" key={fear}>
    <img src={workshopCardArt(card.name) ?? card.imageUrl} alt={`Fear card: ${card.name}`} />
    <p><b>Terror Level {ROMAN[state.terrorLevel]}</b> {fearText(card.id, state.terrorLevel)}</p>
  </div> : null;
}

function TvInvader({ label, card, stage, now }: { label: string; card: InvaderCard | null; stage?: InvaderCard['stage']; now: boolean }) {
  const art = invaderCardThumb(card, stage);
  return <div className="si-tv-inv" data-now={now}>
    {art ? <img src={art} alt="" data-glide={card?.id} /> : <i />}
    <small>{label}</small>
    <b>{card ? card.label : stage ? 'Hidden' : 'None'}</b>
  </div>;
}

function TvSeat({ state, player }: { state: GameState; player: PlayerState }) {
  const spirit = SPIRITS[player.spiritId];
  const status = seatStatus(state, player);
  const elements = getPlayerElements(player);
  const shown = (Object.keys(elements) as ElementType[]).filter(el => elements[el] > 0);
  return <section className="si-tv-seat" data-tone={status.tone} style={{ '--spirit-color': player.color } as React.CSSProperties} aria-label={`${player.name}, ${spirit.name}`}>
    <SpiritPortrait id={player.spiritId} />
    <div className="si-tv-seat-main">
      <div className="si-tv-seat-name"><strong>{player.name}</strong><small>{spirit.name}</small></div>
      <div className="si-tv-seat-row">
        <em>{status.tone === 'ready' && <Check size={16} />}{status.text}</em>
        <span aria-label={`${player.energy} Energy`}><img src={TOK.energy} alt="" />{player.energy}</span>
        <span aria-label={`${player.played.length} of ${getMaxCardPlays(player)} card plays used`}><Layers size={16} />{player.played.length}/{getMaxCardPlays(player)}</span>
        {shown.map(el => <span key={el}><ElementIcon element={el} size={20} />{elements[el]}</span>)}
      </div>
      <ul>{player.played.filter(id => ALL_POWERS[id]).map(id => {
        const card = cardAtTable(state, ALL_POWERS[id]);
        const done = player.resolvedPowers.includes(id);
        return <li key={id} data-speed={card.speed} data-done={done}>
          {done ? <Check size={15} aria-label="Used" /> : card.speed === 'fast' ? <Bird size={15} aria-label="Fast" /> : <Turtle size={15} aria-label="Slow" />}{card.name}
        </li>;
      })}</ul>
    </div>
  </section>;
}
