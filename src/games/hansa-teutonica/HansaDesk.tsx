import React from 'react';
import { Network } from 'lucide-react';
import { HANSA_ASSETS } from './assets';
import { ABILITY_META, ALL_ABILITY_TRACKS, BONUS_MARKER_META, PRIVILEGE_META, PRIVILEGIUM_TRACK_VALUES, skillValue } from './data';
import { pieceImage } from './HansaBoard';
import { piecesWord, plural, points, standing, usableMarkers } from './tell';
import type { AbilityTrack, BonusMarker, HansaPlayer, HansaState } from './types';

/** How far a skill is. A step that is done has given its piece away. */
export const SkillSteps: React.FC<{ track: AbilityTrack; level: number }> = ({ track, level }) => (
  <ol className="ht-steps" aria-label={`${ABILITY_META[track].name}: ${skillValue(track, level)}`}>
    {Array.from({ length: ABILITY_META[track].maxSteps + 1 }, (_, i) => {
      const color = track === 'privilegium' ? PRIVILEGE_META[PRIVILEGIUM_TRACK_VALUES[i]] : null;
      return (
        <li key={i} data-on={i === level || undefined} data-done={i < level || undefined} style={color ? { background: color.fill } : undefined} title={skillValue(track, i)}>
          {color ? '' : skillValue(track, i)}
        </li>
      );
    })}
  </ol>
);

interface HansaDeskProps {
  state: HansaState;
  player: HansaPlayer;
  /** With a sentence about everything. */
  long?: boolean;
  /** Markers can be used now. */
  onUse?: (marker: BonusMarker) => void;
  networkShown: boolean;
  onNetwork: () => void;
}

/** What a player has: pieces, skills and markers. */
export const HansaDesk: React.FC<HansaDeskProps> = ({ state, player, long = false, onUse, networkShown, onNetwork }) => {
  const { rules, offices, bring } = standing(state, player.id);
  const pieces = (cubes: number, discs: number) => (
    <span className="ht-pieces" aria-label={piecesWord(cubes, discs) || 'none'}>
      <img src={pieceImage('trader', player.colorId)} alt="" />{cubes} <img src={pieceImage('merchant', player.colorId)} alt="" />{discs}
    </span>
  );
  const markers = (
    <section>
      <h3>{player.bonusMarkers.length ? `Markers: ${player.bonusMarkers.length}` : 'No markers yet'}</h3>
      {player.bonusMarkers.length === 0 && long && <p>They lie beside some roads. Whoever claims the road takes the marker.</p>}
      <ul className="ht-markers">
        {[...player.bonusMarkers].sort((a, b) => Number(a.used) - Number(b.used)).map((marker) => {
          const { title, text } = BONUS_MARKER_META[marker.kind];
          return (
            <li key={marker.id} data-used={marker.used || undefined} title={long ? undefined : text}>
              <img src={marker.gold ? HANSA_ASSETS.tokens.bonusGold : HANSA_ASSETS.tokens.bonusNormal} alt="" />
              <p><b>{title}</b>{marker.used ? <small>Used. It still counts at the end.</small> : (long || marker.kind === 'extra-post') && <small>{text}</small>}</p>
              {onUse && !marker.used && marker.kind !== 'extra-post' && <button type="button" onClick={() => onUse(marker)} aria-label={`Use the marker “${title}”`}>Use</button>}
            </li>
          );
        })}
      </ul>
    </section>
  );
  /** Whoever has something to use looks for it here. */
  const markersFirst = usableMarkers(player).length > 0;
  return (
    <div className="ht-desk" data-long={long || undefined}>
      {markersFirst && markers}
      <dl>
        <div><dt>Ready to place</dt><dd>{pieces(player.supplyTraders, player.supplyMerchants)}</dd></div>
        <div><dt>In stock</dt><dd>{pieces(player.stockTraders, player.stockMerchants)}{long && <small>Income brings them back.</small>}</dd></div>
        {long && <div><dt>Rules</dt><dd>{rules} {rules === 1 ? 'city' : 'cities'} <small>2 points each at the end</small></dd></div>}
        <div className={long ? undefined : 'is-wide'}>
          <dt>Connected</dt>
          <dd>
            {plural(offices, 'office')} <small>{points(bring)} at the end</small>
            {offices > 1 && <button type="button" aria-pressed={networkShown} onClick={onNetwork}><Network size={16} aria-hidden="true" /> {networkShown ? 'Hide' : 'Show'}</button>}
          </dd>
        </div>
      </dl>

      <ul className="ht-skills">
        {ALL_ABILITY_TRACKS.map((track) => {
          const { name, what, cityName } = ABILITY_META[track];
          return (
            <li key={track} title={`${what} Learn it in ${cityName}.`}>
              <img src={HANSA_ASSETS.trackIcon(track)} alt="" />
              <b>{name}</b>
              <SkillSteps track={track} level={player.desk[track]} />
              {long && <p>{what} Learn it in {cityName}.</p>}
            </li>
          );
        })}
      </ul>
      {!markersFirst && markers}
    </div>
  );
};
