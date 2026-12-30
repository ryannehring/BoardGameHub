import React from 'react';
import { personOf } from '../../../hub/words';
import { DISC_ART, IMPACT_ART, journalArt, SUB_ART, specialistArt } from '../assets';
import { ATTR_META, ATTRIBUTES, attributeLevel, attributeVp, journalById, specialistById } from '../data';
import { availableSpecialistsForPlayer } from '../engine';
import { copyTargets, isCrewUseful, isUsefulNow, readyCrew } from '../options';
import { count, crewText, idleText, journalText, pointsText, trackText, whyNotTexts } from '../tell';
import type { AttributeId, EndeavorState, OwnedSpecialist, PlayerState } from '../types';
import { crewArt, isIdle, ownName, Picture, type TableView } from './parts';
import { Symbol } from './Symbol';

type Job = 'use' | 'take-back' | 'promote' | 'copy';

/** What the player who decides now can do with the crew */
function jobOf(state: EndeavorState): Job | null {
  const prompt = state.pending[0];
  if (!prompt) return state.phase === 'activation' && !state.turnActivated ? 'use' : null;
  return prompt.kind === 'reassign' ? 'take-back' : prompt.kind === 'promote' ? 'promote' : prompt.kind === 'copy-specialist' ? 'copy' : null;
}

const Row: React.FC<{ art: string; name: string; disc?: string; off?: boolean; onLook: () => void; children: React.ReactNode; button?: React.ReactNode }> = ({
  art, name, disc, off = false, onLook, children, button,
}) => (
  <li className="eds-row" data-off={off || undefined}>
    <span className="eds-row-pic">
      <Picture src={art} name={name} onClick={onLook} />
      {disc && <img className="eds-on-card" src={disc} alt="" />}
    </span>
    <div><b>{name}</b>{children}</div>
    {button}
  </li>
);

const Do: React.FC<{ what: string; whom: string; bright?: boolean; onClick: () => void }> = ({ what, whom, bright = true, onClick }) => (
  <button type="button" className={`eds-btn${bright ? ' is-bright' : ''}`} aria-label={`${what}: ${whom}`} onClick={onClick}>{what}</button>
);

const CrewRow: React.FC<{ view: TableView; owner: PlayerState; sp: OwnedSpecialist; job: Job | null }> = ({ view, owner, sp, job }) => {
  const { state, act, ask, inspect } = view;
  const def = specialistById(sp.defId);
  const name = ownName(sp);
  const { can } = crewText(def, sp.senior);
  const idle = isIdle(sp);
  let button: React.ReactNode = null;
  let note = sp.occupied ? 'Working' : idle ? '' : 'Free';
  let next: React.ReactNode = null;
  if (job === 'promote' && !sp.senior) {
    const after = crewText(def, true);
    next = <><p>Becomes {def.seniorName}</p>{after.once && <p>At once: {after.once}</p>}{after.can && <p>{def.seniorScoreText ? 'Brings' : 'Can'}: {after.can}</p>}</>;
    note = '';
    button = <Do what="Promote" whom={name} onClick={() => act({ type: 'choose-promote', uid: sp.uid })} />;
  } else if (job === 'take-back' && sp.occupied) {
    button = <Do what="Take back" whom={name} onClick={() => act({ type: 'reassign-pick', uid: sp.uid })} />;
  } else if (job === 'copy' && copyTargets(state, owner.id).includes(sp)) {
    button = <Do what="Copy" whom={name} onClick={() => act({ type: 'choose-copy', uid: sp.uid })} />;
  } else if (job === 'use' && !sp.occupied && !idle) {
    if (owner.stagingDiscs === 0) note = 'No disc left';
    else if (isCrewUseful(state, owner.id, sp)) {
      note = '';
      button = <Do what="Use" whom={name} onClick={() => act({ type: 'activate-specialist', uid: sp.uid })} />;
    } else {
      const why = idleText(state, owner.id, sp);
      note = `Nothing to do right now. ${why}`;
      button = (
        <Do
          what="Use" whom={name} bright={false}
          onClick={() => ask({ title: `Use the ${name} anyway?`, text: `This costs a disc and your turn, and does nothing. ${why}`, yes: 'Use it anyway', no: 'Choose again', action: { type: 'activate-specialist', uid: sp.uid } })}
        />
      );
    }
  }
  return (
    <Row
      art={crewArt(sp, owner.faction)} name={name} disc={sp.occupied ? DISC_ART[owner.faction] : undefined} off={job !== null && !button}
      onLook={() => inspect({ kind: 'specialist', defId: sp.defId, senior: sp.senior, faction: owner.faction })} button={button}
    >
      {next ?? <p>{can ? `${idle ? 'Brings' : 'Can'}: ${can}` : sp.senior ? 'Has done everything' : 'Can do nothing before a promotion'}</p>}
      {note && <small>{note}</small>}
    </Row>
  );
};

/** The people of one player, and what they do now */
export const CrewPanel: React.FC<{ view: TableView; owner: PlayerState }> = ({ view, owner }) => {
  const { state, seat, mine, act, inspect } = view;
  const job = mine && owner.id === seat ? jobOf(state) : null;
  const byUse = (sp: OwnedSpecialist) => Number(sp.occupied) * 2 + Number(isIdle(sp));
  const crew = job === 'promote' ? owner.specialists.filter((sp) => !sp.senior) : [...owner.specialists].sort((a, b) => (job === 'take-back' ? byUse(b) - byUse(a) : byUse(a) - byUse(b)));
  const slots = readyCrew(state, owner.id).journals;
  return (
    <>
      <ul className="eds-rows">{crew.map((sp) => <CrewRow key={sp.uid} view={view} owner={owner} sp={sp} job={job} />)}</ul>
      {slots.length > 0 && (job === 'use' || job === null) && (
        <>
          <h3>Journals to use</h3>
          <ul className="eds-rows">
            {slots.map(({ journalId, slotIndex }) => {
              const def = journalById(journalId);
              const action = def.actionSlots![slotIndex];
              const useful = owner.stagingDiscs > 0 && isUsefulNow(state, owner.id, [action]);
              return (
                <Row
                  key={`${journalId} ${slotIndex}`} art={journalArt(journalId)} name={def.title} off={job !== null && !useful} onLook={() => inspect({ kind: 'journal', id: journalId })}
                  button={job === 'use' && useful && <Do what="Use" whom={def.title} onClick={() => act({ type: 'activate-journal', journalId, slotIndex })} />}
                >
                  <p>{journalText(def).slots}</p>
                  {job === 'use' && !useful && <small>{owner.stagingDiscs === 0 ? 'No disc left' : `Nothing to do right now. ${whyNotTexts(state, owner.id, [action]).join(' ')}`}</small>}
                </Row>
              );
            })}
          </ul>
        </>
      )}
    </>
  );
};

const STEPS = Array.from({ length: 13 }, (_, i) => i);

/** One of the four tracks, with what it lets its owner do */
const Track: React.FC<{ attr: AttributeId; owner: PlayerState; isMe: boolean }> = ({ attr, owner, isMe }) => {
  const value = owner.attributes[attr];
  const level = attributeLevel(value);
  const { name, color } = ATTR_META[attr];
  return (
    <li className="eds-track" style={{ '--track': color } as React.CSSProperties}>
      <p><Symbol name={attr} /> <b>{name}, level {level}</b> <span>{pointsText(attributeVp(value))}</span></p>
      <div className="eds-steps" role="img" aria-label={`${name}: step ${value} of 12`}>
        {STEPS.map((step) => (
          <span key={step} data-level={attributeLevel(step)} data-first={step === 0 || attributeLevel(step) !== attributeLevel(step - 1) || undefined} data-done={step <= value || undefined}>
            {attr === 'ingenuity' && (step === 2 || step === 7) ? <img src={SUB_ART[owner.faction]} alt="" /> : step === 10 ? <img src={IMPACT_ART[owner.faction]} alt="" /> : step}
          </span>
        ))}
        <img className="eds-step-marker" src={DISC_ART[owner.faction]} alt="" style={{ left: `${((value + 0.5) / 13) * 100}%` }} />
      </div>
      <small>{trackText(attr, level, personOf(owner.name, isMe))}</small>
    </li>
  );
};

export const Tracks: React.FC<{ owner: PlayerState; isMe?: boolean }> = ({ owner, isMe = true }) => (
  <ul className="eds-tracks">{ATTRIBUTES.map((attr) => <Track key={attr} attr={attr} owner={owner} isMe={isMe} />)}</ul>
);

/** Everybody who can be hired: whoever fits the player's Reputation first */
export const HirePanel: React.FC<{ view: TableView }> = ({ view }) => {
  const { state, seat, me, mine, act, inspect } = view;
  const hiring = mine && state.phase === 'recruit' && state.pending.length === 0;
  const watched = seat ?? state.activePlayer;
  const player = state.players[watched];
  const level = attributeLevel(player.attributes.reputation);
  const now = new Set(availableSpecialistsForPlayer(state, watched));
  const left = (id: string) => (specialistById(id).tier === 5 ? state.tier5Pockets.some((pocket) => pocket[0] === id) ? 1 : 0 : state.specialistSupply[id] ?? 0);
  const all = [...Object.keys(state.specialistSupply), ...state.tier5Pockets.flatMap((pocket) => pocket.slice(0, 1))]
    .map(specialistById).filter((def) => def.tier > 0 && left(def.id) > 0).sort((a, b) => a.tier - b.tier);
  const row = (id: string, open: boolean) => {
    const def = specialistById(id);
    const { once, can } = crewText(def, false);
    const has = player.specialists.filter((sp) => sp.defId === id).length;
    return (
      <Row
        key={id} art={specialistArt(id, false)} name={def.juniorName} onLook={() => inspect({ kind: 'specialist', defId: id, senior: false })}
        button={hiring && open && <Do what="Hire" whom={def.juniorName} onClick={() => act({ type: 'recruit', defId: id })} />}
      >
        {once && <p>At once: {once}</p>}
        <p>{can ? `Can: ${can}` : 'Can do nothing before a promotion'}</p>
        <small>{open ? '' : `Needs Reputation level ${def.tier}. `}{def.tier === 5 ? 'Only one of a kind.' : `${left(id)} left.`}{has > 0 ? ` ${personOf(player.name, watched === me).name} already ${watched === me ? 'have' : 'has'} ${has === 1 ? 'one' : has}.` : ''}</small>
      </Row>
    );
  };
  const later = all.filter((def) => !now.has(def.id));
  return (
    <>
      <p className="eds-lead"><Symbol name="reputation" /> {watched === me ? 'Your' : `${player.name}’s`} Reputation is at level&nbsp;{level}. That is how good a new specialist can be.</p>
      {[5, 4, 3, 2, 1].filter((tier) => all.some((def) => def.tier === tier && now.has(def.id))).map((tier) => (
        <React.Fragment key={tier}>
          <h3>Level {tier}</h3>
          <ul className="eds-rows">{all.filter((def) => def.tier === tier && now.has(def.id)).map((def) => row(def.id, true))}</ul>
        </React.Fragment>
      ))}
      {later.length > 0 && (
        <details className="eds-later">
          <summary>For later: {count(later.length, 'specialist')} of a higher level</summary>
          <ul className="eds-rows">{later.map((def) => row(def.id, false))}</ul>
        </details>
      )}
    </>
  );
};

