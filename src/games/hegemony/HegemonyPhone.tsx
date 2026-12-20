import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, BookOpen, Layers, Minus, Plus, Sparkles, Trophy, X, ZoomIn } from 'lucide-react';
import { PanZoomStage, type PanZoomHandle } from '../../hub/PanZoomStage';
import { HEGEMONY_CUTOUT_ASSETS } from './cutoutAssets';
import {
  CAPITALIST_WEALTH_THRESHOLDS,
  GOOD_META,
  HEGEMONY_ASSETS,
  INDUSTRY_META,
  POLICY_DEFS,
  POLICY_ORDER,
  ROLE_META,
  computeTaxMultiplier,
  getMinWageLevel,
  getPublicSectorLimit,
} from './data';
import {
  continueFromProduction,
  continueFromScoring,
  forceResolveElection,
  getActiveRole,
  getElectionTally,
  getOpenSlotForWorker,
  getPopulation,
  getStateTreasury,
  getStorageCap,
  getTotalWorkersForClass,
  getWorkersInIndustry,
  isCompanyOperational,
  performBasicAction,
  performFreeAction,
  playActionCardEffect,
  submitElectionVote,
} from './engine';
import {
  CIVIC,
  GOODS,
  INDUSTRIES,
  actionLock,
  billLock,
  buyOffers,
  emptySlots,
  movableWorkers,
  needsWorkers,
  openCompaniesFor,
  phoneActions,
  sellersOf,
  withPicks,
  type ActionKey,
  type BuySource,
  type MovableWorker,
  type PhoneActionDef,
  type PhoneTab,
  type Pick,
} from './phoneActions';
import type {
  BasicActionPayload,
  CompanyInstance,
  FreeActionPayload,
  HegemonyCard,
  HegemonyState,
  MarketGoodType,
  PolicyId,
  PolicySection,
  RoleId,
  WorkerToken,
} from './types';

const RES = HEGEMONY_CUTOUT_ASSETS.resources;
const SHORT: Record<RoleId, string> = { working: 'Work', middle: 'Mid', capitalist: 'Cap', state: 'State' };
const SECTIONS: PolicySection[] = ['A', 'B', 'C'];
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

function workerSprite(w: WorkerToken): string {
  const set = HEGEMONY_CUTOUT_ASSETS.workers;
  if (w.owner === 'working') return w.skill === 'unskilled' ? set.workingUnskilled : set.workingSkilled;
  return w.skill === 'unskilled' ? set.middleUnskilled : set.middleSkilled;
}

type Sheet =
  | { k: 'play' }
  | { k: 'list'; free: boolean }
  | { k: 'choose'; key: ActionKey; prefix?: string; back?: Sheet }
  | { k: 'assign'; workerId?: string; companyUid?: string; back?: Sheet }
  | { k: 'buy'; good?: MarketGoodType; back?: Sheet }
  | { k: 'policy'; pid: PolicyId; back?: Sheet }
  | { k: 'company'; uid: string }
  | { k: 'card'; id: string }
  | { k: 'standings' }
  | { k: 'pile'; which: 'deck' | 'discard' };

// ---------------------------------------------------------------- Small parts

const Icon: React.FC<{ src: string; alt: string }> = ({ src, alt }) => (
  <img src={src} alt={alt} className="heg-ph-icon" draggable={false} />
);

const SheetFrame: React.FC<{
  title: string;
  kicker?: string;
  onClose?: () => void;
  onBack?: () => void;
  /** Extra control beside the title, e.g. Peek Board. */
  aside?: React.ReactNode;
  foot?: React.ReactNode;
  children: React.ReactNode;
}> = ({ title, kicker, onClose, onBack, aside, foot, children }) => (
  <div className="heg-ph-backdrop" onClick={onClose}>
    <div className={`heg-ph-sheet${foot ? ' has-foot' : ''}`} role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}>
      <div className="heg-ph-sheet-head">
        {onBack && (
          <button type="button" className="heg-ph-x" onClick={onBack} aria-label="Back">
            <ArrowLeft size={20} />
          </button>
        )}
        <div className="heg-ph-sheet-title">
          {kicker && <small>{kicker}</small>}
          <h3>{title}</h3>
        </div>
        {aside}
        {onClose && (
          <button type="button" className="heg-ph-x" onClick={onClose} aria-label={`Close ${title}`}>
            <X size={20} />
          </button>
        )}
      </div>
      <div className="heg-ph-sheet-body">{children}</div>
      {foot && <div className="heg-ph-sheet-foot">{foot}</div>}
    </div>
  </div>
);

const Row: React.FC<{
  title: React.ReactNode;
  detail?: React.ReactNode;
  img?: string;
  lock?: string | null;
  on?: boolean;
  disabled?: boolean;
  onClick: () => void;
}> = ({ title, detail, img, lock, on, disabled, onClick }) => (
  <button
    type="button"
    className={`heg-ph-row${on ? ' on' : ''}${lock ? ' locked' : ''}`}
    aria-pressed={on}
    disabled={disabled}
    onClick={onClick}
  >
    {img && <img src={img} alt="" draggable={false} />}
    <span>
      <strong>{title}</strong>
      {detail && <small>{detail}</small>}
      {lock && <em>{lock}</em>}
    </span>
  </button>
);

const Stepper: React.FC<{
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (v: number) => void;
}> = ({ label, value, min, max, onChange }) => (
  <div className="heg-ph-stepper" role="group" aria-label={label}>
    <span>{label}</span>
    <button type="button" className="heg-btn" aria-label={`Less ${label}`} disabled={value <= min} onClick={() => onChange(value - 1)}>
      <Minus size={18} />
    </button>
    <strong>{value}</strong>
    <button type="button" className="heg-btn" aria-label={`More ${label}`} disabled={value >= max} onClick={() => onChange(value + 1)}>
      <Plus size={18} />
    </button>
  </div>
);

/** Which card pays for the basic action: printed and changeable right above the confirm button. */
const DiscardPicker: React.FC<{
  hand: HegemonyCard[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}> = ({ hand, selectedId, onSelect }) => (
  <div className="heg-ph-discard">
    <span>Card to discard</span>
    <div>
      {hand.map((c) => (
        <button
          key={c.id}
          type="button"
          className={c.id === selectedId ? 'on' : ''}
          aria-pressed={c.id === selectedId}
          onClick={() => onSelect(c.id)}
        >
          {c.title}
        </button>
      ))}
    </div>
  </div>
);

const Pips: React.FC<{ co: CompanyInstance }> = ({ co }) => {
  if (co.automated) return <span className="heg-ph-auto">⚙ No workers</span>;
  return (
    <span className="heg-ph-pips">
      {co.workers.map((w) => (
        <img key={w.id} src={workerSprite(w)} alt={`${ROLE_META[w.owner].shortName} worker`} className={w.committed ? 'committed' : ''} />
      ))}
      {emptySlots(co).map((s, i) => (
        <i key={i} style={{ borderColor: INDUSTRY_META[s].color }}>
          {INDUSTRY_META[s].short}
        </i>
      ))}
      {co.middleBonusWcSkill &&
        (co.bonusWorker ? (
          <img src={workerSprite(co.bonusWorker)} alt="Working bonus worker" className={co.bonusWorker.committed ? 'committed' : ''} />
        ) : (
          <i className="bonus">+Working</i>
        ))}
    </span>
  );
};

function companyStatus(state: HegemonyState, co: CompanyInstance): { text: string; tone: string } {
  if (!co.active) return { text: `Closed (1${state.policies.fiscal})`, tone: 'off' };
  if (co.strike) return { text: 'On strike', tone: 'bad' };
  if (isCompanyOperational(co)) return { text: 'Running', tone: 'good' };
  return { text: `Needs ${needsWorkers(co)}`, tone: 'warn' };
}

const output = (co: CompanyInstance) =>
  co.baseOutput + (co.machinery ? co.machineryBonus : 0) + (co.bonusWorker ? co.middleBonusOutput ?? 0 : 0);

const CompanyRow: React.FC<{ state: HegemonyState; co: CompanyInstance; onOpen: () => void }> = ({ state, co, onOpen }) => {
  const st = companyStatus(state, co);
  return (
    <button type="button" className="heg-ph-co" onClick={onOpen} style={{ '--ind-color': INDUSTRY_META[co.industry].color } as React.CSSProperties}>
      <img src={co.image} alt="" className="heg-ph-co-art" draggable={false} />
      <span className="heg-ph-co-main">
        <span className="heg-ph-co-top">
          <strong>{co.name}</strong>
          <b className={`tone-${st.tone}`}>{st.text}</b>
        </span>
        <span className="heg-ph-co-sub">
          <span>
            <Icon src={RES[co.produces]} alt={GOOD_META[co.produces].name} />+{output(co)}
          </span>
          {!co.automated && co.owner !== 'working' && (
            <span>
              L{co.wageLevel} · {co.wages[co.wageLevel - 1]}₻
            </span>
          )}
          {co.machinery && <span>⚙</span>}
          <Pips co={co} />
        </span>
      </span>
    </button>
  );
};

// ---------------------------------------------------------------- Sheets

const AssignSheet: React.FC<{
  state: HegemonyState;
  role: RoleId;
  initialWorker?: string;
  initialCompany?: string;
  discard: React.ReactNode;
  onConfirm: (picks: Pick[]) => void;
  onClose: () => void;
  onBack?: () => void;
}> = ({ state, role, initialWorker, initialCompany, discard, onConfirm, onClose, onBack }) => {
  const [picks, setPicks] = useState<Pick[]>([]);
  const [workerId, setWorkerId] = useState<string | null>(initialWorker ?? null);
  const [targetUid, setTargetUid] = useState<string | null>(initialCompany ?? null);

  const sim = useMemo(() => withPicks(state, picks), [state, picks]);
  const movers = movableWorkers(sim, role);
  const chosen = movers.find((m) => m.worker.id === workerId) ?? null;
  const target = targetUid ? sim.companies.find((c) => c.uid === targetUid) ?? null : null;
  const add = (id: string, uid: string) => {
    setPicks([...picks, { workerId: id, companyUid: uid }]);
    setWorkerId(null);
    setTargetUid(null);
  };

  // Identical workers in the same place are one row: "3 unskilled".
  const groups: Array<{ key: string; list: MovableWorker[] }> = [];
  for (const m of movers) {
    const key = `${m.from?.uid ?? 'none'}:${m.worker.skill}`;
    const g = groups.find((x) => x.key === key);
    if (g) g.list.push(m);
    else groups.push({ key, list: [m] });
  }
  const fits = (m: MovableWorker) =>
    target ? m.from?.uid !== target.uid && getOpenSlotForWorker(target, m.worker).open : openCompaniesFor(sim, m).length > 0;
  groups.sort((a, b) => Number(fits(b.list[0])) - Number(fits(a.list[0])));
  const full = picks.length >= 3;

  return (
    <SheetFrame
      kicker="Basic action · up to 3 workers"
      title={full ? 'Ready to assign' : chosen ? 'Which job?' : target ? `Who goes to ${target.name}?` : 'Which worker?'}
      onClose={onClose}
      onBack={chosen ? () => setWorkerId(null) : onBack}
      foot={
        <>
          {picks.length > 0 && discard}
          <button type="button" className="heg-btn heg-btn-gold heg-ph-cta" disabled={!picks.length} onClick={() => onConfirm(picks)}>
            {picks.length ? `Assign ${plural(picks.length, 'worker')}` : 'Choose a worker and a job'}
          </button>
        </>
      }
    >
      {picks.length > 0 && (
        <div className="heg-ph-picks">
          {picks.map((p, i) => {
            const m = movableWorkers(state, role).find((x) => x.worker.id === p.workerId);
            const co = state.companies.find((c) => c.uid === p.companyUid);
            return (
              <div key={p.workerId}>
                <span>
                  {m && INDUSTRY_META[m.worker.skill].name} → <strong>{co?.name}</strong>
                </span>
                <button
                  type="button"
                  className="heg-btn"
                  aria-label={`Undo ${co?.name}`}
                  onClick={() => {
                    // Later picks may rely on the slot this one opened, so they are undone with it.
                    setPicks(picks.slice(0, i));
                    setWorkerId(null);
                  }}
                >
                  Undo
                </button>
              </div>
            );
          })}
        </div>
      )}
      {full ? null : chosen ? (
        <div className="heg-ph-rows">
          {openCompaniesFor(sim, chosen).map((c) => {
            const bonus = getOpenSlotForWorker(c, chosen.worker).asBonus;
            const left = needsWorkers(c) - (bonus ? 0 : 1);
            return (
              <Row
                key={c.uid}
                img={c.image}
                title={c.name}
                detail={`${ROLE_META[c.owner].shortName} · wage L${c.wageLevel} ${c.wages[c.wageLevel - 1]}₻ · ${
                  bonus ? 'bonus worker' : left <= 0 ? 'fully staffed with this worker' : `needs ${left} more after this`
                }${c.strike ? ' · on strike' : ''}`}
                onClick={() => add(chosen.worker.id, c.uid)}
              />
            );
          })}
        </div>
      ) : (
        <div className="heg-ph-rows">
          {groups.map(({ key, list }) => {
            const m = list[0];
            const ok = fits(m);
            return (
              <Row
                key={key}
                img={workerSprite(m.worker)}
                title={`${list.length > 1 ? `${list.length} × ` : ''}${INDUSTRY_META[m.worker.skill].name} worker${list.length > 1 ? 's' : ''}`}
                detail={m.from ? `Leaves ${m.from.name}` : 'Unemployed'}
                lock={ok ? null : target ? `Does not fit the open slot at ${target.name}` : 'No open job for this skill'}
                disabled={!ok}
                onClick={() => (target ? add(m.worker.id, target.uid) : setWorkerId(m.worker.id))}
              />
            );
          })}
        </div>
      )}
    </SheetFrame>
  );
};

const BuySheet: React.FC<{
  state: HegemonyState;
  role: RoleId;
  initialGood?: MarketGoodType;
  discard: React.ReactNode;
  onConfirm: (a: BasicActionPayload) => void;
  onClose: () => void;
  onBack?: () => void;
}> = ({ state, role, initialGood, discard, onConfirm, onClose, onBack }) => {
  const [good, setGood] = useState<MarketGoodType>(initialGood ?? 'health');
  const [source, setSource] = useState<BuySource | null>(null);
  const [want, setWant] = useState<number | null>(null);
  const offers = buyOffers(state, role, good);
  const offer = offers.find((o) => o.source === source && !o.lock) ?? null;
  const qty = offer ? Math.min(want ?? offer.max, offer.max) : 0;
  const me = state.players[role];
  const pop = getPopulation(state, role as 'working' | 'middle');
  return (
    <SheetFrame
      kicker={`Basic action · you have ${me.money}₻`}
      title="Buy goods or services"
      onClose={onClose}
      onBack={onBack}
      foot={
        <>
          {offer && (
            <Stepper label={`${GOOD_META[good].name} to buy`} value={qty} min={1} max={offer.max} onChange={setWant} />
          )}
          {offer && discard}
          <button
            type="button"
            className="heg-btn heg-btn-gold heg-ph-cta"
            disabled={!offer}
            onClick={() => offer && onConfirm({ kind: 'buy_goods', good, source: offer.source, qty })}
          >
            {offer ? `Buy ${qty} ${GOOD_META[good].name} for ${qty * offer.price}₻` : 'Choose a seller'}
          </button>
        </>
      }
    >
      <div className="heg-ph-seg" role="group" aria-label="Goods">
        {GOODS.map((g) => (
          <button
            key={g}
            type="button"
            className={g === good ? 'on' : ''}
            aria-pressed={g === good}
            onClick={() => {
              setGood(g);
              setSource(null);
              setWant(null);
            }}
          >
            <Icon src={RES[g]} alt="" />
            {GOOD_META[g].name}
          </button>
        ))}
      </div>
      <p className="heg-ph-note">
        You have {me.goods[good]} and need {pop} (your population){' '}
        {good === 'food' ? 'in every Production phase.' : 'to use it as a free action.'}
      </p>
      <div className="heg-ph-rows">
        {offers.map((o) => (
          <Row
            key={o.source}
            title={`${o.name} · ${o.price}₻ each`}
            detail={o.stock === null ? `Never runs out · up to ${o.max}` : `${o.stock} in stock · up to ${o.max}`}
            lock={o.lock}
            on={offer?.source === o.source}
            disabled={Boolean(o.lock)}
            onClick={() => {
              setSource(o.source);
              setWant(null);
            }}
          />
        ))}
      </div>
    </SheetFrame>
  );
};

const ChooseSheet: React.FC<{
  def: PhoneActionDef;
  prefix?: string;
  discard: React.ReactNode;
  onConfirm: (payload: BasicActionPayload | FreeActionPayload) => void;
  onClose: () => void;
  onBack?: () => void;
}> = ({ def, prefix, discard, onConfirm, onClose, onBack }) => {
  const options = prefix ? def.options.filter((o) => o.id === prefix || o.id.startsWith(`${prefix}:`)) : def.options;
  const [sel, setSel] = useState<string | null>(options.length === 1 && !options[0].lock ? options[0].id : null);
  const chosen = options.find((o) => o.id === sel && !o.lock) ?? null;
  return (
    <SheetFrame
      kicker={def.free ? 'Free action · keeps your card' : 'Basic action · discards a card'}
      title={def.label}
      onClose={onClose}
      onBack={onBack}
      foot={
        <>
          {!def.free && chosen && discard}
          <button type="button" className="heg-btn heg-btn-gold heg-ph-cta" disabled={!chosen} onClick={() => chosen && onConfirm(chosen.payload)}>
            {chosen ? chosen.confirm : options.some((o) => !o.lock) ? 'Choose one above' : 'Not available now'}
          </button>
        </>
      }
    >
      <p className="heg-ph-note">{def.sub}.</p>
      {options.length === 0 && <p className="heg-ph-note">{def.empty}</p>}
      <div className="heg-ph-rows">
        {options.map((o) => (
          <Row key={o.id} title={o.title} detail={o.detail} img={o.img} lock={o.lock} on={chosen?.id === o.id} disabled={Boolean(o.lock)} onClick={() => setSel(o.id)} />
        ))}
      </div>
    </SheetFrame>
  );
};

const PolicySheet: React.FC<{
  state: HegemonyState;
  pid: PolicyId;
  role: RoleId;
  canAct: boolean;
  discard: React.ReactNode;
  onConfirm: (a: BasicActionPayload) => void;
  onClose: () => void;
  onBack?: () => void;
}> = ({ state, pid, role, canAct, discard, onConfirm, onClose, onBack }) => {
  const def = POLICY_DEFS[pid];
  const [target, setTarget] = useState<PolicySection | null>(null);
  const [now, setNow] = useState(false);
  const bill = state.proposedBills.find((b) => b.policyId === pid);
  const influence = state.players[role].goods.influence;
  const agenda = state.playerCount === 4 && role === 'state' ? state.stateAgenda?.targets[pid] : undefined;
  return (
    <SheetFrame
      kicker={`Policy ${def.number} · ${def.axisLeft} (A) to ${def.axisRight} (C)`}
      title={def.name}
      onClose={onClose}
      onBack={onBack}
      foot={
        canAct ? (
          <>
            {target && (
              <button
                type="button"
                className={`heg-ph-check${now ? ' on' : ''}`}
                role="checkbox"
                aria-checked={now}
                disabled={influence < 1}
                onClick={() => setNow(!now)}
              >
                <i aria-hidden="true">{now ? '✓' : ''}</i>
                <span>
                  Vote right now for 1 Influence
                  <small>{influence < 1 ? 'You have no Influence' : `You have ${influence}. Otherwise it is voted on after Production.`}</small>
                </span>
              </button>
            )}
            {target && discard}
            <button
              type="button"
              className="heg-btn heg-btn-gold heg-ph-cta"
              disabled={!target}
              onClick={() => target && onConfirm({ kind: 'propose_bill', policyId: pid, target, immediateVote: now && influence >= 1 })}
            >
              {target ? `Propose ${def.number}${target}${now ? ' and vote now' : ''}` : 'Choose a section to propose'}
            </button>
          </>
        ) : undefined
      }
    >
      {bill && (
        <p className="heg-ph-note is-gold">
          {state.players[bill.proposer].name} proposed {def.number}
          {bill.target}. It is voted on after Production.
        </p>
      )}
      <div className="heg-ph-rows">
        {SECTIONS.map((sec) => {
          const cur = state.policies[pid] === sec;
          const lock = cur ? null : billLock(state, role, pid, sec);
          return (
            <Row
              key={sec}
              title={
                <>
                  {def.sections[sec].title}
                  {cur && <mark>In force</mark>}
                  {agenda === sec && <mark className="agenda">Your agenda</mark>}
                </>
              }
              detail={def.sections[sec].summary}
              lock={canAct ? lock : null}
              on={target === sec}
              disabled={!canAct || cur || Boolean(lock)}
              onClick={() => setTarget(sec)}
            />
          );
        })}
      </div>
      {canAct && <p className="heg-ph-note">A bill that passes gives its proposer 3 VP, and 1 VP to every class that helped.</p>}
    </SheetFrame>
  );
};

const ElectionSheet: React.FC<{
  state: HegemonyState;
  voter: RoleId | null;
  mutate: (fn: (s: HegemonyState) => HegemonyState) => void;
  onPeek: () => void;
}> = ({ state, voter, mutate, onPeek }) => {
  const el = state.activeElection!;
  const [stance, setStance] = useState<'favor' | 'against'>(voter ? el.stances[voter] : 'favor');
  const [bid, setBid] = useState(0);
  const def = POLICY_DEFS[el.policyId];
  const infl = voter ? state.players[voter].goods.influence : 0;
  const shown = voter
    ? getElectionTally(state, {
        ...el,
        stances: { ...el.stances, [voter]: stance },
        influenceBids: { ...el.influenceBids, [voter]: bid },
      })
    : getElectionTally(state, el);
  const waiting = state.turnOrder.filter((r) => !el.confirmedRoles.includes(r));
  const cubeCount = voter && voter !== 'state' ? el.drawnCubes.filter((c) => c === voter).length : 0;
  return (
    <SheetFrame
      kicker={el.immediate ? 'Immediate vote' : 'Elections'}
      title={`${def.name}: ${el.fromSection} → ${el.targetSection}`}
      aside={
        <button type="button" className="heg-btn heg-ph-peek" onClick={onPeek}>
          Peek Board
        </button>
      }
      foot={
        voter ? (
          <>
            <div className="heg-ph-two">
              <button type="button" className={`heg-btn${stance === 'favor' ? ' heg-btn-gold' : ''}`} aria-pressed={stance === 'favor'} onClick={() => setStance('favor')}>
                👍 In favor
              </button>
              <button
                type="button"
                className={`heg-btn${stance === 'against' ? ' heg-btn-gold' : ''}`}
                aria-pressed={stance === 'against'}
                disabled={voter === el.proposer}
                onClick={() => setStance('against')}
              >
                👎 Against
              </button>
            </div>
            <Stepper label={`Influence to spend (${infl} left)`} value={bid} min={0} max={infl} onChange={setBid} />
            <button type="button" className="heg-btn heg-btn-gold heg-ph-cta" onClick={() => mutate((s) => submitElectionVote(s, voter, stance, bid))}>
              Vote {stance === 'favor' ? 'in favor' : 'against'}
              {bid > 0 ? ` with ${bid} Influence` : ''}
            </button>
          </>
        ) : (
          <button type="button" className="heg-btn heg-ph-cta" onClick={() => mutate(forceResolveElection)}>
            Count the votes without them
          </button>
        )
      }
    >
      <div className="heg-ph-change">
        <div>
          <small>Now {def.number}{el.fromSection}</small>
          {def.sections[el.fromSection].summary}
        </div>
        <div className="to">
          <small>If it passes {def.number}{el.targetSection}</small>
          {def.sections[el.targetSection].summary}
        </div>
      </div>
      <p className="heg-ph-note">
        Proposed by <strong style={{ color: ROLE_META[el.proposer].accent }}>{state.players[el.proposer].name}</strong>. Five cubes drawn from the voting bag:
      </p>
      <div className="heg-ph-cubes">
        {el.drawnCubes.map((c, i) => (
          <span key={i} className="heg-vote-cube" style={{ background: ROLE_META[c].color, opacity: c === 'middle' && state.playerCount === 2 ? 0.35 : 1 }}>
            {ROLE_META[c].shortName[0]}
          </span>
        ))}
      </div>
      <div className="heg-ph-tally">
        <span className="yes">In favor {shown.favor}</span>
        <span className="no">Against {shown.against}</span>
      </div>
      {voter ? (
        <>
          <p className="heg-ph-note">
            <strong style={{ color: ROLE_META[voter].accent }}>{state.players[voter].name}</strong>, your stance
            {cubeCount ? ` also decides your ${plural(cubeCount, 'cube')}` : ''}. The count above includes your choice.
            {shown.favor === shown.against && ' A tie passes only if the proposer can pay 1 Influence.'}
          </p>
          {voter === el.proposer && <p className="heg-ph-note">It is your bill, so you vote in favor.</p>}
        </>
      ) : (
        <p className="heg-ph-note">Waiting for {waiting.map((r) => state.players[r].name).join(' and ')} to vote.</p>
      )}
    </SheetFrame>
  );
};

// ---------------------------------------------------------------- The phone table

export interface HegemonyPhoneProps {
  state: HegemonyState;
  /** Class whose hand and board this phone shows. */
  viewedRole: RoleId;
  canAct: boolean;
  isSettingUp: boolean;
  /** Set in online rooms: the only class this phone may vote for. */
  onlineRole: RoleId | null;
  isOnline: boolean;
  selectedCardId: string | null;
  onSelectCard: (id: string) => void;
  mutate: (fn: (s: HegemonyState) => HegemonyState) => void;
  menu: React.ReactNode;
  showLog: boolean;
  setShowLog: (v: boolean) => void;
  onOpenAid: (role: RoleId) => void;
  onZoom: (title: string, url: string) => void;
  onPlayAgain: () => void;
  onBackHome: () => void;
}

export const HegemonyPhone: React.FC<HegemonyPhoneProps> = ({
  state,
  viewedRole,
  canAct,
  isSettingUp,
  onlineRole,
  isOnline,
  selectedCardId,
  onSelectCard,
  mutate,
  menu,
  showLog,
  setShowLog,
  onOpenAid,
  onZoom,
  onPlayAgain,
  onBackHome,
}) => {
  const [tab, setTab] = useState<PhoneTab>('class');
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [jobFilter, setJobFilter] = useState<'all' | 'open' | 'capitalist' | 'middle' | 'state'>('all');
  const [peeked, setPeeked] = useState<string | null>(null);

  const activeRole = getActiveRole(state);
  const me = state.players[viewedRole];
  const meta = ROLE_META[viewedRole];
  const card = me.hand.find((c) => c.id === selectedCardId) ?? me.hand[0] ?? null;
  const defs = useMemo(() => (canAct ? phoneActions(state, activeRole) : []), [state, canAct, activeRole]);
  const defOf = (key: ActionKey) => defs.find((d) => d.key === key);
  const freeLeft = canAct && !me.usedFreeActionThisTurn;

  // A choice sheet belongs to one turn of one class; information sheets may stay open.
  const turnKey = `${state.round}.${state.actionTurn}.${state.phase}.${activeRole}`;
  useEffect(() => {
    setSheet((s) => (s && ['company', 'standings', 'pile', 'card'].includes(s.k) ? s : null));
  }, [turnKey, canAct]);

  const el = state.activeElection;
  const voter: RoleId | null = !el
    ? null
    : isOnline
    ? onlineRole && !el.confirmedRoles.includes(onlineRole)
      ? onlineRole
      : null
    : state.turnOrder.find((r) => !state.players[r].isAi && !el.confirmedRoles.includes(r)) ?? null;

  const pendingKey = el
    ? `vote.${state.round}.${el.policyId}.${el.targetSection}.${voter}`
    : state.phase === 'action'
    ? null
    : `${state.phase}.${state.round}`;
  const pendingName = el ? 'Vote' : state.phase === 'production' ? 'Ledger' : state.phase === 'scoring' ? 'Scores' : 'Results';
  const pendingOpen = Boolean(pendingKey) && peeked !== pendingKey;
  const peek = () => setPeeked(pendingKey);

  const doBasic = (a: BasicActionPayload) => {
    if (!card) return;
    setSheet(null);
    mutate((s) => performBasicAction(s, activeRole, card.id, a));
  };
  const doFree = (a: FreeActionPayload) => {
    setSheet(null);
    mutate((s) => performFreeAction(s, activeRole, a));
  };
  const openAction = (key: ActionKey, back?: Sheet) => {
    if (key === 'assign_workers') setSheet({ k: 'assign', back });
    else if (key === 'buy_goods') setSheet({ k: 'buy', back });
    else setSheet({ k: 'choose', key, back });
  };
  const close = () => setSheet(null);
  const backTo = (b?: Sheet) => (b ? () => setSheet(b) : undefined);
  const discard = <DiscardPicker hand={me.hand} selectedId={card?.id ?? null} onSelect={onSelectCard} />;

  // -------------------------------------------------------------- Prompt
  let prompt: string;
  if (isSettingUp) prompt = 'Setting the table…';
  else if (el) prompt = voter ? `Vote on ${POLICY_DEFS[el.policyId].name}: ${el.fromSection} → ${el.targetSection}` : 'Waiting for the other votes';
  else if (state.phase === 'production') prompt = `Round ${state.round} production is done`;
  else if (state.phase === 'scoring') prompt = `Round ${state.round} has been scored`;
  else if (state.phase === 'game_over') prompt = 'The game is over';
  else if (canAct)
    prompt = freeLeft ? 'Your turn: play a card or discard it' : 'Free action done. Now play or discard a card';
  else prompt = `Waiting for ${state.players[activeRole].name}…`;

  // -------------------------------------------------------------- Tabs
  const TABS: Array<{ id: PhoneTab; label: string }> = [
    { id: 'class', label: 'My Class' },
    { id: 'jobs', label: 'Jobs' },
    { id: 'policies', label: 'Policies' },
    { id: 'market', label: 'Market' },
    ...(state.playerCount === 4 ? [{ id: 'state' as const, label: 'State' }] : []),
  ];
  const dot = (t: PhoneTab) => defs.some((d) => d.tab === t && !actionLock(d));
  const activeTab = TABS.some((t) => t.id === tab) ? tab : 'class';
  const tabActions = defs.filter((d) => d.tab === activeTab && !actionLock(d));

  const standing = (r: RoleId) => {
    const p = state.players[r];
    return (
      <>
        {r === 'capitalist' ? (
          <>
            <span>Revenue <b>{p.revenue}₻</b></span>
            <span>Capital <b>{p.money}₻</b></span>
            <span>Wealth level <b>{p.wealthTrackPos}</b></span>
          </>
        ) : (
          <span>{r === 'state' ? 'Treasury' : 'Money'} <b>{p.money}₻</b></span>
        )}
        <span>Influence <b>{p.goods.influence}</b></span>
        {(r === 'working' || r === 'middle') && (
          <>
            <span>Population <b>{getPopulation(state, r)}</b></span>
            <span>Workers <b>{getTotalWorkersForClass(state, r)}</b></span>
            <span>Prosperity <b>{p.prosperity}</b></span>
          </>
        )}
        {r === 'working' && <span>Unions <b>{p.unions.length}</b></span>}
        {r !== 'state' && <span>Cubes in reserve <b>{p.votingCubesReserve}</b></span>}
        <span>Bill markers <b>{p.billMarkers}/3</b></span>
        <span>Cards <b>{p.hand.length}</b></span>
        <span className={p.loans ? 'bad' : ''}>Loans <b>{p.loans}</b></span>
      </>
    );
  };

  const goodsLine = (r: RoleId) => {
    const p = state.players[r];
    return GOODS.map((g) => (
      <span key={g}>
        <Icon src={RES[g]} alt={GOOD_META[g].name} />
        <b>{p.goods[g]}</b>
        {r !== 'working' && ` at ${p.prices[g]}₻`}
      </span>
    ));
  };

  const classTab = () => (
    <>
      <div className="heg-ph-facts">{standing(viewedRole)}</div>
      {viewedRole === 'capitalist' && me.wealthTrackPos < CAPITALIST_WEALTH_THRESHOLDS.length - 1 && (
        <p className="heg-ph-note">
          Next wealth level at {CAPITALIST_WEALTH_THRESHOLDS[me.wealthTrackPos + 1]}₻ Capital. Revenue becomes Capital after corporate tax.
        </p>
      )}
      {viewedRole !== 'state' && (
        <>
          <h4>Goods{viewedRole === 'working' ? '' : ' and prices'}</h4>
          <div className="heg-ph-goods">
            {GOODS.map((g) => (
              <div key={g}>
                <Icon src={RES[g]} alt="" />
                <span>{GOOD_META[g].name}</span>
                <b>
                  {me.goods[g]}
                  {viewedRole !== 'working' && <small> of {getStorageCap(me, g)}</small>}
                </b>
                {viewedRole !== 'working' && <em>{me.prices[g]}₻</em>}
              </div>
            ))}
          </div>
        </>
      )}
      {viewedRole === 'state' && (
        <>
          <h4>Legitimacy</h4>
          {legitimacy()}
        </>
      )}
      {viewedRole === 'working' && (
        <>
          <h4>Trade unions (4 workers in one industry)</h4>
          <div className="heg-ph-unions">
            {INDUSTRIES.map((ind) => {
              const has = me.unions.includes(ind);
              const n = getWorkersInIndustry(state, 'working', ind);
              return (
                <div key={ind} className={has ? 'has' : n >= 4 ? 'ready' : ''}>
                  <span>{INDUSTRY_META[ind].name}</span>
                  <b>{has ? '✊' : `${n}/4`}</b>
                </div>
              );
            })}
          </div>
        </>
      )}
      <h4>Cards and boards</h4>
      <div className="heg-ph-two">
        <button type="button" className="heg-btn" onClick={() => setSheet({ k: 'pile', which: 'deck' })}>
          <Layers size={16} /> Deck {me.deck.length}
        </button>
        <button type="button" className="heg-btn" onClick={() => setSheet({ k: 'pile', which: 'discard' })}>
          <Layers size={16} /> Discards {me.discard.length}
        </button>
        <button type="button" className="heg-btn" onClick={() => onZoom(`${meta.name} player board`, HEGEMONY_ASSETS.mats[viewedRole])}>
          <ZoomIn size={16} /> My board
        </button>
        <button type="button" className="heg-btn" onClick={() => onOpenAid(viewedRole)}>
          <BookOpen size={16} /> Player aid
        </button>
      </div>
    </>
  );

  const pubLimit = getPublicSectorLimit(state.policies);
  const companies = (owner: RoleId) => {
    let list = state.companies.filter((c) => c.owner === owner);
    if (owner === 'state') list = list.slice(0, Math.max(pubLimit, 3));
    if (jobFilter === 'open') list = list.filter((c) => c.active && !c.automated && (needsWorkers(c) > 0 || (c.middleBonusWcSkill && !c.bonusWorker)));
    return list;
  };
  const companySection = (owner: RoleId, title: string, extra: CompanyInstance[] = []) => {
    const list = [...companies(owner), ...extra];
    if (!list.length) return null;
    return (
      <React.Fragment key={owner}>
        <h4 style={{ color: ROLE_META[owner].accent }}>
          {title} <small>{list.filter(isCompanyOperational).length} of {list.length} running</small>
        </h4>
        {list.map((c) => (
          <CompanyRow key={c.uid} state={state} co={c} onOpen={() => setSheet({ k: 'company', uid: c.uid })} />
        ))}
      </React.Fragment>
    );
  };

  const jobsTab = () => {
    const coops = companies('working');
    const pool: Array<{ key: string; w: WorkerToken; n: number }> = [];
    for (const w of state.unemployedWorkers) {
      const key = `${w.owner}:${w.skill}`;
      const g = pool.find((x) => x.key === key);
      if (g) g.n += 1;
      else pool.push({ key, w, n: 1 });
    }
    return (
      <>
        <h4>
          Unemployed <small>{state.demonstrationActive ? '✊ Demonstration' : `${state.unemployedWorkers.length} workers`}</small>
        </h4>
        <div className="heg-ph-pool">
          {!pool.length && <p className="heg-ph-note">Everyone has a job.</p>}
          {pool.map(({ key, w, n }) => {
            const mine = canAct && w.owner === activeRole;
            const inner = (
              <>
                <img src={workerSprite(w)} alt="" draggable={false} />
                <span>
                  {n} {INDUSTRY_META[w.skill].name}
                  <small>{ROLE_META[w.owner].shortName}</small>
                </span>
              </>
            );
            return mine ? (
              <button
                key={key}
                type="button"
                style={{ borderColor: ROLE_META[w.owner].color }}
                onClick={() =>
                  setSheet({ k: 'assign', workerId: openCompaniesFor(state, { worker: w, from: null }).length ? w.id : undefined })
                }
              >
                {inner}
              </button>
            ) : (
              <div key={key} style={{ borderColor: ROLE_META[w.owner].color }}>
                {inner}
              </div>
            );
          })}
        </div>
        <div className="heg-ph-seg is-sticky" role="group" aria-label="Which companies">
          {(
            [
              ['all', 'All'],
              ['open', 'Open jobs'],
              ['capitalist', 'Capital'],
              ...(state.playerCount >= 3 ? [['middle', 'Middle']] : []),
              ['state', 'Public'],
            ] as Array<[typeof jobFilter, string]>
          ).map(([id, label]) => (
            <button key={id} type="button" className={jobFilter === id ? 'on' : ''} aria-pressed={jobFilter === id} onClick={() => setJobFilter(id)}>
              {label}
            </button>
          ))}
        </div>
        <p className="heg-ph-note">Minimum wage L{getMinWageLevel(state.policies)}. Tap a company for details and actions.</p>
        {(jobFilter === 'all' || jobFilter === 'open' || jobFilter === 'capitalist') && companySection('capitalist', 'Capitalist companies')}
        {(jobFilter === 'all' || jobFilter === 'open' || jobFilter === 'middle') && companySection('middle', coops.length ? 'Middle class and co-ops' : 'Middle class firms', coops)}
        {(jobFilter === 'all' || jobFilter === 'open' || jobFilter === 'state') && companySection('state', 'Public sector')}
      </>
    );
  };

  const policiesTab = () => (
    <>
      {POLICY_ORDER.map((pid) => {
        const def = POLICY_DEFS[pid];
        const bill = state.proposedBills.find((b) => b.policyId === pid);
        const cur = state.policies[pid];
        return (
          <button key={pid} type="button" className="heg-ph-policy" style={{ '--pol-color': def.color } as React.CSSProperties} onClick={() => setSheet({ k: 'policy', pid })}>
            <span className="heg-ph-policy-name">
              <strong>
                {def.number}. {def.name}
              </strong>
              <small>{bill ? `${state.players[bill.proposer].name} proposes ${bill.target}` : def.sections[cur].summary}</small>
            </span>
            <span className="heg-ph-abc">
              {SECTIONS.map((s) => (
                <i
                  key={s}
                  className={`${cur === s ? 'on' : ''}${bill?.target === s ? ' bill' : ''}`}
                  style={bill?.target === s ? { borderColor: ROLE_META[bill.proposer].color } : undefined}
                >
                  {s}
                </i>
              ))}
            </span>
          </button>
        );
      })}
      <h4>
        Voting bag <small>{state.votingBag.working + state.votingBag.middle + state.votingBag.capitalist} cubes, 5 drawn per vote</small>
      </h4>
      <div className="heg-ph-facts">
        {CIVIC.map((r) => (
          <span key={r} style={{ borderColor: ROLE_META[r].color }}>
            {ROLE_META[r].shortName} <b>{state.votingBag[r]}</b>
          </span>
        ))}
      </div>
    </>
  );

  const isBuyer = viewedRole === 'working' || viewedRole === 'middle';
  const marketTab = () => (
    <>
      {GOODS.map((g) => {
        const off = state.exportCard.offers[g];
        const canExportKind = viewedRole !== 'working' && (viewedRole !== 'state' || g === 'health' || g === 'education');
        return (
          <div key={g} className="heg-ph-good">
            <div className="heg-ph-good-head">
              <Icon src={RES[g]} alt="" />
              <strong>{GOOD_META[g].name}</strong>
              {viewedRole !== 'state' && <small>you have {me.goods[g]}</small>}
            </div>
            <div className="heg-ph-sellers">
              {sellersOf(state, g).map((s) => (
                <span key={s.source}>
                  {s.source === 'public' ? 'Public' : s.source === 'foreign' ? 'Import' : ROLE_META[s.source].shortName}{' '}
                  <b>
                    {s.stock !== null && `${s.stock} at `}
                    {s.price}₻
                  </b>
                </span>
              ))}
              <span>
                Export {off.qty} <b>→ {off.payout}₻</b>
              </span>
            </div>
            {canAct && (isBuyer || canExportKind) && (
              <div className="heg-ph-good-acts">
                {isBuyer && (
                  <button type="button" className="heg-btn" onClick={() => setSheet({ k: 'buy', good: g })}>
                    Buy
                  </button>
                )}
                {canExportKind && (
                  <button type="button" className="heg-btn" onClick={() => setSheet({ k: 'choose', key: 'export_goods', prefix: g })}>
                    Export
                  </button>
                )}
              </div>
            )}
          </div>
        );
      })}
      <p className="heg-ph-note">
        <Icon src={RES.influence} alt="" /> Public Services also hold {state.publicServices.influence} Influence.
      </p>
      <h4>Business deals <small>Capitalist only</small></h4>
      {!state.businessDeals.length && <p className="heg-ph-note">None while trade is protectionist (6A).</p>}
      <div className="heg-ph-rows">
        {state.businessDeals.map((d) => (
          <Row
            key={d.id}
            title={d.name}
            detail={`${Object.entries(d.goods).map(([g, n]) => `${n} ${GOOD_META[g as MarketGoodType].name}`).join(' + ')} for ${
              d.cost + (state.policies.foreignTrade === 'C' ? 0 : d.tariff)
            }₻`}
            disabled={!canAct || activeRole !== 'capitalist'}
            onClick={() => setSheet({ k: 'choose', key: 'business_deal', prefix: d.id })}
          />
        ))}
      </div>
      {(['capitalist', 'middle'] as const)
        .filter((r) => state.turnOrder.includes(r))
        .sort((a) => (a === viewedRole ? -1 : 0))
        .map((r) => (
          <React.Fragment key={r}>
            <h4 style={{ color: ROLE_META[r].accent }}>Companies for sale <small>{ROLE_META[r].name} only</small></h4>
            <div className="heg-ph-rows">
              {(r === 'capitalist' ? state.capitalistMarket : state.middleMarket).map((m) => (
                <Row
                  key={m.id}
                  img={m.image}
                  title={`${m.name} · ${m.cost}₻`}
                  detail={`+${m.baseOutput} ${GOOD_META[m.produces].name} · ${
                    m.automated ? 'no workers needed' : m.slots.map((s) => INDUSTRY_META[s].short).join(' + ')
                  }`}
                  disabled={!canAct || activeRole !== r}
                  onClick={() => setSheet({ k: 'choose', key: 'build_company', prefix: m.id })}
                />
              ))}
            </div>
          </React.Fragment>
        ))}
    </>
  );

  function legitimacy() {
    const leg = state.players.state.legitimacy;
    return (
      <div className="heg-ph-legit">
        {CIVIC.map((r) => (
          <div key={r}>
            <span style={{ color: ROLE_META[r].accent }}>{ROLE_META[r].shortName}</span>
            <i>
              <u style={{ width: `${leg[r] * 10}%`, background: ROLE_META[r].color }} />
            </i>
            <b>{leg[r]}</b>
          </div>
        ))}
      </div>
    );
  }

  const stateTab = () => (
    <>
      <div className="heg-ph-facts">
        <span>Treasury <b>{getStateTreasury(state)}₻</b></span>
        <span>Tax multiplier <b>×{computeTaxMultiplier(state.policies)}</b></span>
        <span>Public companies <b>{pubLimit}</b></span>
      </div>
      <h4>Events</h4>
      {!state.stateEvents.length && <p className="heg-ph-note">No open events.</p>}
      <div className="heg-ph-rows">
        {state.stateEvents.map((ev) => (
          <Row
            key={ev.id}
            title={ev.title}
            detail={`${ev.description} ${ev.actionCostMoney}₻${
              ev.actionCostGood ? ` + ${ev.actionCostGood.qty} ${GOOD_META[ev.actionCostGood.good].name}` : ''
            } for +${ev.rewardVp} VP.`}
            disabled={!canAct || activeRole !== 'state'}
            onClick={() => setSheet({ k: 'choose', key: 'state_event', prefix: ev.id })}
          />
        ))}
      </div>
      {state.stateAgenda && (
        <>
          <h4>Agenda: {state.stateAgenda.title}</h4>
          <div className="heg-ph-facts">
            {(Object.entries(state.stateAgenda.targets) as Array<[PolicyId, PolicySection]>).map(([pid, sec]) => (
              <span key={pid} className={state.policies[pid] === sec ? 'good' : ''}>
                {POLICY_DEFS[pid].name} <b>{sec}{state.policies[pid] === sec ? ' ✓' : ''}</b>
              </span>
            ))}
          </div>
        </>
      )}
      <h4>Legitimacy</h4>
      {legitimacy()}
      <p className="heg-ph-note">At scoring the State gains its two lowest Legitimacy tracks as VP.</p>
    </>
  );

  // -------------------------------------------------------------- Company sheet
  const companySheet = (co: CompanyInstance) => {
    const st = companyStatus(state, co);
    const back: Sheet = { k: 'company', uid: co.uid };
    const has = (key: ActionKey, id: string) => defOf(key)?.options.find((o) => o.id === id);
    const acts: React.ReactNode[] = [];
    const act = (key: ActionKey, label: string, id = co.uid) => {
      const o = has(key, id);
      if (!o) return;
      acts.push(
        <Row key={key} title={label} detail={defOf(key)!.free ? 'Free action' : 'Discards a card'} lock={o.lock} disabled={Boolean(o.lock)} onClick={() => setSheet({ k: 'choose', key, prefix: co.uid, back })} />
      );
    };
    if (canAct && isBuyer) {
      const fit = movableWorkers(state, activeRole).some((m) => m.from?.uid !== co.uid && getOpenSlotForWorker(co, m.worker).open);
      const lock = fit
        ? null
        : !co.active
        ? 'Closed under the fiscal policy'
        : co.automated
        ? 'Runs without workers'
        : needsWorkers(co) === 0 && !(activeRole === 'working' && co.middleBonusWcSkill && !co.bonusWorker)
        ? 'No open slot'
        : 'None of your free workers fits the open slot';
      acts.push(<Row key="assign" title="Send a worker here" detail="Discards a card" lock={lock} disabled={Boolean(lock)} onClick={() => setSheet({ k: 'assign', companyUid: co.uid, back })} />);
    }
    act('strike', 'Call a strike');
    act('extra_shift', 'Run an extra shift');
    const wage = defOf('adjust_wage');
    if (wage?.options.some((o) => o.id.startsWith(`${co.uid}:`))) {
      const lock = me.usedFreeActionThisTurn ? 'Free action already used this turn' : null;
      acts.push(<Row key="wage" title="Set the wage" detail="Free action" lock={lock} disabled={Boolean(lock)} onClick={() => setSheet({ k: 'choose', key: 'adjust_wage', prefix: co.uid, back })} />);
    }
    act('give_bonus', co.strike ? 'Pay a 5₻ bonus and end the strike' : 'Pay a 5₻ bonus');
    act('sell_company', `Sell for ${co.cost}₻`);
    return (
      <SheetFrame kicker={`${ROLE_META[co.owner].name} · ${INDUSTRY_META[co.industry].name}`} title={co.name} onClose={close}>
        <div className="heg-ph-co-hero">
          <img src={co.image} alt="" />
          <div className="heg-ph-facts">
            <span className={st.tone === 'bad' ? 'bad' : st.tone === 'good' ? 'good' : ''}>{st.text}</span>
            <span>
              Makes <b>{output(co)} {GOOD_META[co.produces].name}</b>
            </span>
            {co.machinery && <span>Machinery <b>+{co.machineryBonus}</b></span>}
            {co.middleBonusWcSkill && (
              <span>
                Working bonus <b>+{co.middleBonusOutput ?? 0}</b>
              </span>
            )}
          </div>
        </div>
        {!co.automated && (
          <>
            <h4>Wages</h4>
            <div className="heg-ph-facts">
              {co.wages.map((w, i) => (
                <span key={i} className={co.wageLevel === i + 1 ? 'good' : ''}>
                  L{i + 1} <b>{w}₻</b>
                </span>
              ))}
            </div>
            <h4>Workers</h4>
            <div className="heg-ph-facts">
              {[...co.workers, ...(co.bonusWorker ? [co.bonusWorker] : [])].map((w) => (
                <span key={w.id} style={{ borderColor: ROLE_META[w.owner].color }}>
                  <img src={workerSprite(w)} alt="" className="heg-ph-icon" /> {ROLE_META[w.owner].shortName} {INDUSTRY_META[w.skill].name}
                  {w.committed ? ' · committed' : ''}
                </span>
              ))}
              {emptySlots(co).map((s, i) => (
                <span key={`e${i}`} className="open">
                  Open: {s === 'unskilled' ? 'any worker' : INDUSTRY_META[s].name}
                </span>
              ))}
              {co.middleBonusWcSkill && !co.bonusWorker && (
                <span className="open">
                  Open bonus: Working {co.middleBonusWcSkill === 'unskilled' ? '(any)' : INDUSTRY_META[co.middleBonusWcSkill].name}
                </span>
              )}
            </div>
          </>
        )}
        {acts.length > 0 && (
          <>
            <h4>Your actions here</h4>
            <div className="heg-ph-rows">{acts}</div>
          </>
        )}
      </SheetFrame>
    );
  };

  // -------------------------------------------------------------- Whichever sheet is open
  const renderSheet = () => {
    if (!sheet) return null;
    const actSheet = ['play', 'list', 'choose', 'assign', 'buy'].includes(sheet.k);
    if (actSheet && (!canAct || !card)) return null;
    switch (sheet.k) {
      case 'play':
        return (
          <SheetFrame
            kicker={card.subtitle}
            title={card.title}
            onClose={close}
            foot={
              <button
                type="button"
                className="heg-btn heg-btn-gold heg-ph-cta"
                onClick={() => {
                  setSheet(null);
                  mutate((s) => playActionCardEffect(s, activeRole, card.id));
                }}
              >
                <Sparkles size={17} /> Play this card
              </button>
            }
          >
            <p className="heg-ph-cardtext">{card.effectText}</p>
            <p className="heg-ph-note">
              Playing the card takes your turn.{freeLeft && defs.some((d) => d.free && !actionLock(d)) ? ' You still have a free action you can take first.' : ''}
            </p>
          </SheetFrame>
        );
      case 'list': {
        const list = defs.filter((d) => d.free === sheet.free);
        const usedUp = sheet.free && me.usedFreeActionThisTurn;
        return (
          <SheetFrame
            kicker={sheet.free ? 'One per turn, keeps your card' : `Discards ${card.title}, takes your turn`}
            title={sheet.free ? 'Free actions' : 'Basic actions'}
            onClose={close}
          >
            {usedUp && <p className="heg-ph-note is-gold">You already took your free action this turn.</p>}
            {!list.length && <p className="heg-ph-note">You have no loan to pay off, so there is no free action for you now.</p>}
            <div className="heg-ph-rows">
              {[...list]
                .sort((a, b) => Number(Boolean(actionLock(a))) - Number(Boolean(actionLock(b))))
                .map((d) => (
                  <Row key={d.key} title={d.label} detail={d.sub} lock={usedUp ? null : actionLock(d)} disabled={usedUp || !d.options.length} onClick={() => openAction(d.key, sheet)} />
                ))}
            </div>
          </SheetFrame>
        );
      }
      case 'choose': {
        if (sheet.key === 'propose_bill') {
          // Bills are chosen policy by policy, so each one can show what it changes.
          return (
            <SheetFrame kicker="Basic action · discards a card" title="Propose a bill" onClose={close} onBack={backTo(sheet.back)}>
              <p className="heg-ph-note">{defOf('propose_bill')?.sub}. Choose the policy to change.</p>
              <div className="heg-ph-rows">
                {POLICY_ORDER.map((pid) => {
                  const def = POLICY_DEFS[pid];
                  const locks = SECTIONS.filter((s) => s !== state.policies[pid]).map((s) => billLock(state, activeRole, pid, s));
                  const lock = locks.every(Boolean) ? locks.find((l) => l && !l.startsWith('Policies')) ?? locks[0] : null;
                  return (
                    <Row
                      key={pid}
                      title={`${def.number}. ${def.name}: now ${state.policies[pid]}`}
                      detail={def.sections[state.policies[pid]].summary}
                      lock={lock}
                      disabled={Boolean(lock)}
                      onClick={() => setSheet({ k: 'policy', pid, back: sheet })}
                    />
                  );
                })}
              </div>
            </SheetFrame>
          );
        }
        const def = defOf(sheet.key);
        if (!def) return null;
        if (!sheet.prefix && (sheet.key === 'adjust_wage' || sheet.key === 'adjust_price') && def.options.length) {
          // Three levels each: first which company or good, then the level.
          const ids = [...new Set(def.options.map((o) => o.id.split(':')[0]))];
          return (
            <SheetFrame kicker="Free action · keeps your card" title={def.label} onClose={close} onBack={backTo(sheet.back)}>
              <p className="heg-ph-note">{def.sub}.</p>
              <div className="heg-ph-rows">
                {ids.map((id) => {
                  const mine = def.options.filter((o) => o.id.startsWith(`${id}:`));
                  const free = mine.filter((o) => !o.lock);
                  return (
                    <Row
                      key={id}
                      img={mine[0].img}
                      title={mine[0].title.split(':')[0]}
                      detail={mine[0].detail.split('. ')[0]}
                      lock={free.length ? null : me.usedFreeActionThisTurn ? mine[0].lock : 'No other level is legal'}
                      disabled={!free.length}
                      onClick={() => setSheet({ k: 'choose', key: sheet.key, prefix: id, back: sheet })}
                    />
                  );
                })}
              </div>
            </SheetFrame>
          );
        }
        return (
          <ChooseSheet
            key={`${sheet.key}.${sheet.prefix ?? ''}`}
            def={def}
            prefix={sheet.prefix}
            discard={discard}
            onConfirm={(p) => (def.free ? doFree(p as FreeActionPayload) : doBasic(p as BasicActionPayload))}
            onClose={close}
            onBack={backTo(sheet.back)}
          />
        );
      }
      case 'assign':
        return (
          <AssignSheet
            state={state}
            role={activeRole}
            initialWorker={sheet.workerId}
            initialCompany={sheet.companyUid}
            discard={discard}
            onConfirm={(assignments) => doBasic({ kind: 'assign_workers', assignments })}
            onClose={close}
            onBack={backTo(sheet.back)}
          />
        );
      case 'buy':
        return (
          <BuySheet state={state} role={activeRole} initialGood={sheet.good} discard={discard} onConfirm={doBasic} onClose={close} onBack={backTo(sheet.back)} />
        );
      case 'policy':
        return (
          <PolicySheet
            key={sheet.pid}
            state={state}
            pid={sheet.pid}
            role={viewedRole}
            canAct={canAct && Boolean(card)}
            discard={discard}
            onConfirm={doBasic}
            onClose={close}
            onBack={backTo(sheet.back)}
          />
        );
      case 'company': {
        const co = state.companies.find((c) => c.uid === sheet.uid);
        return co ? companySheet(co) : null;
      }
      case 'card': {
        const c = me.hand.find((x) => x.id === sheet.id);
        return c ? (
          <SheetFrame kicker={c.subtitle} title={c.title} onClose={close}>
            <p className="heg-ph-cardtext">{c.effectText}</p>
          </SheetFrame>
        ) : null;
      }
      case 'standings':
        return (
          <SheetFrame kicker={`Round ${state.round} of 5`} title="Class standings" onClose={close}>
            {state.turnOrder.map((r) => (
              <div key={r} className="heg-ph-player" style={{ borderColor: ROLE_META[r].color, background: ROLE_META[r].bg }}>
                <div>
                  <strong style={{ color: ROLE_META[r].accent }}>{state.players[r].name}</strong>
                  <small>{r === viewedRole ? 'You' : ROLE_META[r].name}</small>
                  <b>★ {state.players[r].vp}</b>
                  <button type="button" className="heg-btn" aria-label={`Look at the ${ROLE_META[r].name} player board`} onClick={() => onZoom(`${ROLE_META[r].name} player board`, HEGEMONY_ASSETS.mats[r])}>
                    <ZoomIn size={17} />
                  </button>
                </div>
                <div className="heg-ph-facts">{standing(r)}</div>
                {r !== 'state' ? (
                  <div className="heg-ph-inline">{goodsLine(r)}</div>
                ) : (
                  <div className="heg-ph-inline">
                    Legitimacy
                    {CIVIC.map((c) => (
                      <span key={c} style={{ color: ROLE_META[c].accent }}>
                        {ROLE_META[c].shortName} <b>{state.players.state.legitimacy[c]}</b>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </SheetFrame>
        );
      case 'pile':
        return (
          <SheetFrame kicker={me.name} title={sheet.which === 'deck' ? `Draw deck (${me.deck.length})` : `Discards (${me.discard.length})`} onClose={close}>
            {sheet.which === 'deck' ? (
              <p className="heg-ph-note">
                {plural(me.deck.length, 'card')} face down. Each round starts with a hand of 7. When the deck runs out, the discards are shuffled into a new one.
              </p>
            ) : me.discard.length === 0 ? (
              <p className="heg-ph-note">No cards played or discarded yet.</p>
            ) : (
              [...me.discard].reverse().map((c, i) => (
                <div key={`${c.id}.${i}`} className="heg-ph-pilecard">
                  <strong>{c.title}</strong>
                  <p>{c.effectText}</p>
                </div>
              ))
            )}
          </SheetFrame>
        );
    }
  };

  const peekButton = (
    <button type="button" className="heg-btn heg-ph-peek" onClick={peek}>
      Peek Board
    </button>
  );

  const renderPending = () => {
    if (!pendingOpen || isSettingUp) return null;
    if (el) return <ElectionSheet key={pendingKey} state={state} voter={voter} mutate={mutate} onPeek={peek} />;
    if (state.phase === 'production' || state.phase === 'scoring') {
      const prod = state.phase === 'production';
      const bills = state.proposedBills.length;
      return (
        <SheetFrame
          kicker={`Round ${state.round} of 5`}
          title={prod ? 'Production and taxes' : 'Scoring'}
          aside={peekButton}
          foot={
            <button
              type="button"
              className="heg-btn heg-btn-gold heg-ph-cta"
              onClick={() => mutate((s) => (s.phase === 'production' ? continueFromProduction(s) : continueFromScoring(s)))}
            >
              {prod ? (bills ? `Vote on ${plural(bills, 'bill')}` : 'Go to scoring') : state.round >= 5 ? 'Count the final scores' : `Start round ${state.round + 1}`}
            </button>
          }
        >
          <div className="heg-ph-ledger">
            {state.lastPhaseSummary.slice(1).map((line, i) => (
              <p key={i} className={line.role === viewedRole ? 'mine' : ''} style={{ borderColor: line.role === 'system' ? '#e8c170' : ROLE_META[line.role].color }}>
                {line.role !== 'system' && <strong style={{ color: ROLE_META[line.role].accent }}>{ROLE_META[line.role].shortName} </strong>}
                {line.text}
              </p>
            ))}
          </div>
        </SheetFrame>
      );
    }
    if (state.phase === 'game_over' && state.finalBreakdown && state.winnerRole) {
      return (
        <SheetFrame
          kicker="After 5 rounds"
          title={`${state.players[state.winnerRole].name} wins`}
          aside={peekButton}
          foot={
            <div className="heg-ph-two">
              <button type="button" className="heg-btn heg-btn-gold" onClick={onPlayAgain}>
                Play again
              </button>
              <button type="button" className="heg-btn" onClick={onBackHome}>
                Back to the hub
              </button>
            </div>
          }
        >
          <p className="heg-ph-trophy">
            <Trophy size={34} color="#fde047" />
          </p>
          {[...state.turnOrder]
            .sort((a, b) => state.players[b].vp - state.players[a].vp)
            .map((r, i) => {
              const bd = state.finalBreakdown![r];
              return (
                <div key={r} className="heg-ph-player" style={{ borderColor: i === 0 ? '#fde047' : ROLE_META[r].color, background: ROLE_META[r].bg }}>
                  <div>
                    <strong style={{ color: ROLE_META[r].accent }}>
                      {i + 1}. {state.players[r].name}
                    </strong>
                    <small>{ROLE_META[r].name}</small>
                    <b>★ {bd.total}</b>
                  </div>
                  <div className="heg-ph-inline">
                    <span>In play <b>{bd.baseVp}</b></span>
                    <span>Policies <b>{bd.policyVp}</b></span>
                    <span>Assets <b>{bd.assetVp}</b></span>
                    {bd.loanPenalty > 0 && <span>Loans <b>−{bd.loanPenalty}</b></span>}
                  </div>
                </div>
              );
            })}
        </SheetFrame>
      );
    }
    return null;
  };

  const freeOpen = defs.some((d) => d.free && !actionLock(d));

  return (
    <div className="heg-shell heg-ph" data-role={viewedRole}>
      <header className="heg-ph-top">
        <span className="heg-ph-round">
          Round <b>{state.round}/5</b>
          <small>{state.phase === 'action' ? `Turn ${state.actionTurn}/5` : state.phase === 'game_over' ? 'Final' : state.phase}</small>
        </span>
        <button type="button" className="heg-ph-scores" onClick={() => setSheet({ k: 'standings' })} aria-label="Class standings">
          {state.turnOrder.map((r) => (
            <span key={r} className={r === activeRole && state.phase === 'action' ? 'on' : ''} style={{ '--c': ROLE_META[r].color } as React.CSSProperties}>
              <small>{r === viewedRole ? 'You' : SHORT[r]}</small>
              <b>★{state.players[r].vp}</b>
            </span>
          ))}
        </button>
        {menu}
      </header>

      <div className="heg-ph-status" aria-label="Your goods">
        <span>
          <Icon src={RES.money} alt="Money" />
          {viewedRole === 'capitalist' ? (
            <>
              <small>Rev</small>
              {me.revenue} <small>Cap</small>
              {me.money}
            </>
          ) : (
            me.money
          )}
        </span>
        <span>
          <Icon src={RES.influence} alt="Influence" />
          {me.goods.influence}
        </span>
        {viewedRole === 'state'
          ? CIVIC.map((r) => (
              <span key={r} style={{ color: ROLE_META[r].accent }}>
                <small>{SHORT[r]}</small>
                {me.legitimacy[r]}
              </span>
            ))
          : GOODS.map((g) => (
              <span key={g}>
                <Icon src={RES[g]} alt={GOOD_META[g].name} />
                {me.goods[g]}
              </span>
            ))}
        {isBuyer && (
          <span>
            <small>Pop</small>
            {getPopulation(state, viewedRole as 'working' | 'middle')}
          </span>
        )}
      </div>

      <div className={`heg-ph-prompt${canAct || (el && voter) ? ' is-turn' : ''}`}>
        <button type="button" onClick={() => setShowLog(true)} aria-label="Open the chronicle">
          <strong>{prompt}</strong>
          <small>{state.log[0] ?? ''}</small>
        </button>
        {pendingKey && !pendingOpen && (
          <button type="button" className="heg-btn heg-btn-gold" onClick={() => setPeeked(null)}>
            Open {pendingName}
          </button>
        )}
      </div>

      <nav className="heg-ph-tabs" role="tablist" aria-label="Table areas">
        {TABS.map((t) => (
          <button key={t.id} type="button" role="tab" aria-selected={activeTab === t.id} className={activeTab === t.id ? 'on' : ''} onClick={() => setTab(t.id)}>
            {t.label}
            {dot(t.id) && <i aria-label="Something to do here" />}
          </button>
        ))}
      </nav>

      <main className="heg-ph-main" key={activeTab} role="tabpanel">
        {tabActions.length > 0 && (
          <div className="heg-ph-quick" role="group" aria-label="Actions here">
            {tabActions.map((d) => (
              <button key={d.key} type="button" className="heg-btn" onClick={() => openAction(d.key)}>
                {d.label}
              </button>
            ))}
          </div>
        )}
        {activeTab === 'class' && classTab()}
        {activeTab === 'jobs' && jobsTab()}
        {activeTab === 'policies' && policiesTab()}
        {activeTab === 'market' && marketTab()}
        {activeTab === 'state' && stateTab()}
      </main>

      <section className="heg-ph-dock" aria-label="Your hand">
        <div className="heg-ph-hand">
          {me.hand.map((c) => {
            const on = canAct && card?.id === c.id;
            return (
              <button
                key={c.id}
                type="button"
                data-role={c.role}
                className={`heg-fan-card${on ? ' is-selected' : ''}`}
                aria-pressed={on}
                onClick={() => (canAct && !on ? onSelectCard(c.id) : setSheet(canAct ? { k: 'play' } : { k: 'card', id: c.id }))}
              >
                <strong>{c.title}</strong>
                <span>{c.effectText}</span>
              </button>
            );
          })}
          {me.hand.length === 0 && <p className="heg-ph-note">No cards left in hand this round.</p>}
        </div>
        {canAct && card && (
          <div className="heg-ph-acts">
            <button type="button" className="heg-btn heg-btn-gold" onClick={() => setSheet({ k: 'play' })}>
              Play card
            </button>
            <button type="button" className="heg-btn" onClick={() => setSheet({ k: 'list', free: false })}>
              Discard for action
            </button>
            <button type="button" className="heg-btn" onClick={() => setSheet({ k: 'list', free: true })}>
              Free action
              <small>{me.usedFreeActionThisTurn ? 'used' : freeOpen ? 'ready' : 'none now'}</small>
            </button>
          </div>
        )}
      </section>

      {renderSheet()}
      {renderPending()}
      {showLog && (
        <SheetFrame kicker="Newest first" title="Chronicle" onClose={() => setShowLog(false)}>
          <div className="heg-ph-log">
            {state.log.map((entry, i) => (
              <p key={state.log.length - i}>{entry}</p>
            ))}
          </div>
        </SheetFrame>
      )}
    </div>
  );
};

/** Printed boards and aids are far too dense for a phone at full width, so they pinch and drag. */
export const PhonePicture: React.FC<{ title: string; url: string; onClose: () => void }> = ({ title, url, onClose }) => {
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const stage = useRef<PanZoomHandle>(null);
  useEffect(() => {
    // The stage opens close in on the middle; zooming far out clamps to the whole sheet.
    if (size) stage.current?.zoomBy(0.01);
  }, [size]);
  return (
    <div className="heg-ph-picture" role="dialog" aria-modal="true" aria-label={title}>
      <div className="heg-ph-sheet-head">
        <div className="heg-ph-sheet-title">
          <small>Pinch to zoom, drag to move</small>
          <h3>{title}</h3>
        </div>
        <button type="button" className="heg-ph-x" onClick={() => stage.current?.zoomBy(0.6)} aria-label="Zoom out">
          <Minus size={20} />
        </button>
        <button type="button" className="heg-ph-x" onClick={() => stage.current?.zoomBy(1.7)} aria-label="Zoom in">
          <Plus size={20} />
        </button>
        <button type="button" className="heg-ph-x" onClick={onClose} aria-label={`Close ${title}`}>
          <X size={20} />
        </button>
      </div>
      {size ? (
        <PanZoomStage
          ref={stage}
          contentWidth={size.w}
          contentHeight={size.h}
          maxScale={2}
          className="heg-ph-picture-stage"
        >
          <img src={url} alt={title} width={size.w} height={size.h} draggable={false} />
        </PanZoomStage>
      ) : (
        <img src={url} alt={title} className="heg-ph-picture-load" onLoad={(e) => setSize({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })} />
      )}
    </div>
  );
};
