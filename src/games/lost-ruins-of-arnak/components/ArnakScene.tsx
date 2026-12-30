import React from 'react';
import { CombatCutsceneModal } from '../../../hub/CombatCutsceneShell';
import { ARNAK_DELUXE_ASSETS } from '../arnakCutoutAssets';
import { PLAYER_COLOR_HEX, guardianUrl, idolUrl, researchTokenUrl, siteTileUrl, templeTileUrl } from '../assets';
import { guardianDef } from '../engine/core';
import { sceneText } from '../story';
import type { ArnakCutsceneEvent, ArnakState } from '../types';
import { TempleArt } from './ArnakBoard';

const KICKER: Record<ArnakCutsceneEvent['kind'], string> = {
  discover: 'A new site',
  guardian_awaken: 'A new site',
  guardian_defeat: 'Guardian overcome',
  temple: 'Temple tile',
  lost_temple: 'Top of the track',
};

const Piece: React.FC<{ src: string; label: string; className?: string }> = ({ src, label, className }) => (
  <figure className={className}>
    <img src={src} alt="" draggable={false} />
    <figcaption>{label}</figcaption>
  </figure>
);

const isFind = (e: ArnakCutsceneEvent) => e.kind === 'discover' || e.kind === 'guardian_awaken';

/** How long it stays if nobody taps. The pieces of a find come one after the other, and there is more to read. */
export const sceneMs = (e: ArnakCutsceneEvent): number => (isFind(e) ? 8500 : e.kind === 'lost_temple' ? 6500 : 4500);

/** The moments that change the island, on every screen: who did it, what it brought and what it means. */
export const ArnakScene: React.FC<{
  state: ArnakState;
  event: ArnakCutsceneEvent;
  me: number | null;
  /** Put aside for a look at the board. */
  peek: boolean;
  onPeek: (peek: boolean) => void;
  onDisable: () => void;
  onClose: () => void;
}> = ({ state, event: e, me, peek, onPeek, onDisable, onClose }) => {
  const { title, text } = sceneText(state, e, me);
  const color = state.players[e.player]?.color;
  const found = isFind(e);
  return (
    <CombatCutsceneModal
      className="arnak-scene-modal"
      kicker={KICKER[e.kind]}
      title={title}
      subtitle={text}
      accentColor={color ? PLAYER_COLOR_HEX[color] : '#9aa3ad'}
      peekBoard={peek}
      onTogglePeek={() => onPeek(!peek)}
      onDisableCutscenes={onDisable}
      onClose={onClose}
      autoCloseMs={sceneMs(e)}
    >
      <div className="arnak-scene">
        {color && e.kind !== 'lost_temple' && <Piece className="is-who" src={ARNAK_DELUXE_ASSETS.archaeologists[color]} label={e.player === me ? 'You' : state.players[e.player].name} />}
        {e.tile && <Piece className="is-site" src={siteTileUrl(e.tile)} label="The site" />}
        {found && (e.idols ?? []).map((idol, i) => <Piece key={i} className="is-idol" src={idolUrl(idol)} label="Idol" />)}
        {e.guardianId && <Piece className="is-guardian" src={guardianUrl(e.guardianId)} label={guardianDef(e.guardianId).name} />}
        {e.kind === 'temple' && e.templePoints && <Piece className="is-tile" src={templeTileUrl(e.templePoints)} label={`${e.templePoints} points`} />}
        {e.kind === 'lost_temple' && (
          <div className="arnak-scene-temple">
            <TempleArt side={state.boardSide ?? 'bird'} />
            {color && <img src={researchTokenUrl(color, 'glass')} alt="" />}
          </div>
        )}
      </div>
    </CombatCutsceneModal>
  );
};
