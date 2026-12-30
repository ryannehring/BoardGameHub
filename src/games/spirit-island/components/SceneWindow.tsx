import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Eye, Shield, Swords, X } from 'lucide-react';
import { AutoCloseSwitch, useAutoCloseCutscene, useCutsceneAutoClose } from '../../../hub/autoCloseCutscenes';
import { BLIGHT_CARDS, FEAR_CARDS } from '../engine/powers';
import type { GameState } from '../engine/types';
import { SPIRIT_ISLAND_DELUXE_ASSETS } from '../spiritIslandCutoutAssets';
import { landStory, scenePages, total, type Fight, type FightLand, type Scene } from '../story';
import { ROMAN, shortLandName } from '../tableRules';
import { blightText, fearText } from '../tableTalk';
import { workshopCardArt } from '../workshopArt';
import { TERRAIN_META } from './ElementIcon';
import { SpiritPortrait } from './SpiritPortrait';
import { LANDS_PER_PAGE, type ScreenKind } from './useScenes';
import './scenes.css';

const TOK = SPIRIT_ISLAND_DELUXE_ASSETS.tokens;

interface SceneWindowProps {
  scene: Scene;
  /** Changes with every scene. */
  id: string;
  state: GameState;
  /** The seat of whoever sits in front of this screen, or null when several people look at it. */
  seat: string | null;
  screen: ScreenKind;
  peeking: boolean;
  onPeek: () => void;
  onTurnOff: () => void;
  onClose: () => void;
}

/** A fight, the Blight card or a Fear card, in the middle of the screen for as long as it takes to read. */
export function SceneWindow({ scene, id, state, seat, screen, peeking, onPeek, onTurnOff, onClose }: SceneWindowProps) {
  const [turned, setTurned] = useState({ id, page: 0 });
  /** No more of these scenes: the first tap only says so. */
  const [sure, setSure] = useState('');
  const page = turned.id === id ? turned.page : 0;
  const autoClose = useCutsceneAutoClose();
  const pages = scenePages(scene, LANDS_PER_PAGE[screen]);
  const { lands, ms } = pages[page];
  const card = scene.kind === 'blight' ? BLIGHT_CARDS[scene.cardId] : scene.kind === 'fear' ? FEAR_CARDS[scene.cardId] : null;
  const title = scene.kind !== 'fight' ? card?.name ?? '' : seat && scene.playerId === seat ? `You use ${scene.power}` : scene.title;
  const key = `${id}.${page}`;
  const last = page + 1 === pages.length;
  const next = () => (last ? onClose() : setTurned({ id, page: page + 1 }));
  useAutoCloseCutscene(peeking || sure === key ? null : key, next, ms);
  const keys = useRef<Record<string, () => void>>({});
  const onward = peeking ? onClose : next;
  keys.current = { p: onPeek, P: onPeek, Escape: peeking ? onPeek : onClose, Enter: onward, ' ': onward };
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const run = event.ctrlKey || event.metaKey || event.altKey || event.repeat ? undefined : keys.current[event.key];
      if (!run) return;
      event.preventDefault();
      event.stopPropagation();
      run();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);

  if (peeking) return <div className="si-clash-peek-bar" role="status">
    <span className="si-clash-peek-label"><Swords size={14} /><strong>{title}</strong></span>
    <button type="button" className="si-clash-btn is-primary" onClick={onPeek}><Eye size={13} /> Return to Cutscene <kbd className="si-kbd">P</kbd></button>
    <button type="button" className="si-clash-btn" onClick={onClose}>Continue <kbd className="si-kbd">Enter</kbd></button>
  </div>;

  const tv = screen === 'tv';
  return <div className="si-scene-back" role="dialog" aria-modal="true" aria-label={title} data-screen={screen}>
    <section className="si-scene" key={key} data-kind={scene.kind} data-cause={scene.kind === 'fight' ? scene.cause : undefined}>
      {!tv && <button type="button" className="si-scene-x" onClick={onClose} aria-label="Close"><X size={20} /></button>}
      {scene.kind === 'fight' ? <>
        <FightHead fight={scene} title={title} state={state} page={page} pages={pages.length} />
        <div className="si-scene-lands" data-n={lands.length}>{lands.map(land => <SceneLand key={land.id} land={land} state={state} seat={seat} />)}</div>
      </> : <div className="si-scene-card">
        <img src={workshopCardArt(title) ?? card?.imageUrl} alt="" />
        <div>
          {scene.kind === 'blight' ? <>
            <small>The first Blight is used up</small>
            <h2>The island is blighted</h2>
            <p><b>{title}.</b> {blightText(scene.cardId)}</p>
            <p className="is-bad"><img src={TOK.blight} alt="" />There are {scene.pool} new Blight. When they are gone, the island is lost.</p>
          </> : <>
            <small><img src={TOK.fear} alt="" />Fear card · Terror Level {ROMAN[scene.level]}</small>
            <h2>{title}</h2>
            <p>{fearText(scene.cardId, scene.level)}</p>
          </>}
        </div>
      </div>}
      {(!tv || !autoClose) && <footer>
        {screen === 'laptop' && <button type="button" className="si-scene-link" onClick={() => { if (sure !== key) return setSure(key); onTurnOff(); onClose(); }}>
          {sure === key ? 'Tap again for no more of these scenes. The menu brings them back.' : 'Turn these scenes off'}
        </button>}
        <AutoCloseSwitch sceneKey={key} ms={ms} paused={sure === key} />
        <button type="button" className="si-clash-btn is-primary" onClick={next}>{last ? 'Continue' : <>Next <ArrowRight size={15} /></>} <kbd className="si-kbd">Enter</kbd></button>
      </footer>}
    </section>
    {!tv && <button type="button" className="si-clash-btn is-accent si-scene-peek" onClick={onPeek} title="Look at the island (P)"><Eye size={13} /> Peek Board <kbd className="si-kbd">P</kbd></button>}
  </div>;
}

function FightHead({ fight, title, state, page, pages }: { fight: Fight; title: string; state: GameState; page: number; pages: number }) {
  const player = state.players.find(seat => seat.id === fight.playerId);
  return <header className="si-scene-head">
    {player ? <SpiritPortrait id={player.spiritId} /> : <img className="is-token" src={fight.cause === 'fear' ? TOK.fear : fight.cause === 'blight' ? TOK.blight : TOK.town} alt="" />}
    <div><h2>{title}</h2>{fight.text && <p>{fight.text}</p>}</div>
    {fight.fear > 0 && <span className="si-scene-fear"><img src={TOK.fear} alt="" />+{fight.fear} Fear</span>}
    {pages > 1 && <span className="si-scene-page">{page + 1} of {pages}</span>}
  </header>;
}

function SceneLand({ land, state, seat }: { land: FightLand; state: GameState; seat: string | null }) {
  const terrain = state.lands[land.id];
  const { left, lost } = land.invaders;
  // A power that hits only the Invaders is no fight with the Dahan, and Blight that spreads is no fight at all.
  const dahan = Boolean(land.attack) || land.dahan.lost > 0;
  const lines = landStory(land, seat);
  // The mark in the corner must not tell the end before the last line does.
  return <article className="si-scene-land" data-bad={land.blight > 0 || undefined} style={{ '--lines': lines.length } as React.CSSProperties}>
    <header>
      <b><i style={{ background: TERRAIN_META[terrain.terrain].fill }} />{shortLandName(land.id)}</b>
      <span>{terrain.isOcean ? 'Ocean' : TERRAIN_META[terrain.terrain].label}</span>
      {land.blight > 0 && <em className="is-bad"><img src={TOK.blight} alt="" />+{land.blight} Blight</em>}
      {land.attack && !land.blight && !land.dahan.lost && <em className="is-good"><Shield size="1em" />Safe</em>}
    </header>
    {(dahan || total(lost) > 0 || land.hurt > 0) && <div className="si-scene-sides" data-alone={!dahan || undefined}>
      {dahan && <><Side name="Dahan" pieces={[...rep(land.dahan.left, 'dahan'), ...rep(land.dahan.lost, 'dahan', true)]} />
      <Swords size="1.3em" aria-hidden="true" /></>}
      <Side name="Invaders" pieces={(['city', 'town', 'explorer'] as const).flatMap(type => [...rep(left[type], type), ...rep(lost[type], type, true)])} />
    </div>}
    <ol>{lines.map((line, i) => <li key={line} style={{ '--i': i } as React.CSSProperties}>{line}</li>)}</ol>
  </article>;
}

type Piece = { type: 'dahan' | 'city' | 'town' | 'explorer'; gone: boolean };
const rep = (n: number, type: Piece['type'], gone = false): Piece[] => Array.from({ length: Math.min(n, 7) }, () => ({ type, gone }));

function Side({ name, pieces }: { name: string; pieces: Piece[] }) {
  return <div>
    <small>{name}</small>
    <span>{pieces.length ? pieces.map(({ type, gone }, i) => <span key={i} data-gone={gone || undefined}>
      <img src={TOK[type]} alt={gone ? `${type}, gone` : type} />{gone && <X size="1.5em" strokeWidth={4} aria-hidden="true" />}
    </span>) : <em>None</em>}</span>
  </div>;
}
