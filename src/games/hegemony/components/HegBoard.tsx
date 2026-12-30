/** The parts of the table. The phone shows them one by one behind its tabs, the laptop side by side. */
import React, { useRef, useState } from 'react';
import { Cog, Handshake, Star } from 'lucide-react';
import { useGlide } from '../../../hub/useGlide';
import { actionLock, CIVIC, emptySlots, goodStart, GOODS, INDUSTRIES, movableWorkers, needsWorkers, openCompaniesFor, sellersOf, type ActionDef, type TabId } from '../actions';
import {
  CAPITALIST_WEALTH_THRESHOLDS, computeTaxMultiplier, getMinWageLevel, getPublicSectorLimit, GOOD_META, HEGEMONY_ASSETS, INDUSTRY_META, MIDDLE_PROSPERITY_VP,
  POLICY_DEFS, POLICY_ORDER, ROLE_META, WORKING_PROSPERITY_VP,
} from '../data';
import { canTakeFreeAction, getPopulation, getStateTreasury, getStorageCap, getTotalWorkersForClass, getWorkersInIndustry, isCompanyOperational } from '../engine';
import { does, isComputer, personAt } from '../tell';
import type { CompanyInstance, HegemonyState, MarketGoodType, PolicyId, PolicySection, RoleId, WorkerToken } from '../types';
import { CLASS_NAME, fillNames, GOOD_WORD, lawChange, listed, money, outputOf, plural, points, SKILL_WORD, staffWords, upper, WAGE_WORD } from '../words';
import { colorVar, Icon, Num, Picture, RES, ROLE_PICTURE, Row, useGlow, workerSprite, type Board } from './HegParts';

const SECTIONS: PolicySection[] = ['A', 'B', 'C'];

/** The buttons for what can be done here right now. */
export const QuickActions: React.FC<{ board: Board; tab: TabId }> = ({ board: { defs, open }, tab }) => {
  const here = defs.filter((d) => d.tab === tab && !actionLock(d));
  if (!here.length) return null;
  return (
    <div className="heg-quick" role="group" aria-label="What you can do here">
      {here.map((d) => <button key={d.key} type="button" className="heg-btn" onClick={() => open(sheetFor(d))}>{d.label}</button>)}
    </div>
  );
};

export const sheetFor = (d: ActionDef) =>
  d.key === 'assign_workers' ? { k: 'assign' as const } : d.key === 'buy_goods' ? { k: 'buy' as const } : { k: 'choose' as const, key: d.key };

// ---------------------------------------------------------------- Your cards, and the end of your turn

export const Hand: React.FC<{ board: Board }> = ({ board: { state, me, open } }) => me && (
  <div className="heg-hand" role="group" aria-label="Your cards">
    {state.players[me].hand.map((c) => (
      <button key={c.id} type="button" className="heg-card" onClick={() => open({ k: 'card', id: c.id })}><strong>{c.title}</strong><span>{c.effectText}</span></button>
    ))}
  </div>
);

export const TurnButtons: React.FC<{ board: Board; goOn: { label: string; onClick: () => void } | null; onGiveAway: () => void; onEnd: () => void }> = ({
  board: { state, me, open }, goOn, onGiveAway, onEnd,
}) => {
  if (goOn) return <div className="heg-turn"><button type="button" className="heg-btn heg-btn-gold" onClick={goOn.onClick}>{goOn.label}</button></div>;
  const used = me !== null && state.players[me].usedFreeActionThisTurn;
  const free = <button type="button" className="heg-btn" onClick={() => open({ k: 'list', free: true })}>Free action<small>{used ? 'taken this turn' : me && canTakeFreeAction(state, me) ? 'you keep your cards' : 'none possible now'}</small></button>;
  return (
    <div className="heg-turn">
      {state.mainDone
        ? <>{free}<button type="button" className="heg-btn heg-btn-gold" onClick={onEnd}>End my turn</button></>
        : <><button type="button" className="heg-btn heg-btn-gold" onClick={onGiveAway}>Give a card away<small>for a basic action</small></button>{free}</>}
    </div>
  );
};

// ---------------------------------------------------------------- One class

/** Who you are, what you want, and on the first turn where to begin. */
export const GoalCard: React.FC<{ board: Board }> = ({ board: { state, me, defs, mine, open } }) => {
  if (!me) return null;
  const start = mine ? goodStart(state, me) : null;
  const def = defs.find((d) => d.key === start);
  return (
    <section className="heg-goal" style={colorVar(ROLE_META[me].color)}>
      <img src={ROLE_PICTURE[me]} alt="" />
      <div>
        <h3>You lead {CLASS_NAME[me]}</h3>
        <p>{ROLE_META[me].about}</p>
        {def && <button type="button" className="heg-btn heg-btn-gold" onClick={() => open(sheetFor(def))}>A good start: {def.label.toLowerCase()}</button>}
      </div>
    </section>
  );
};

/** Money and goods, always in sight. */
export const Purse: React.FC<{ state: HegemonyState; role: RoleId; onOpen: () => void }> = ({ state, role, onOpen }) => {
  const p = state.players[role];
  return (
    <button type="button" className="heg-purse" onClick={onOpen} aria-label="Your money and goods. Tap for all classes.">
      <span><Icon src={RES.money} alt="Money" /><Num>{p.money + p.revenue}</Num></span>
      <span><Icon src={RES.influence} alt="Influence" /><Num>{p.goods.influence}</Num></span>
      {role === 'state'
        ? CIVIC.map((r) => <span key={r} style={{ color: ROLE_META[r].accent }}><small>{ROLE_META[r].shortName}</small><Num>{p.legitimacy[r]}</Num></span>)
        : GOODS.map((g) => <span key={g}><Icon src={RES[g]} alt={GOOD_META[g].name} /><Num>{p.goods[g]}</Num></span>)}
    </button>
  );
};

const Fact: React.FC<{ label: string; value: number | string; tone?: 'good' | 'bad'; children?: React.ReactNode }> = ({ label, value, tone, children }) => (
  <div className="heg-fact" data-tone={tone}>
    <span>{label}</span><Num>{value}</Num>
    {children && <small>{children}</small>}
  </div>
);

const Trust: React.FC<{ state: HegemonyState }> = ({ state }) => (
  <div className="heg-trust">
    {CIVIC.map((r) => (
      <div key={r} style={colorVar(ROLE_META[r].color)}>
        <span>{ROLE_META[r].name}</span>
        <i><u style={{ width: `${state.players.state.legitimacy[r] * 10}%` }} /></i>
        <Num>{state.players.state.legitimacy[r]}</Num>
      </div>
    ))}
  </div>
);

export const MyClass: React.FC<{ board: Board }> = ({ board }) => {
  const { state, me, open } = board;
  if (!me) return null;
  const p = state.players[me];
  const worker = me === 'working' || me === 'middle' ? me : null;
  const pop = worker ? getPopulation(state, worker) : 0;
  const nextStep = CAPITALIST_WEALTH_THRESHOLDS[p.wealthTrackPos + 1];
  return (
    <>
      <div className="heg-facts">
        {me === 'capitalist' ? (
          <>
            <Fact label="Income" value={p.revenue}>Becomes savings at the end of the round, after taxes.</Fact>
            <Fact label="Savings" value={p.money}>{nextStep === undefined ? 'You are on the highest step.' : `The next step is at ${nextStep}.`}</Fact>
            <Fact label="Savings step" value={p.wealthTrackPos}>At the end of the round: 1 point for each step your savings reach, and 3 more for each new one.</Fact>
          </>
        ) : <Fact label="Money" value={p.money}>{worker ? 'Goods, food and taxes are paid from it.' : 'The taxes come in here, the public wages go out.'}</Fact>}
        {worker && (
          <>
            <Fact label="Population" value={pop}>{getTotalWorkersForClass(state, worker)} workers. Their families eat {pop} food every round.</Fact>
            <Fact label="Prosperity" value={p.prosperity}>
              The next step brings {points((worker === 'working' ? WORKING_PROSPERITY_VP : MIDDLE_PROSPERITY_VP)[Math.min(10, p.prosperity + 1)])}.
            </Fact>
          </>
        )}
        <Fact label="Influence" value={p.goods.influence}>Each one can be one more vote.</Fact>
        {me !== 'state' && <Fact label="Your cubes in the bag" value={state.votingBag[me]}>They vote as you do. {p.votingCubesReserve} more can go in.</Fact>}
        {p.loans > 0 && <Fact label={p.loans === 1 ? 'Loan' : 'Loans'} value={p.loans} tone="bad">{p.loans === 1 ? 'It costs' : 'They cost'} {p.loans * 5} every round. Pay {p.loans === 1 ? 'it' : 'them'} back with a free action.</Fact>}
      </div>
      {me === 'state' ? (
        <>
          <h4>How much they trust you</h4>
          <Trust state={state} />
          <p className="heg-note">At the end of the round the two lowest numbers are your points. Then all three drop by half.</p>
        </>
      ) : (
        <>
          <h4>{me === 'working' ? 'Your goods' : 'Your goods, and what the others pay for them'}</h4>
          <div className="heg-facts">
            {GOODS.map((g) => (
              <div key={g} className="heg-fact" data-tone={worker && g !== 'food' && p.goods[g] >= pop ? 'good' : undefined}>
                <span><Icon src={RES[g]} alt="" />{GOOD_META[g].name}</span><Num>{p.goods[g]}</Num>
                <small>
                  {worker && (g === 'food' ? `You need ${pop} every round. ` : p.goods[g] >= pop ? 'Enough to use it. ' : `You need ${pop} to use it. `)}
                  {me !== 'working' && `Price ${p.prices[g]}, room for ${getStorageCap(p, g)}.`}
                </small>
              </div>
            ))}
          </div>
        </>
      )}
      {me === 'working' && (
        <>
          <h4>Unions <small>4 workers with a job in one trade</small></h4>
          <div className="heg-facts">
            {INDUSTRIES.map((ind) => {
              const has = p.unions.includes(ind);
              const n = getWorkersInIndustry(state, 'working', ind);
              return <div key={ind} className="heg-fact" data-tone={has || n >= 4 ? 'good' : undefined}><span>{INDUSTRY_META[ind].name}</span><b>{has ? <Handshake size={18} aria-label="Union founded" /> : n >= 4 ? 'Ready' : `${n} of 4`}</b></div>;
            })}
          </div>
        </>
      )}
      <button type="button" className="heg-btn" onClick={() => open({ k: 'pile' })}>Your cards so far ({p.discard.length})</button>
    </>
  );
};

/** The points of everybody, in the bar on top. */
export const Scores: React.FC<{ state: HegemonyState; me: RoleId | null; points: (r: RoleId) => number; names?: boolean; onOpen: () => void }> = ({ state, me, points: of, names, onOpen }) => {
  const active = state.phase === 'action' ? state.turnOrder[state.activeRoleIndex] : null;
  return (
    <button type="button" className="heg-scores" onClick={onOpen} aria-label="All classes and their points">
      {state.turnOrder.map((r) => (
        <span key={r} className={r === active ? 'on' : undefined} style={colorVar(ROLE_META[r].color)}>
          <small>{names ? `${personAt(state, r, me)}${isComputer(state, r) ? '' : ` · ${ROLE_META[r].name}`}` : r === me ? 'You' : ROLE_META[r].shortName}</small>
          <span><Star size={13} fill="currentColor" aria-label="Points" /><Num>{of(r)}</Num></span>
        </span>
      ))}
    </button>
  );
};

/** Everything that lies open about one class. */
export const Standing: React.FC<{ state: HegemonyState; role: RoleId; me: RoleId | null; points: number }> = ({ state, role, me, points: vp }) => {
  const p = state.players[role];
  const worker = role === 'working' || role === 'middle' ? role : null;
  return (
    <section className="heg-standing" style={{ ...colorVar(ROLE_META[role].color), background: ROLE_META[role].bg }}>
      <header>
        <strong>{p.name}</strong>
        <small>{role === me ? `${ROLE_META[role].name} (you)` : p.standIn ? `${ROLE_META[role].name}, played by the computer for now` : p.isAi ? 'The computer' : ROLE_META[role].name}</small>
        <b>{points(vp)}</b>
      </header>
      <p>
        {role === 'capitalist' ? <><span>Income <Num>{p.revenue}</Num></span><span>Savings <Num>{p.money}</Num></span><span>Savings step <Num>{p.wealthTrackPos}</Num></span></> : <span>Money <Num>{p.money}</Num></span>}
        <span>Influence <Num>{p.goods.influence}</Num></span>
        {worker && <><span>Population <Num>{getPopulation(state, worker)}</Num></span><span>Prosperity <Num>{p.prosperity}</Num></span></>}
        {role === 'working' && <span>Unions <Num>{p.unions.length}</Num></span>}
        {p.loans > 0 && <span className="bad">{p.loans === 1 ? 'Loan' : 'Loans'} <Num>{p.loans}</Num></span>}
        <span>Cards <Num>{p.hand.length}</Num></span>
      </p>
      {role === 'state' ? <Trust state={state} /> : (
        <p>{GOODS.map((g) => <span key={g}><Icon src={RES[g]} alt={GOOD_META[g].name} /><Num>{p.goods[g]}</Num>{role !== 'working' && ` for ${p.prices[g]}`}</span>)}</p>
      )}
    </section>
  );
};

// ---------------------------------------------------------------- Jobs

export function companyStatus(co: CompanyInstance): { text: string; tone: 'good' | 'warn' | 'bad' | 'off' } {
  if (!co.active) return { text: 'Closed by law', tone: 'off' };
  if (co.strike) return { text: 'On strike', tone: 'bad' };
  if (isCompanyOperational(co)) return { text: 'Runs', tone: 'good' };
  return { text: `Needs ${plural(needsWorkers(co), 'worker')}`, tone: 'warn' };
}

/** Workers first, then the places that are still free. */
const Places: React.FC<{ co: CompanyInstance }> = ({ co }) =>
  co.automated ? <span className="heg-auto"><Cog size={14} aria-hidden="true" /> No workers needed</span> : (
    <span className="heg-places">
      {co.workers.map((w) => <img key={w.id} data-glide={w.id} src={workerSprite(w)} alt={`Worker of ${CLASS_NAME[w.owner]}`} className={w.committed ? 'stays' : ''} draggable={false} />)}
      {emptySlots(co).map((s, i) => <i key={i} style={{ borderColor: INDUSTRY_META[s].color }}>{INDUSTRY_META[s].short}</i>)}
      {co.middleBonusWcSkill && (co.bonusWorker
        ? <img data-glide={co.bonusWorker.id} src={workerSprite(co.bonusWorker)} alt="Worker of the Working Class" className={co.bonusWorker.committed ? 'stays' : ''} draggable={false} />
        : <i className="bonus">+ Working Class</i>)}
    </span>
  );

/** Wages are only paid where somebody of another class can work. */
export const paysWages = (co: CompanyInstance): boolean => !co.automated && co.owner !== 'working' && co.wages.some(Boolean);

const Company: React.FC<{ co: CompanyInstance; onOpen: () => void }> = ({ co, onOpen }) => {
  const status = companyStatus(co);
  const glow = useGlow([status.text, co.wageLevel, co.machinery, outputOf(co)].join());
  return (
    <button type="button" className={`heg-co${glow ? ' heg-glow' : ''}`} onClick={onOpen} style={colorVar(INDUSTRY_META[co.industry].color)}>
      <Picture src={co.image}>{co.strike && <img className="heg-token" src={HEGEMONY_ASSETS.tokens.strike} alt="" />}{co.machinery && <img className="heg-token is-machine" src={HEGEMONY_ASSETS.tokens.machinery} alt="Has a machine" />}</Picture>
      <span>
        <span className="heg-co-top"><strong>{co.name}</strong><b className={`tone-${status.tone}`}>{status.text}</b></span>
        <span className="heg-co-sub">
          <span><Icon src={RES[co.produces]} alt={GOOD_META[co.produces].name} />{outputOf(co)}</span>
          {paysWages(co) && <span title={`${upper(WAGE_WORD[co.wageLevel])} wage`}><Icon src={RES.money} alt="Wage" />{co.wages[co.wageLevel - 1]}<small> {WAGE_WORD[co.wageLevel]}</small></span>}
          <Places co={co} />
        </span>
      </span>
    </button>
  );
};

const FILTERS = { all: 'All', open: 'Open jobs', capitalist: 'Capitalists', middle: 'Middle', state: 'Public' } as const;
type JobFilter = keyof typeof FILTERS;

const hasPlace = (c: CompanyInstance) => c.active && !c.automated && (needsWorkers(c) > 0 || Boolean(c.middleBonusWcSkill && !c.bonusWorker));

export const Jobs: React.FC<{ board: Board; filters?: boolean }> = ({ board, filters }) => {
  const { state, me, mine, open, hold } = board;
  const [filter, setFilter] = useState<JobFilter>('all');
  const area = useRef<HTMLDivElement>(null);
  useGlide(area, `${state.seed} ${filter}`, { hold });

  const groups = new Map<string, WorkerToken[]>();
  for (const w of state.unemployedWorkers) groups.set(`${w.owner} ${w.skill}`, [...(groups.get(`${w.owner} ${w.skill}`) ?? []), w]);
  const shown = (owner: RoleId) => state.companies.filter((c) => c.owner === owner && (c.active || c.owner !== 'state')
    && (filter === 'all' || (filter === 'open' ? hasPlace(c) : filter === owner || (filter === 'middle' && owner === 'working'))));
  const sections: Array<{ owner: RoleId; title: string }> = [
    { owner: 'capitalist' as const, title: "{capitalist's} companies" },
    { owner: 'middle' as const, title: "{middle's} shops" },
    { owner: 'working' as const, title: "{working's} farm" },
    { owner: 'state' as const, title: 'Public companies' },
  ].sort((a, b) => Number(b.owner === me) - Number(a.owner === me));
  return (
    <div ref={area} className="heg-jobs">
      <h4>Without a job <small>{state.demonstrationActive ? 'They demonstrate' : plural(state.unemployedWorkers.length, 'worker')}</small></h4>
      <div className="heg-pool">
        {!groups.size && <p className="heg-note">Everybody has a job.</p>}
        {[...groups].map(([key, list]) => {
          const [w] = list;
          const inner = (
            <>
              <span>{list.map((one) => <img key={one.id} data-glide={one.id} src={workerSprite(one)} alt="" draggable={false} />)}</span>
              <span><b>{plural(list.length, SKILL_WORD[w.skill])}</b><small>{ROLE_META[w.owner].name}</small></span>
            </>
          );
          return mine && !state.mainDone && w.owner === me ? (
            <button key={key} type="button" style={colorVar(ROLE_META[w.owner].color)} onClick={() => open({ k: 'assign', workerId: openCompaniesFor(state, { worker: w, from: null }).length ? w.id : undefined })}>{inner}</button>
          ) : <div key={key} style={colorVar(ROLE_META[w.owner].color)}>{inner}</div>;
        })}
      </div>
      {filters && (
        <div className="heg-seg is-sticky" role="group" aria-label="Which companies">
          {(Object.keys(FILTERS) as JobFilter[]).filter((id) => id !== 'middle' || state.playerCount > 2).map((id) => (
            <button key={id} type="button" aria-pressed={filter === id} onClick={() => setFilter(id)}>{FILTERS[id]}</button>
          ))}
        </div>
      )}
      <p className="heg-note">The law demands {WAGE_WORD[getMinWageLevel(state.policies)]} wages{getMinWageLevel(state.policies) === 3 ? '' : ' or more'}. Tap a company to see more.</p>
      {sections.map(({ owner, title }) => {
        const list = shown(owner);
        return list.length > 0 && (
          <React.Fragment key={owner}>
            <h4 style={{ color: ROLE_META[owner].accent }}>{fillNames(title, state.players, me)} <small>{list.filter(isCompanyOperational).length} of {list.length} run</small></h4>
            <div className="heg-cos">{list.map((c) => <Company key={c.uid} co={c} onOpen={() => open({ k: 'company', uid: c.uid })} />)}</div>
          </React.Fragment>
        );
      })}
    </div>
  );
};

/** Whether one of this player's workers could start here now. */
export const canSendTo = (state: HegemonyState, role: RoleId, uid: string): boolean =>
  movableWorkers(state, role).some((m) => openCompaniesFor(state, m).some((c) => c.uid === uid));

// ---------------------------------------------------------------- Laws

const Law: React.FC<{ board: Board; pid: PolicyId }> = ({ board: { state, me, open }, pid }) => {
  const def = POLICY_DEFS[pid];
  const now = state.policies[pid];
  const bill = state.proposedBills.find((b) => b.policyId === pid);
  const glow = useGlow(now);
  return (
    <button type="button" className={`heg-law${glow ? ' heg-glow' : ''}`} style={colorVar(def.color)} onClick={() => open({ k: 'law', pid })}>
      <span>
        <strong>{def.number}. {def.name}</strong>
        <small>{def.sections[now]}</small>
        {bill && <em>{personAt(state, bill.proposer, me)} {does(state, bill.proposer, me, 'want')} {lawChange(pid, now, bill.target)}</em>}
      </span>
      <span className="heg-abc">
        {SECTIONS.map((s) => <i key={s} className={`${now === s ? 'on' : ''}${bill?.target === s ? ' bill' : ''}`}>{s}</i>)}
      </span>
    </button>
  );
};

export const Laws: React.FC<{ board: Board }> = ({ board }) => {
  const { state, me } = board;
  const bag = state.votingBag;
  return (
    <>
      <p className="heg-note">Laws 1 to 5 also count at the end: A for the Working Class, {state.playerCount > 2 && 'B for the Middle Class, '}C for the Capitalists.</p>
      <div className="heg-laws">{POLICY_ORDER.map((pid) => <Law key={pid} board={board} pid={pid} />)}</div>
      <h4>The voting bag <small>5 cubes are drawn for every vote</small></h4>
      <div className="heg-bag">
        {CIVIC.map((r) => <span key={r} style={colorVar(ROLE_META[r].color)}><i />{r === me ? 'You' : ROLE_META[r].name} <Num>{bag[r]}</Num></span>)}
      </div>
      {state.playerCount === 2 && <p className="heg-note">With two players the cubes of the Middle Class do not count.</p>}
    </>
  );
};

// ---------------------------------------------------------------- Goods and prices

const Seller: React.FC<{ name: string; stock: number | null; price: number }> = ({ name, stock, price }) => {
  const glow = useGlow(String(price));
  return <span className={glow ? 'heg-glow' : undefined}>{name}: {stock !== null && `${stock} for sale, `}<b>{price ? `${price} each` : 'for nothing'}</b></span>;
};

export const Market: React.FC<{ board: Board }> = ({ board }) => {
  const { state, me, mine, open } = board;
  const canBasic = mine && !state.mainDone;
  const buys = me === 'working' || me === 'middle';
  const sellsAbroad = (g: MarketGoodType) => me !== null && me !== 'working' && (me !== 'state' || g === 'health' || g === 'education');
  return (
    <>
      <h4>Goods for sale</h4>
      <div className="heg-goods">
        {GOODS.map((g) => {
          const abroad = state.exportCard.offers[g];
          const have = me === 'state' ? (g === 'health' || g === 'education' ? state.publicServices[g] : 0) : me ? state.players[me].goods[g] : 0;
          const shortAbroad = have < abroad.qty;
          return (
            <section key={g}>
              <header><Icon src={RES[g]} alt="" /><strong>{GOOD_META[g].name}</strong>{me && me !== 'state' && <small>you have {state.players[me].goods[g]}</small>}</header>
              <p>{sellersOf(state, g).map((s) => <Seller key={s.source} name={s.source === me ? 'You' : upper(s.name)} stock={s.stock} price={s.price} />)}</p>
              {me !== 'working' && <p><span>Abroad buys {abroad.qty} for <b>{abroad.payout}</b></span></p>}
              {canBasic && (buys || sellsAbroad(g)) && (
                <footer>
                  {buys && <button type="button" className="heg-btn" onClick={() => open({ k: 'buy', good: g })}>Buy</button>}
                  {sellsAbroad(g) && (
                    <button
                      type="button" className="heg-btn" disabled={shortAbroad}
                      title={shortAbroad ? `Needs ${abroad.qty} ${GOOD_WORD[g]}, ${me === 'state' ? 'there are' : 'you have'} ${have}` : undefined}
                      onClick={() => open({ k: 'choose', key: 'export_goods', pick: g })}
                    >
                      {shortAbroad ? <>Sell abroad<small>Need {abroad.qty}</small></> : 'Sell abroad'}
                    </button>
                  )}
                </footer>
              )}
            </section>
          );
        })}
      </div>
      <h4>Business deals <small>For the Capitalists</small></h4>
      {!state.businessDeals.length && <p className="heg-note">None now. The law on foreign trade allows no deals.</p>}
      <div className="heg-rows">
        {state.businessDeals.map((d) => (
          <Row
            key={d.id} title={d.name} img={RES[Object.keys(d.goods)[0] as MarketGoodType]} disabled={!canBasic || me !== 'capitalist'}
            detail={`${listed(Object.entries(d.goods).map(([g, n]) => `${n} ${GOOD_WORD[g as MarketGoodType]}`))} for ${money(d.cost + (state.policies.foreignTrade === 'C' ? 0 : d.tariff))}`}
            onClick={() => open({ k: 'choose', key: 'business_deal', prefix: d.id })}
          />
        ))}
      </div>
      {(['capitalist', 'middle'] as const).filter((r) => state.turnOrder.includes(r)).sort((a, b) => Number(b === me) - Number(a === me)).map((r) => (
        <React.Fragment key={r}>
          <h4 style={{ color: ROLE_META[r].accent }}>{r === 'capitalist' ? 'Companies to build' : 'Shops to open'} <small>For {CLASS_NAME[r]}</small></h4>
          <div className="heg-rows is-tiled">
            {(r === 'capitalist' ? state.capitalistMarket : state.middleMarket).map((m) => (
              <Row
                key={m.id} img={m.image} title={`${m.name}: ${money(m.cost)}`} disabled={!canBasic || me !== r}
                detail={`Makes ${m.baseOutput} ${GOOD_WORD[m.produces]}. ${m.automated ? 'No workers needed.' : `Needs ${staffWords(m.slots)}.`}`}
                onClick={() => open({ k: 'choose', key: 'build_company', prefix: m.id })}
              />
            ))}
          </div>
        </React.Fragment>
      ))}
    </>
  );
};

// ---------------------------------------------------------------- The State

export const StateDesk: React.FC<{ board: Board }> = ({ board }) => {
  const { state, me, mine, open } = board;
  const agenda = state.stateAgenda;
  return (
    <>
      <h4>Events <small>The State solves them for points</small></h4>
      {!state.stateEvents.length && <p className="heg-note">All events of this round are solved.</p>}
      <div className="heg-rows">
        {state.stateEvents.map((ev) => (
          <Row
            key={ev.id} title={`${ev.title}: ${points(ev.rewardVp)}`} disabled={!mine || Boolean(state.mainDone) || me !== 'state'}
            detail={`${ev.description} Costs ${money(ev.actionCostMoney)}${ev.actionCostGood ? ` and ${ev.actionCostGood.qty} ${GOOD_WORD[ev.actionCostGood.good]}` : ''}.`}
            onClick={() => open({ k: 'choose', key: 'state_event', prefix: ev.id })}
          />
        ))}
      </div>
      {agenda && (
        <>
          <h4>{me === 'state' ? 'The laws you want' : 'The laws the State wants'} <small>1 point for each, every round</small></h4>
          <div className="heg-bag">
            {(Object.entries(agenda.targets) as Array<[PolicyId, PolicySection]>).map(([pid, sec]) => (
              <span key={pid} data-tone={state.policies[pid] === sec ? 'good' : undefined}>{POLICY_DEFS[pid].name} <b>{sec}</b>{state.policies[pid] === sec && ' ✓'}</span>
            ))}
          </div>
        </>
      )}
      {me !== 'state' && <><h4>Trust in the State</h4><Trust state={state} /><p className="heg-note">At the end of the round the two lowest numbers are points for the State.</p></>}
      <div className="heg-bag">
        <span>Money of the State <Num>{getStateTreasury(state)}</Num></span>
        <span>Tax for each company that runs <Num>{computeTaxMultiplier(state.policies)}</Num></span>
        <span>Public companies <Num>{getPublicSectorLimit(state.policies)}</Num></span>
      </div>
    </>
  );
};
