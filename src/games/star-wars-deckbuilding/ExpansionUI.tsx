import React, { useEffect, useState } from 'react';
import { TableDialog } from '../../hub/TableDialog';
import { DeckCardView, FactionEmblem } from './CardView';
import { baseImageUrl, cardImageUrl, getBaseDef, getCardDef } from './data';
import { FACTION_HERO, FACTION_STARTING_BASE } from './expansionData';
import { isPickOptionLegal } from './expansionEngine';
import { factionLong } from './factions';
import type { CardDef, CardInstance, Edition, Faction, FactionId, MatchSettings, PickPrompt } from './types';

export const ALL_FACTIONS: FactionId[] = ['empire', 'rebel', 'separatist', 'republic', 'mandalorian'];

export const EDITION_DEFAULT_FACTIONS: Record<Edition, { empire: FactionId; rebel: FactionId }> = {
  og: { empire: 'empire', rebel: 'rebel' },
  cw: { empire: 'separatist', rebel: 'republic' },
};

/** Settings as stored in a LAN lobby (untyped JSON) → safe MatchSettings. */
export function normalizeLobbySettings(raw: Record<string, unknown> | undefined): MatchSettings {
  const edition: Edition = raw?.edition === 'cw' ? 'cw' : 'og';
  const f = raw?.factions as { empire?: unknown; rebel?: unknown } | undefined;
  const valid = (x: unknown): x is FactionId => ALL_FACTIONS.includes(x as FactionId);
  const factions =
    f && valid(f.empire) && valid(f.rebel) && f.empire !== f.rebel
      ? { empire: f.empire, rebel: f.rebel }
      : EDITION_DEFAULT_FACTIONS[edition];
  return {
    basePool: raw?.basePool === 'starter' ? 'starter' : 'full',
    basesToWin: raw?.basesToWin === 4 ? 4 : 3,
    allowAttackNeutral: Boolean(raw?.allowAttackNeutral),
    edition,
    factions,
    payOffNeutral: Boolean(raw?.payOffNeutral),
  };
}

export function settingsFactions(settings: MatchSettings): { empire: FactionId; rebel: FactionId } {
  return settings.factions ?? EDITION_DEFAULT_FACTIONS[settings.edition ?? 'og'];
}

/** Who takes the first turn, in words. */
export function turnOrderNote(settings: MatchSettings): string {
  const { empire, rebel } = settingsFactions(settings);
  const edition = settings.edition ?? 'og';
  if (edition === 'og' && empire === 'empire' && rebel === 'rebel') return 'Empire goes first; Rebels start with the Force.';
  if (edition === 'cw' && empire === 'separatist' && rebel === 'republic') {
    return 'Separatists go first; the Republic starts with the Force.';
  }
  return 'Random first player; the other player starts with the Force.';
}

export const ExpansionSetupFields: React.FC<{
  settings: MatchSettings;
  disabled?: boolean;
  onChange: (next: MatchSettings) => void;
}> = ({ settings, disabled = false, onChange }) => {
  const edition = settings.edition ?? 'og';
  const factions = settingsFactions(settings);
  const boxOf = (f: FactionId): Edition | null =>
    f === 'empire' || f === 'rebel' ? 'og' : f === 'mandalorian' ? null : 'cw';
  const mixed = [boxOf(factions.empire), boxOf(factions.rebel)].some((b) => b !== null && b !== edition);
  const setSeat = (seat: Faction, id: FactionId) => {
    const other: Faction = seat === 'empire' ? 'rebel' : 'empire';
    const next = { ...factions, [seat]: id };
    if (next[other] === id) next[other] = factions[seat];
    onChange({ ...settings, factions: next });
  };
  return (
    <div className="sw-exp-setup">
      <div className="sw-options-grid">
        <label className="sw-field">
          <span>Edition</span>
          <select
            disabled={disabled}
            value={edition}
            onChange={(e) => {
              const ed: Edition = e.target.value === 'cw' ? 'cw' : 'og';
              onChange({ ...settings, edition: ed, factions: EDITION_DEFAULT_FACTIONS[ed] });
            }}
          >
            <option value="og">Original Trilogy</option>
            <option value="cw">Clone Wars</option>
          </select>
        </label>
        <label className="sw-field">
          <span>First seat plays</span>
          <select disabled={disabled} value={factions.empire} onChange={(e) => setSeat('empire', e.target.value as FactionId)}>
            {ALL_FACTIONS.map((f) => (
              <option key={f} value={f}>
                {factionLong(f)}
              </option>
            ))}
          </select>
        </label>
        <label className="sw-field">
          <span>Second seat plays</span>
          <select disabled={disabled} value={factions.rebel} onChange={(e) => setSeat('rebel', e.target.value as FactionId)}>
            {ALL_FACTIONS.map((f) => (
              <option key={f} value={f}>
                {factionLong(f)}
              </option>
            ))}
          </select>
        </label>
      </div>
      <p className="sw-exp-note">
        {turnOrderNote(settings)} Neutral cards and Outer Rim Pilots come from the {edition === 'cw' ? 'Clone Wars' : 'Original Trilogy'} box.
        {factions.empire === 'mandalorian' || factions.rebel === 'mandalorian'
          ? ' Mandalorians replace that seat’s faction, its bases and its 30 galaxy cards.'
          : ''}
        {mixed ? ' Mixing editions uses the Cross-Edition rules.' : ''}
      </p>
      <label className="sw-toggle-row">
        <input
          type="checkbox"
          disabled={disabled}
          checked={Boolean(settings.payOffNeutral)}
          onChange={(e) => onChange({ ...settings, payOffNeutral: e.target.checked })}
        />
        <span>Optional rule: pay a neutral row card’s cost to discard it</span>
      </label>
    </div>
  );
};

/** Faction portrait used on the setup screens. */
export const FactionArt: React.FC<{ faction: FactionId }> = ({ faction }) => {
  const base = getBaseDef(FACTION_STARTING_BASE[faction]);
  const hero = getCardDef(FACTION_HERO[faction]);
  return (
    <div className="sw-fv-art">
      <img src={baseImageUrl(base.id)} alt={base.name} className="sw-fv-base-img" />
      <img src={cardImageUrl(hero.id)} alt={hero.name} className="sw-fv-hero-img" />
    </div>
  );
};

export function startingBaseLabel(faction: FactionId): string {
  const base = getBaseDef(FACTION_STARTING_BASE[faction]);
  return `${base.name} · ${base.hp} HP`;
}

function optionCard(prompt: PickPrompt, id: string): CardInstance | null {
  const o = prompt.options.find((x) => x.id === id);
  if (!o?.defId) return null;
  return { uid: o.uid ?? o.id, defId: o.defId, damage: 0, attacked: false, abilityUsed: false, bonusAttack: 0 };
}

/** The generic Clone Wars / Mandalorian choice dialog. */
export const PickPromptDialog: React.FC<{
  prompt: PickPrompt;
  label: string;
  peekTrigger: React.ReactNode;
  tapWord: string;
  onResolve: (ids: string[]) => void;
  onExpand: (def: CardDef, instance?: CardInstance) => void;
}> = ({ prompt, label, peekTrigger, tapWord, onResolve, onExpand }) => {
  const [selected, setSelected] = useState<string[]>([]);
  useEffect(() => setSelected([]), [prompt]);
  const cardOptions = prompt.options.filter((o) => o.defId);
  const buttonOptions = prompt.options.filter((o) => !o.defId);
  const single = prompt.max === 1;
  const choose = (id: string) => {
    if (single) {
      if (isPickOptionLegal(prompt, [id])) onResolve([id]);
      return;
    }
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : prev.length >= prompt.max ? prev : [...prev, id]));
  };
  const enabledCount = prompt.options.filter((o) => !o.disabled).length;
  const nothingToChoose = enabledCount === 0;
  return (
    <TableDialog className="bgh-dialog-frame" label={label}>
      <div className="modal-card sw-pick-modal">
        <div className="sw-modal-head-row">
          <h2 className="modal-title">{prompt.title}</h2>
          {peekTrigger}
        </div>
        <p className="modal-subtitle">{prompt.reason}</p>
        {prompt.shownDefIds && prompt.shownDefIds.length > 0 && (
          <div className="sw-pick-shown">
            {prompt.shownDefIds.map((id, i) => (
              <div key={`${id}-${i}`} className="sw-pick-shown-card">
                <DeckCardView def={getCardDef(id)} variant="compact" onExpand={(d) => onExpand(d)} />
              </div>
            ))}
          </div>
        )}
        {cardOptions.length > 0 && (
          <>
            <h4 className="sw-modal-subhead">
              {single ? `${tapWord} a card` : `Choose up to ${prompt.max}`}
            </h4>
            <div className="sw-modal-card-grid">
              {cardOptions.map((o) => {
                const inst = optionCard(prompt, o.id);
                return (
                  <div key={o.id} className={`sw-pick-option ${o.disabled ? 'is-disabled' : ''}`}>
                    {inst && (
                      <DeckCardView
                        instance={inst}
                        variant="compact"
                        dimmed={Boolean(o.disabled)}
                        selected={selected.includes(o.id)}
                        onClick={o.disabled ? undefined : () => choose(o.id)}
                        onExpand={(d, i) => onExpand(d, i)}
                      />
                    )}
                    {o.disabled ? (
                      <span className="sw-pick-reason">{o.disabled}</span>
                    ) : (
                      <button type="button" className="btn btn-sm btn-primary sw-pick-btn" onClick={() => choose(o.id)}>
                        {single ? 'Choose' : selected.includes(o.id) ? 'Selected' : 'Select'}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </>
        )}
        <div className="sw-modal-footer sw-pick-footer">
          {buttonOptions.map((o, i) => (
            <button
              key={o.id}
              type="button"
              className={`btn ${i === 0 ? 'btn-primary' : 'btn-ghost'}`}
              disabled={Boolean(o.disabled)}
              title={o.disabled}
              onClick={() => choose(o.id)}
            >
              {o.label}
              {o.disabled ? ` (${o.disabled})` : ''}
            </button>
          ))}
          {!single && (
            <button
              type="button"
              className="btn btn-primary"
              disabled={!isPickOptionLegal(prompt, selected)}
              onClick={() => onResolve(selected)}
            >
              Confirm ({selected.length})
            </button>
          )}
          {(prompt.min === 0 || nothingToChoose) && (
            <button type="button" className="btn btn-ghost" onClick={() => onResolve([])}>
              {nothingToChoose ? 'Continue' : prompt.skipLabel ?? 'Skip'}
            </button>
          )}
        </div>
      </div>
    </TableDialog>
  );
};

export { FactionEmblem };
