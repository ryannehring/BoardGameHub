import type { ReactNode } from 'react';
import { Castle, CircleDot, Shield, Swords, X } from 'lucide-react';
import { dahanLossFrom, getEffectiveDefend, invaderHealth, isSacredSite, ravageAttack } from '../engine/coreOps';
import type { GameState, LandState } from '../engine/types';
import { SPIRIT_ISLAND_DELUXE_ASSETS } from '../spiritIslandCutoutAssets';
import { landEffects, landName, shortLandName } from '../tableRules';
import { logWords } from '../logWords';
import { TERRAIN_META } from './ElementIcon';
import { marksFor } from './IslandMap';
import './drawers.css';

const TOK = SPIRIT_ISLAND_DELUXE_ASSETS.tokens;

export const landTitle = (land: LandState): string =>
  land.isOcean ? landName(land.id) : `Land ${shortLandName(land.id)}, ${TERRAIN_META[land.terrain].label}`;

/** What stands in a land and what the Invaders do there next. */
export function LandFacts({ state, land }: { state: GameState; land: LandState }) {
  const next = marksFor(state, land).map(({ kind }) => kind);
  const defend = getEffectiveDefend(state, land);
  const attack = ravageAttack(state, land);
  const damage = Math.max(0, attack - defend);
  const fighting = land.dahanStrikeSimultaneous ? land.dahan : land.dahan - dahanLossFrom(land, damage).lost;
  const presences = state.players.filter(player => (land.presence[player.id] ?? 0) > 0);
  return <div className="si-land-facts">
    <ul>
      <li>{land.isOcean ? 'Coastal Wetland for Powers' : land.isCoastal ? 'Coastal' : 'Inland'}</li>
      {state.innerLandIds?.includes(land.id) && <li>Inner land</li>}
      <li><img src={TOK.dahan} alt="" />{land.dahan} Dahan</li>
      <li><img src={TOK.blight} alt="" />{land.blight} Blight</li>
      {defend > 0 && <li><Shield size={14} />Defend {defend}</li>}
      {(land.wilds ?? 0) > 0 && <li>{land.wilds} Wilds</li>}
      {(land.disease ?? 0) > 0 && <li>{land.disease} Disease</li>}
      {(land.beasts ?? 0) > 0 && <li>{land.beasts} Beasts</li>}
      {landEffects(land).map(effect => <li key={effect}>{effect}</li>)}
    </ul>
    {next.includes('ravage') && <p className="is-attack"><Swords size={15} /> <b>They attack here:</b> {attack} damage{defend ? `, minus ${defend} Defend` : ''}.{' '}
      {damage >= 2 && !land.preventBlight ? 'That adds Blight.' : 'Too little to add Blight.'}
      {fighting > 0 && ` Then ${fighting === 1 ? '1 Dahan hits' : `${fighting} Dahan hit`} back with ${2 * fighting} damage.`}</p>}
    {next.includes('build') && <p className="is-build"><Castle size={15} /> They build here next.</p>}
    {next.includes('blocked') && <p className="is-build"><Castle size={15} /> Disease stops the next Build here.</p>}
    <h4>Invaders</h4>
    {land.invaders.length ? <ul>{land.invaders.map(unit => {
      const health = invaderHealth(state, unit);
      return <li key={unit.id}><img src={TOK[unit.type]} alt="" />{unit.type[0].toUpperCase() + unit.type.slice(1)}, {health - unit.damage} of {health} health{unit.strife ? `, ${unit.strife} Strife` : ''}</li>;
    })}</ul> : <p>None here.</p>}
    <h4>Presence</h4>
    {presences.length ? <ul>{presences.map(player =>
      <li key={player.id}><CircleDot size={14} color={player.color} />{player.name}: {land.presence[player.id]}{isSacredSite(player, land) ? ', a Sacred Site' : ''}</li>)}</ul> : <p>None here.</p>}
    <p className="is-near"><b>Next to it:</b> {land.adjacentLandIds.map(shortLandName).join(', ') || 'nothing while no Presence is on this board'}</p>
  </div>;
}

export function LogList({ state }: { state: GameState }) {
  return <ol className="si-log">{state.log.slice(0, 80).map((entry, i) => <li key={`${entry.id}_${i}`}><b>Turn {entry.turn}</b> {logWords(entry.message)}</li>)}</ol>;
}

function Drawer({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return <div className="si-floating-drawer" role="dialog" aria-modal="false" aria-label={title}>
    <header><h3>{title}</h3><button type="button" aria-label={`Close ${title}`} onClick={onClose}><X size={18} /></button></header>
    {children}
  </div>;
}

export function LandDrawer({ state, onClose }: { state: GameState; onClose: () => void }) {
  const land = state.selectedLandId ? state.lands[state.selectedLandId] : null;
  return <Drawer title={land ? landTitle(land) : 'About a land'} onClose={onClose}>
    {land ? <LandFacts state={state} land={land} /> : <p>Click a land on the island to see what stands there and what will happen to it.</p>}
  </Drawer>;
}

export function LogDrawer({ state, onClose }: { state: GameState; onClose: () => void }) {
  return <Drawer title="What has happened" onClose={onClose}><LogList state={state} /></Drawer>;
}
