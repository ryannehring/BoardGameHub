import React from 'react';
import { Hammer, Info, Shield, Sparkles } from 'lucide-react';
import { CardHandFan } from '../../../hub/CardHandFan';
import {
  allyChipArt,
  FACTION_FIG_ART,
  FORGE_CHIP_ART,
  POISON_CUP_ART,
  SHIELD_ART,
} from '../assets';
import { ALLY_NAME, ALLY_RULE, FACTION_COLOR, questById, UNLOCKS, wonderById } from '../data';
import { actorSeat, bagCounts, crossesHead, forgeChipOptions, forgeTracksOpen, moveDir } from '../engine';
import type { Action, WonderState } from '../types';
import type { HelpTarget } from '../WonderlandHelpCard';
import { ChipToken, WonderCardView, type ZoomItem } from '../WonderlandVisuals';
import { contextualPrompt, describe, touchWords, TRACK_LABEL } from '../viewHelpers';
import { TeaConfirm } from './WonderlandTables';

export function PromptRibbon({
  game,
  picked,
  onClearPicked,
  splitCount,
  setSplitCount,
  forgeId,
  setForgeId,
  armRefill,
  setArmRefill,
  canAct,
  setupLabel,
  act,
  note,
  onHelp,
  onZoom,
  isPhone,
  isTouch,
}: {
  game: WonderState;
  picked: number | null;
  onClearPicked: () => void;
  splitCount: number;
  setSplitCount: (n: number) => void;
  forgeId: string | null;
  setForgeId: (id: string | null) => void;
  armRefill: boolean;
  setArmRefill: (v: boolean) => void;
  canAct: boolean;
  setupLabel?: string | null;
  act: (action: Action) => void;
  note: string;
  onHelp: (target: HelpTarget) => void;
  onZoom: (item: ZoomItem) => void;
  isPhone: boolean;
  isTouch: boolean;
}) {
  const pending = game.pending;
  const card = picked != null ? game.plates[picked]?.card : null;
  const active = game.players[game.active];
  const actor = actorSeat(game);
  const actorPlayer = actor != null ? game.players[actor] : undefined;
  const aiTurn = Boolean(actorPlayer?.ai);
  const counts = actorPlayer ? bagCounts(actorPlayer) : null;

  return (
    <section
      className="ww-prompt-ribbon"
      style={
        actorPlayer ? ({ '--fc': FACTION_COLOR[actorPlayer.faction] } as React.CSSProperties) : undefined
      }
      aria-live="polite"
    >
      <div className="ww-ribbon-main">
        <div className="ww-ribbon-copy">
          {actorPlayer ? (
            <img
              src={FACTION_FIG_ART[actorPlayer.faction]}
              alt={actorPlayer.name}
              className="ww-ribbon-fig"
            />
          ) : null}
          <div>
            <p className="ww-ribbon-text">{setupLabel ?? touchWords(contextualPrompt(game, picked), isTouch)}</p>
            {picked != null && card ? (
              <p className="ww-ribbon-detail">
                <strong>{card.label}:</strong> {describe(card)}
                {isPhone && active && picked != null && crossesHead(active.pos, picked, moveDir(active.faction), game.plates.length) ? (
                  <em className="ww-ribbon-warn"> Passes the Head: cups refill and you roll the Shard Die.</em>
                ) : null}
                {isPhone && picked != null && game.plates[picked]?.poison ? (
                  <em className="ww-ribbon-warn"> Poisoned: adds a Poison chip to your bag.</em>
                ) : null}
              </p>
            ) : pending?.kind === 'figure' ? (
              <p className="ww-ribbon-detail">
                <strong>{wonderById(pending.wonderId)?.name}:</strong> {wonderById(pending.wonderId)?.blurb}
              </p>
            ) : null}
            {note ? <p className="ww-note">{note}</p> : null}
          </div>
        </div>

        <div className="ww-ribbon-actions">
          {setupLabel ? (
            <span className="ww-wait-pill">Setting up table…</span>
          ) : aiTurn ? (
            <span className="ww-wait-pill">
              {actorPlayer ? `${actorPlayer.name} (AI) is thinking…` : 'AI is choosing…'}
            </span>
          ) : !canAct ? (
            <span className="ww-wait-pill">Waiting for {actorPlayer?.name ?? 'other player'}…</span>
          ) : (
            <>
              {pending?.kind === 'supporters' && pending.split && isTouch ? (
                <div className="ww-step ww-stepper" role="group" aria-label="Supporters to drop">
                  <span>Drop</span>
                  <button
                    type="button"
                    className="ww-btn"
                    aria-label="One fewer"
                    disabled={Math.min(splitCount, pending.left) <= 1}
                    onClick={() => setSplitCount(Math.max(1, Math.min(splitCount, pending.left) - 1))}
                  >
                    −
                  </button>
                  <b>{Math.min(splitCount, pending.left)}</b>
                  <button
                    type="button"
                    className="ww-btn"
                    aria-label="One more"
                    disabled={splitCount >= pending.left}
                    onClick={() => setSplitCount(Math.min(pending.left, splitCount + 1))}
                  >
                    +
                  </button>
                  <span>of {pending.left}</span>
                </div>
              ) : pending?.kind === 'supporters' && pending.split ? (
                <label className="ww-step">
                  Drop
                  <input
                    type="number"
                    min={1}
                    max={pending.left}
                    value={Math.min(splitCount, pending.left)}
                    onChange={(event) => setSplitCount(Number(event.target.value) || 1)}
                  />
                  of {pending.left}
                </label>
              ) : null}

              {pending?.kind === 'unlock'
                ? UNLOCKS.filter((unlock) => !game.players[pending.seat]?.unlocks.includes(unlock.id)).map((unlock) => (
                    <button
                      key={unlock.id}
                      type="button"
                      className="ww-btn ww-btn-rich"
                      onClick={() => act({ type: 'unlock', id: unlock.id })}
                    >
                      <Sparkles size={14} />
                      <span>
                        <b>{unlock.name}</b>
                        <small>{unlock.detail}</small>
                      </span>
                    </button>
                  ))
                : null}

              {pending?.kind === 'ally'
                ? pending.options.map((ally) => (
                    <button
                      key={ally}
                      type="button"
                      className="ww-btn ww-btn-chip"
                      onClick={() => act({ type: 'ally', ally })}
                      title={ALLY_RULE[ally]}
                    >
                      <img src={allyChipArt(ally, pending.tier)} alt={ALLY_NAME[ally]} className="ww-btn-tok" />
                      <span>
                        <b>
                          {pending.tier} {ALLY_NAME[ally]}
                        </b>
                        <small>{ALLY_RULE[ally]}</small>
                      </span>
                    </button>
                  ))
                : null}

              {pending?.kind === 'cheshire' ? (
                <>
                  {game.players
                    .filter((player) => player.id !== pending.seat)
                    .map((player) => (
                      <button
                        key={player.id}
                        type="button"
                        className="ww-btn"
                        onClick={() => act({ type: 'cheshire', target: player.id })}
                      >
                        Hand 1 shard to {player.name}
                      </button>
                    ))}
                  <button
                    type="button"
                    className="ww-btn"
                    onClick={() => act({ type: 'cheshire', target: null })}
                  >
                    Keep shards
                  </button>
                </>
              ) : null}

              {pending?.kind === 'shield' ? (
                <>
                  <button
                    type="button"
                    className="ww-go ww-battle-btn ww-btn-chip"
                    onClick={() => act({ type: 'shield', use: true })}
                  >
                    <img src={SHIELD_ART.ready} alt="Shield" className="ww-btn-tok" />
                    <span>
                      {pending.chip.kind === 'poison'
                        ? 'Spend Shield (Block Poison)'
                        : 'Spend Shield (Block Madness)'}
                    </span>
                  </button>
                  <button
                    type="button"
                    className="ww-btn"
                    onClick={() => act({ type: 'shield', use: false })}
                  >
                    {pending.chip.kind === 'poison' ? 'Take the Poison' : 'Take the Madness'}
                  </button>
                </>
              ) : null}

              {pending?.kind === 'soldier' ? (
                <>
                  <button
                    type="button"
                    className="ww-go ww-battle-btn"
                    onClick={() => act({ type: 'soldier', mode: 'double' })}
                  >
                    Double Card Soldier
                  </button>
                  <button
                    type="button"
                    className="ww-btn"
                    disabled={!game.players[pending.seat]?.exhausted.length}
                    onClick={() => act({ type: 'soldier', mode: 'return' })}
                  >
                    Return Exhausted Chip
                  </button>
                </>
              ) : null}

              {pending?.kind === 'award'
                ? pending.options.map((choice) => (
                    <button
                      key={choice}
                      type="button"
                      className="ww-go ww-battle-btn"
                      onClick={() => act({ type: 'award', choice })}
                    >
                      {choice === 'vp' ? 'Claim Region VP' : 'Build a Castle'}
                    </button>
                  ))
                : null}

              {game.phase === 'wager' && game.battle
                ? game.battle.participants.map((seat) => {
                    const p = game.players[seat];
                    if (!p) return null;
                    return (
                      <button
                        key={seat}
                        type="button"
                        className="ww-btn ww-btn-chip"
                        onClick={() => act({ type: 'wager', pick: seat })}
                      >
                        <img src={FACTION_FIG_ART[p.faction]} alt={p.name} className="ww-btn-tok" />
                        <span>
                          Bet on <b>{p.name}</b> ({game.battle?.strength[seat] ?? 0} STR)
                        </span>
                      </button>
                    );
                  })
                : null}

              {game.phase === 'battle' && !pending ? (
                <>
                  <button
                    type="button"
                    className="ww-go ww-battle-btn ww-draw-bag-btn"
                    onClick={() => act({ type: 'draw' })}
                  >
                    <Sparkles size={15} />
                    <span>Draw Chip from Bag</span>
                    {counts ? (
                      <em className="ww-bag-odds">
                        {counts.total} left · {counts.madness} Mad
                      </em>
                    ) : null}
                  </button>
                  <button
                    type="button"
                    className="ww-btn ww-battle-btn"
                    onClick={() => act({ type: 'halt' })}
                  >
                    <Shield size={14} /> Halt / Pass
                  </button>
                </>
              ) : null}

              {game.phase === 'tea' && !pending && card && picked != null && active ? (
                <>
                  <TeaConfirm
                    card={card}
                    hatter={active.faction === 'hatter' && !active.hatterRefilled}
                    refill={armRefill}
                    setRefill={setArmRefill}
                    isPhone={isPhone}
                    onTake={(action) => act({ ...action, plate: picked })}
                  />
                  <button type="button" className="ww-btn ww-btn-sm" onClick={onClearPicked}>
                    Cancel
                  </button>
                </>
              ) : null}

              {pending?.kind === 'poison' ? (
                <span className="ww-hint-pill">
                  <img src={POISON_CUP_ART} alt="" className="ww-mini-tok" /> {touchWords('Click a glowing cup on the table', isTouch)}
                </span>
              ) : null}

              {game.phase === 'venture' && !pending ? (
                <span className="ww-hint-pill">{touchWords('Click a glowing Region below', isTouch)}</span>
              ) : null}

              {(pending?.kind === 'supporters' || pending?.kind === 'figure' || pending?.kind === 'castle') ? (
                <span className="ww-hint-pill">{touchWords('Click a glowing Region below', isTouch)}</span>
              ) : null}

              {pending?.kind === 'wonder' ? (
                <span className="ww-hint-pill">{touchWords('Click a glowing Wonder in the Market below', isTouch)}</span>
              ) : null}
            </>
          )}
        </div>
      </div>

      {/* Expandable sub-tray for Forge or Quest Fan Selection */}
      {canAct && !aiTurn && pending?.kind === 'forge' ? (
        <div className="ww-ribbon-sub">
          <div className="ww-forge-box">
            <div className="ww-forge-chips">
              <span className="ww-kicker">
                <Hammer size={12} /> 1. Pick chip to forge:
              </span>
              {forgeChipOptions(game).map((chip) => (
                <ChipToken
                  key={chip.id}
                  chip={chip}
                  players={game.players}
                  fallbackFaction={game.players[pending.seat]?.faction}
                  size="md"
                  selected={forgeId === chip.id}
                  onClick={() => setForgeId(chip.id)}
                />
              ))}
            </div>
            <div className="ww-forge-tracks">
              <span className="ww-kicker">2. Place on track:</span>
              {forgeTracksOpen(game, pending.seat).map((track) => (
                <button
                  key={track}
                  type="button"
                  className="ww-btn"
                  disabled={!forgeId}
                  onClick={() => forgeId && act({ type: 'forge', chipId: forgeId, track })}
                >
                  <img src={FORGE_CHIP_ART} alt="" className="ww-mini-tok" /> {TRACK_LABEL[track]}
                </button>
              ))}
              {!game.players[pending.seat]?.starUsed ? (
                <button
                  type="button"
                  className="ww-btn is-accent"
                  disabled={!forgeId}
                  onClick={() => forgeId && act({ type: 'forge', chipId: forgeId, track: 'star' })}
                >
                  ★ Star Slot (+4 VP)
                </button>
              ) : null}
              <button type="button" className="ww-btn" onClick={() => act({ type: 'forge-skip' })}>
                Skip Forge
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {isPhone && canAct && !aiTurn && pending?.kind === 'wonder' ? (
        <div className="ww-ribbon-sub ww-dock-market" aria-label="Wonderlandian Market">
          {game.market.map((wonder) => (
            <WonderCardView
              key={wonder.id}
              wonder={wonder}
              compact
              selectable
              onSelect={() => act({ type: 'wonder', id: wonder.id })}
              onInspect={() => onHelp({ kind: 'wonder', wonderId: wonder.id })}
              onZoom={onZoom}
            />
          ))}
        </div>
      ) : null}

      {canAct && !aiTurn && pending?.kind === 'quest' ? (
        <div className="ww-ribbon-sub">
          <CardHandFan
            items={pending.options}
            getKey={(id) => id}
            isPlayable={() => true}
            maxStepDeg={3}
            overlapPx={10}
            ariaLabel="Choose a Quest Card"
            className="ww-fan-quest-pick"
            renderItem={(id) => {
              const q = questById(id);
              if (!q) return null;
              return (
                <div className="ww-quest-pick-card">
                  <button
                    type="button"
                    className="ww-quest-pick-btn"
                    onClick={() => act({ type: 'quest', id })}
                  >
                    <span className="ww-kicker">Keep This Quest</span>
                    <strong>{q.title}</strong>
                    <small>
                      <b>Feat (+3 VP):</b> {q.feat}
                    </small>
                    <small>
                      <b>Goal (+3 VP):</b> {q.objective}
                    </small>
                  </button>
                  <button
                    type="button"
                    className="ww-zoom-fab"
                    aria-label={`Inspect ${q.title}`}
                    onClick={() => onHelp({ kind: 'quest', questId: id, featDone: false })}
                  >
                    <Info size={12} />
                  </button>
                </div>
              );
            }}
          />
        </div>
      ) : null}
    </section>
  );
}
