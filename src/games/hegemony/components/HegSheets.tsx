/** Everything that opens on top of the table while somebody plays: on a phone from below, on a laptop at the side. */
import React, { useMemo, useState } from 'react';
import { Sparkles } from 'lucide-react';
import {
  actionLock, billLock, buyOffers, cardChoice, cardNotes, emptySlots, GOODS, movableWorkers, needsWorkers, openCompaniesFor, validPicks, withPicks, type ActionDef, type ActionKey, type MovableWorker,
  type Pick,
} from '../actions';
import { getMinWageLevel, GOOD_META, INDUSTRY_META, POLICY_DEFS, POLICY_ORDER, ROLE_META } from '../data';
import { canTakeFreeAction, getActiveRole, getAdjacentSections, getOpenSlotForWorker, getPopulation, isCompanyOperational, performBasicAction, performFreeAction, playActionCardEffect } from '../engine';
import { ROUNDS } from '../tell';
import type { BasicActionPayload, BuySource, CompanyInstance, FreeActionPayload, HegemonyCard, HegemonyState, MarketGoodType, PolicyId, PolicySection, RoleId } from '../types';
import { CLASS_NAME, fillNames, GOOD_WORD, goodFor, lawChange, lawText, listed, logText, outputOf, plural, points, SKILL_WORD, staffWords, upper, WAGE_WORD } from '../words';
import { canSendTo, companyStatus, paysWages, Standing } from './HegBoard';
import { colorVar, Icon, Picture, RES, Row, SheetFrame, Stepper, workerSprite, type Board, type Sheet } from './HegParts';
import { HegRules } from './HegRules';

const SECTIONS: PolicySection[] = ['A', 'B', 'C'];
const NO_CARD = 'Choose the card you give away';

/** The card that pays for a basic action. It is never chosen for the player, unless it is the last one. */
const GiveAway: React.FC<{ hand: HegemonyCard[]; given: string | null; onGive: (id: string) => void }> = ({ hand, given, onGive }) => {
  const card = hand.find((c) => c.id === given);
  return (
    <div className="heg-give">
      <span>{card ? <>You give it away: <small>{card.effectText}</small></> : 'Which card do you give away?'}</span>
      <div>
        {hand.map((c) => <button key={c.id} type="button" aria-pressed={c === card} onClick={() => onGive(c.id)}>{c.title}</button>)}
      </div>
    </div>
  );
};

interface PayProps { hand: HegemonyCard[]; given: string | null; onGive: (id: string) => void; onClose: () => void; onBack?: () => void }

const AssignSheet: React.FC<PayProps & { state: HegemonyState; role: RoleId; workerId?: string; companyUid?: string; onConfirm: (picks: Pick[]) => void }> = ({
  state, role, workerId: firstWorker, companyUid, onConfirm, onClose, onBack, ...pay
}) => {
  const [picks, setPicks] = useState<Pick[]>([]);
  const [workerId, setWorkerId] = useState<string | null>(firstWorker ?? null);
  const [targetUid, setTargetUid] = useState<string | null>(companyUid ?? null);

  const sim = useMemo(() => withPicks(state, picks), [state, picks]);
  const movers = movableWorkers(sim, role);
  const chosen = movers.find((m) => m.worker.id === workerId) ?? null;
  const target = sim.companies.find((c) => c.uid === targetUid) ?? null;
  const add = (id: string, uid: string) => {
    setPicks([...picks, { workerId: id, companyUid: uid }]);
    setWorkerId(null);
    setTargetUid(null);
  };

  // The same kind of worker in the same place is one row: "3 unskilled workers".
  const groups = new Map<string, MovableWorker[]>();
  for (const m of movers) {
    const key = `${m.from?.uid ?? ''} ${m.worker.skill}`;
    groups.set(key, [...(groups.get(key) ?? []), m]);
  }
  const fits = (m: MovableWorker) => (target ? m.from?.uid !== target.uid && getOpenSlotForWorker(target, m.worker).open : openCompaniesFor(sim, m).length > 0);
  const rows = [...groups].map(([key, list]) => ({ key, list, ok: fits(list[0]) })).sort((a, b) => Number(b.ok) - Number(a.ok) || Number(Boolean(a.list[0].from)) - Number(Boolean(b.list[0].from)));
  const full = picks.length >= 3;

  return (
    <SheetFrame
      kicker="Up to 3 workers" title={full ? 'Ready to go' : chosen ? `Which job for the ${SKILL_WORD[chosen.worker.skill]}?` : target ? `Who goes to ${target.name}?` : picks.length ? 'Another worker?' : 'Which worker?'}
      onClose={onClose} onBack={chosen ? () => setWorkerId(null) : onBack}
      foot={(
        <>
          {picks.length > 0 && <GiveAway {...pay} />}
          <button type="button" className="heg-btn heg-btn-gold heg-cta" disabled={!picks.length || !pay.given} onClick={() => onConfirm(picks)}>
            {!picks.length ? 'Choose a worker and a job' : pay.given ? `Send ${plural(picks.length, 'worker')}` : NO_CARD}
          </button>
        </>
      )}
    >
      {picks.length > 0 && (
        <div className="heg-picks">
          {picks.map((pick, i) => {
            const m = movableWorkers(state, role).find((x) => x.worker.id === pick.workerId);
            const name = state.companies.find((c) => c.uid === pick.companyUid)?.name;
            return (
              <div key={pick.workerId}>
                <span>{m && upper(SKILL_WORD[m.worker.skill])} → <strong>{name}</strong></span>
                <button type="button" className="heg-btn" aria-label={`Take back: ${name}`} onClick={() => { setPicks(validPicks(state, role, picks.filter((_, j) => j !== i))); setWorkerId(null); }}>Undo</button>
              </div>
            );
          })}
        </div>
      )}
      <div className="heg-rows">
        {!full && (chosen
          ? openCompaniesFor(sim, chosen).map((c) => {
              const missing = getOpenSlotForWorker(c, chosen.worker).asBonus ? null : emptySlots({ ...c, workers: [...c.workers, chosen.worker] });
              return (
                <Row
                  key={c.uid} img={c.image} title={c.name} onClick={() => add(chosen.worker.id, c.uid)}
                  detail={`${paysWages(c) ? `Pays ${c.wages[c.wageLevel - 1]}, a ${WAGE_WORD[c.wageLevel]} wage. ` : ''}${
                    !missing ? 'One more worker, so it makes more' : missing.length ? `Will still need ${staffWords(missing)}` : 'Runs with this worker'
                  }.${c.strike ? ' On strike.' : ''}`}
                />
              );
            })
          : rows.map(({ key, list, ok }) => {
              const [m] = list;
              return (
                <Row
                  key={key} img={workerSprite(m.worker)} title={upper(plural(list.length, SKILL_WORD[m.worker.skill]))} disabled={!ok}
                  detail={!m.from ? 'Without a job' : `${list.length > 1 ? 'Work' : 'Works'} at ${m.from.name}${isCompanyOperational(m.from) ? ', which stops without them' : ''}`}
                  lock={ok ? null : target ? `Does not fit the free place at ${target.name}` : 'No free place fits'}
                  onClick={() => (target ? add(m.worker.id, target.uid) : setWorkerId(m.worker.id))}
                />
              );
            }))}
      </div>
    </SheetFrame>
  );
};

const BuySheet: React.FC<PayProps & { state: HegemonyState; role: 'working' | 'middle'; good?: MarketGoodType; onConfirm: (a: BasicActionPayload) => void }> = ({
  state, role, good: firstGood, onConfirm, onClose, onBack, ...pay
}) => {
  const [good, setGood] = useState<MarketGoodType>(firstGood ?? 'health');
  /** How many from whom, in the order in which they were chosen. */
  const [cart, setCart] = useState<Array<{ source: BuySource; qty: number }>>([]);
  const me = state.players[role];
  const pop = getPopulation(state, role);
  const prices = new Map(buyOffers(state, role, good).map((o) => [o.source, o.price]));
  const cost = cart.reduce((n, c) => n + c.qty * prices.get(c.source)!, 0);
  const total = cart.reduce((n, c) => n + c.qty, 0);
  const missing = pop - me.goods[good] - total;
  const rows = buyOffers(state, role, good).map((o) => {
    const mine = cart.find((c) => c.source === o.source);
    // What the other seller gets is spent already.
    const left = buyOffers(state, role, good, cost - (mine?.qty ?? 0) * o.price).find((x) => x.source === o.source)!;
    return { ...left, mine, lock: mine ? null : left.lock ?? (cart.length >= 2 ? 'You can buy from 2 sellers in one turn' : null) };
  });
  const set = (source: BuySource, qty: number) => setCart(cart.map((c) => (c.source === source ? { source, qty } : c)));
  return (
    <SheetFrame
      kicker={`You have ${me.money} money`} title="Buy goods" onClose={onClose} onBack={onBack}
      foot={(
        <>
          {total > 0 && <GiveAway {...pay} />}
          <button
            type="button" className="heg-btn heg-btn-gold heg-cta" disabled={!total || !pay.given}
            onClick={() => onConfirm({ kind: 'buy_goods', good, ...cart[0], ...(cart[1] && { second: cart[1] }) })}
          >
            {!total ? 'Choose a seller' : pay.given ? `Buy ${total} ${GOOD_WORD[good]} for ${cost}` : NO_CARD}
          </button>
        </>
      )}
    >
      <div className="heg-seg" role="group" aria-label="What do you buy?">
        {GOODS.map((g) => (
          <button key={g} type="button" aria-pressed={g === good} onClick={() => { setGood(g); setCart([]); }}><Icon src={RES[g]} alt="" />{GOOD_META[g].name}</button>
        ))}
      </div>
      <p className="heg-note">
        You have {me.goods[good]}. {good === 'food' ? `Your families eat ${pop} at the end of every round.` : `To use ${GOOD_WORD[good]} with a free action you need ${pop}.`}
      </p>
      <div className="heg-rows">
        {rows.map((o) => (
          <React.Fragment key={o.source}>
            <Row
              title={`From ${o.name}: ${o.price ? `${o.price} each` : 'for nothing'}`} detail={o.stock === null ? `Never runs out. You can buy up to ${o.max}.` : o.stock > 0 && `${o.stock} for sale. You can buy up to ${o.max}.`}
              lock={o.lock} on={Boolean(o.mine)} disabled={Boolean(o.lock)}
              onClick={() => setCart(o.mine ? cart.filter((c) => c.source !== o.source) : [...cart, { source: o.source, qty: Math.min(o.max, missing > 0 ? missing : o.max) }])}
            />
            {o.mine && <Stepper label="How many?" value={o.mine.qty} min={1} max={o.max} onChange={(qty) => set(o.source, qty)} />}
          </React.Fragment>
        ))}
      </div>
    </SheetFrame>
  );
};

const ChooseSheet: React.FC<PayProps & { state: HegemonyState; me: RoleId | null; def: ActionDef; prefix?: string; pick?: string; onConfirm: (payload: BasicActionPayload | FreeActionPayload) => void }> = ({
  state, me, def, prefix, pick, onConfirm, onClose, onBack, ...pay
}) => {
  // What is possible comes first
  const options = prefix ? def.options.filter((o) => o.id === prefix || o.id.startsWith(`${prefix}:`))
    : [...def.options].sort((a, b) => Number(Boolean(a.lock)) - Number(Boolean(b.lock)));
  const exporting = def.key === 'export_goods';
  const most = def.key === 'strike' ? 2 : exporting ? options.length : 1;
  const initial = pick && options.some((o) => o.id === pick && !o.lock) ? [pick]
    : options.length === 1 && !options[0].lock ? [options[0].id] : [];
  const [picked, setPicked] = useState<string[]>(initial);
  const chosen = options.filter((o) => picked.includes(o.id) && !o.lock);
  const [first, second] = chosen;
  const payload = exporting && chosen.length > 1 && first.payload.kind === 'export_goods'
    ? { ...first.payload, more: chosen.slice(1).map((o) => (o.payload as Extract<BasicActionPayload, { kind: 'export_goods' }>).good) }
    : second && first.payload.kind === 'strike' && second.payload.kind === 'strike' ? { ...first.payload, secondUid: second.payload.companyUid } : first?.payload;
  const confirmText = (() => {
    if (!first) return options.some((o) => !o.lock) ? 'Choose one above' : 'Not possible now';
    if (!def.free && !pay.given) return NO_CARD;
    if (exporting && chosen.length > 1) {
      const goods = chosen.map((o) => (o.payload as Extract<BasicActionPayload, { kind: 'export_goods' }>).good);
      const total = goods.reduce((sum, g) => sum + state.exportCard.offers[g].payout, 0);
      const what = listed(goods.map((g) => `${state.exportCard.offers[g].qty} ${GOOD_WORD[g]}`));
      return `Sell ${what} for ${total}${me === 'middle' ? ` and ${points(goods.length)}` : ''}`;
    }
    if (second) return `Strike at ${listed([first.title, second.title])}`;
    return first.confirm;
  })();
  return (
    <SheetFrame
      kicker={def.free ? 'A free action. You keep your cards' : 'For a card that you give away'} title={def.label} onClose={onClose} onBack={onBack}
      foot={(
        <>
          {!def.free && first && <GiveAway {...pay} />}
          <button type="button" className="heg-btn heg-btn-gold heg-cta" disabled={!first || (!def.free && !pay.given)} onClick={() => onConfirm(payload)}>
            {confirmText}
          </button>
        </>
      )}
    >
      <p className="heg-note">{def.sub}.</p>
      {options.length === 0 && <p className="heg-note">{def.empty}</p>}
      <div className="heg-rows">
        {options.map((o) => (
          <Row
            key={o.id} title={o.title} detail={o.detail} img={o.img} lock={o.lock} on={chosen.includes(o)} disabled={Boolean(o.lock)}
            onClick={() => setPicked(picked.includes(o.id) ? picked.filter((id) => id !== o.id) : [...picked, o.id].slice(-most))}
          />
        ))}
      </div>
    </SheetFrame>
  );
};

const LawSheet: React.FC<PayProps & { state: HegemonyState; me: RoleId | null; pid: PolicyId; canAct: boolean; onConfirm: (a: BasicActionPayload) => void }> = ({
  state, me, pid, canAct, onConfirm, onClose, onBack, ...pay
}) => {
  const def = POLICY_DEFS[pid];
  const now = state.policies[pid];
  const [target, setTarget] = useState<PolicySection | null>(null);
  const [atOnce, setAtOnce] = useState(false);
  const bill = state.proposedBills.find((b) => b.policyId === pid);
  const influence = me ? state.players[me].goods.influence : 0;
  const wanted = state.playerCount === 4 && me === 'state' ? state.stateAgenda?.targets[pid] : undefined;
  return (
    <SheetFrame
      kicker={`Law ${def.number}`} title={def.name} onClose={onClose} onBack={onBack}
      foot={canAct && (
        <>
          {target && (
            <button type="button" className="heg-check" role="checkbox" aria-checked={atOnce} disabled={influence < 1} onClick={() => setAtOnce(!atOnce)}>
              <i aria-hidden="true">{atOnce ? '✓' : ''}</i>
              <span>Vote at once, for 1 Influence<small>{influence < 1 ? 'You have no Influence. The vote is at the end of the round.' : `You have ${influence}. Otherwise the vote is at the end of the round.`}</small></span>
            </button>
          )}
          {target && <GiveAway {...pay} />}
          <button
            type="button" className="heg-btn heg-btn-gold heg-cta" disabled={!target || !pay.given}
            onClick={() => target && onConfirm({ kind: 'propose_bill', policyId: pid, target, immediateVote: atOnce && influence >= 1 })}
          >
            {!target ? 'Choose what you want instead' : pay.given ? `Propose ${lawChange(pid, now, target)}${atOnce ? ' and vote now' : ''}` : NO_CARD}
          </button>
        </>
      )}
    >
      {bill && <p className="heg-note is-gold">{fillNames(`{${bill.proposer}} proposed ${lawChange(pid, now, bill.target)}. The vote is at the end of the round.`, state.players, me)}</p>}
      <div className="heg-rows">
        {SECTIONS.map((sec) => {
          const helps = goodFor(pid, sec);
          const lock = sec === now ? null : billLock(state, me ?? 'working', pid, sec);
          return (
            <Row
              key={sec} on={canAct ? target === sec : undefined} disabled={!canAct || sec === now || Boolean(lock)} lock={canAct ? lock : null} onClick={() => setTarget(sec)}
              title={<>{sec}: {def.sections[sec]}{sec === now && <mark>In force now</mark>}{wanted === sec && <mark className="is-wanted">What you want</mark>}</>}
              detail={<>{lawText(state, pid, sec)}{helps && state.turnOrder.includes(helps) && ` At the end of the game it counts for ${helps === me ? 'you' : CLASS_NAME[helps]}.`}</>}
            />
          );
        })}
      </div>
      {canAct && <p className="heg-note">If the table says yes, you get 3 points. Everybody whose votes helped gets 1.</p>}
    </SheetFrame>
  );
};

const CardSheet: React.FC<{ state: HegemonyState; me: RoleId; card: HegemonyCard; canPlay: boolean; onPlay: (companyUid?: string) => void; onGiveAway: () => void; onClose: () => void }> = ({
  state, me, card, canPlay, onPlay, onGiveAway, onClose,
}) => {
  const choice = canPlay ? cardChoice(state, card) : null;
  const [picked, setPicked] = useState<string | null>(null);
  const target = choice && (choice.options.length === 1 ? choice.options[0].id : picked);
  return (
    <SheetFrame
      kicker="One of your cards" title={card.title} onClose={onClose}
      foot={canPlay && (
        <div className="heg-two">
          <button type="button" className="heg-btn heg-cta" onClick={onGiveAway}>Give it away <small>for a basic action</small></button>
          <button type="button" className="heg-btn heg-btn-gold heg-cta" disabled={Boolean(choice) && !target} onClick={() => onPlay(target ?? undefined)}>
            {choice && !target ? 'Choose a company' : <><Sparkles size={17} aria-hidden="true" /> Use this card</>}
          </button>
        </div>
      )}
    >
      <p className="heg-cardtext">{card.effectText}</p>
      {canPlay && cardNotes(state, me, card).map((note) => <p key={note} className="heg-note is-gold">{note}</p>)}
      {choice && (
        <>
          <h4>{choice.ask}</h4>
          <div className="heg-rows">{choice.options.map((o) => <Row key={o.id} title={o.title} detail={o.detail} img={o.img} on={target === o.id} onClick={() => setPicked(o.id)} />)}</div>
        </>
      )}
      <p className="heg-note">
        {state.mainDone && getActiveRole(state) === me ? 'You have had your card for this turn. Next turn you can use this one, or give it away.'
          : !canPlay ? 'You can use it when it is your turn, or give it away for a basic action.'
          : canTakeFreeAction(state, me) ? 'It takes this turn. You have a free action as well, now or afterwards.' : 'It takes this turn.'}
      </p>
    </SheetFrame>
  );
};

const CompanySheet: React.FC<{ board: Board; co: CompanyInstance; onClose: () => void }> = ({ board: { state, me, mine, defs, open }, co, onClose }) => {
  const status = companyStatus(co);
  const back: Sheet = { k: 'company', uid: co.uid };
  const places = [...co.workers, ...(co.bonusWorker ? [co.bonusWorker] : [])];
  const acts: React.ReactNode[] = [];
  const act = (key: ActionKey, label: string) => {
    const def = defs.find((d) => d.key === key);
    const own = def?.options.filter((o) => o.id === co.uid || o.id.startsWith(`${co.uid}:`)) ?? [];
    if (!def || !own.length) return;
    const lock = own.some((o) => !o.lock) ? null : own.find((o) => !o.current)?.lock ?? own[0].lock;
    acts.push(<Row key={key} title={label} detail={def.free ? 'A free action' : 'For a card that you give away'} lock={lock} disabled={Boolean(lock)} onClick={() => open({ k: 'choose', key, prefix: co.uid, back })} />);
  };
  if (mine && !state.mainDone && (me === 'working' || me === 'middle')) {
    const lock = canSendTo(state, me, co.uid) ? null
      : !co.active ? 'It is closed by law'
      : co.automated ? 'It runs without workers'
      : needsWorkers(co) === 0 && !(me === 'working' && co.middleBonusWcSkill && !co.bonusWorker) ? 'All places are taken'
      : 'None of the workers you can move fits the free place';
    acts.push(<Row key="send" title="Send a worker here" detail="For a card that you give away" lock={lock} disabled={Boolean(lock)} onClick={() => open({ k: 'assign', companyUid: co.uid, back })} />);
  }
  act('strike', 'Call a strike');
  act('extra_shift', 'Run an extra shift');
  act('adjust_wage', 'Change the wage');
  act('give_bonus', co.strike ? 'Pay a bonus of 5 and end the strike' : 'Pay a bonus of 5');
  act('sell_company', `Sell it for ${co.cost}`);
  return (
    <SheetFrame kicker={`${co.owner === me ? 'Yours' : upper(CLASS_NAME[co.owner])} · ${INDUSTRY_META[co.industry].name}`} title={co.name} onClose={onClose}>
      <div className="heg-hero">
        <Picture src={co.image} />
        <p>
          <b className={`tone-${status.tone}`}>{status.text}.</b> It makes {outputOf(co)} {GOOD_WORD[co.produces]} every round{co.machinery ? `, ${co.machineryBonus} of them with its machine` : ''}.
        </p>
      </div>
      {co.automated ? <p className="heg-note">It runs without workers, so it pays no wages.</p> : (
        <>
          <h4>Who works here</h4>
          <div className="heg-bag">
            {places.map((w) => <span key={w.id} style={colorVar(ROLE_META[w.owner].color)}><Icon src={workerSprite(w)} alt="" />{upper(SKILL_WORD[w.skill])}{w.committed && <small> stays until the end of the round</small>}</span>)}
            {emptySlots(co).map((s, i) => <span key={i} className="is-free">Free: {s === 'unskilled' ? 'any worker' : `a ${SKILL_WORD[s]}`}</span>)}
            {co.middleBonusWcSkill && !co.bonusWorker && (
              <span className="is-free">Free for the Working Class: {co.middleBonusWcSkill === 'unskilled' ? 'any worker' : `a ${SKILL_WORD[co.middleBonusWcSkill]}`}. Then it makes {co.middleBonusOutput} more</span>
            )}
          </div>
          {paysWages(co) && (
            <>
              <h4>Wage for all its workers together</h4>
              <div className="heg-bag">
                {co.wages.map((wage, i) => <span key={i} data-tone={co.wageLevel === i + 1 ? 'good' : undefined}>{upper(WAGE_WORD[(i + 1) as 1 | 2 | 3])} <b>{wage}</b>{co.wageLevel === i + 1 && ' now'}</span>)}
              </div>
              <p className="heg-note">{co.owner === 'middle' ? 'Only a worker of the Working Class gets it. ' : ''}The law demands {WAGE_WORD[getMinWageLevel(state.policies)]} wages{getMinWageLevel(state.policies) === 3 ? '' : ' or more'}.</p>
            </>
          )}
        </>
      )}
      {acts.length > 0 && <><h4>What you can do here</h4><div className="heg-rows">{acts}</div></>}
    </SheetFrame>
  );
};

export interface SheetsProps {
  board: Board;
  sheet: Sheet | null;
  /** The card that is meant to be given away. */
  giving: string | null;
  onGive: (id: string | null) => void;
  /** Makes a move of this player and closes the sheet. */
  act: (move: (now: HegemonyState) => HegemonyState) => void;
  onClose: () => void;
  points: (role: RoleId) => number;
}

export const Sheets: React.FC<SheetsProps> = ({ board, sheet, giving, onGive, act, onClose, points }) => {
  const { state, me, mine, defs, open } = board;
  if (!sheet) return null;
  const hand = me ? state.players[me].hand : [];
  const canPlay = mine && !state.mainDone && hand.length > 0;
  const given = hand.length === 1 ? hand[0].id : hand.find((c) => c.id === giving)?.id ?? null;
  const pay = { hand, given, onGive, onClose };
  const backTo = (back?: Sheet) => (back ? () => open(back) : undefined);
  const basic = (action: BasicActionPayload) => { if (me && given) act((now) => performBasicAction(now, me, given, action)); };
  const free = (action: FreeActionPayload) => { if (me) act((now) => performFreeAction(now, me, action)); };
  const defOf = (key: ActionKey) => defs.find((d) => d.key === key);
  const openAction = (d: ActionDef, back: Sheet) => open(d.key === 'assign_workers' ? { k: 'assign', back } : d.key === 'buy_goods' ? { k: 'buy', back } : { k: 'choose', key: d.key, back });

  switch (sheet.k) {
    case 'card': {
      const card = hand.find((c) => c.id === sheet.id);
      return card && me ? (
        <CardSheet
          key={card.id} state={state} me={me} card={card} canPlay={canPlay} onClose={onClose}
          onPlay={(companyUid) => act((now) => playActionCardEffect(now, me, card.id, companyUid))} onGiveAway={() => { onGive(card.id); open({ k: 'list', free: false }); }}
        />
      ) : null;
    }
    case 'list': {
      if (!mine || !me || (!sheet.free && !canPlay)) return null;
      const list = defs.filter((d) => d.free === sheet.free).map((d) => ({ d, lock: actionLock(d) })).sort((a, b) => Number(Boolean(a.lock)) - Number(Boolean(b.lock)));
      const usedUp = sheet.free && state.players[me].usedFreeActionThisTurn;
      const card = hand.find((c) => c.id === given);
      return (
        <SheetFrame kicker={sheet.free ? 'One each turn. You keep your cards' : 'It takes this turn'} title={sheet.free ? 'Free actions' : card ? `Give away “${card.title}”` : 'Give a card away and…'} onClose={onClose}>
          {usedUp && <p className="heg-note is-gold">You have taken your free action this turn.</p>}
          <div className="heg-rows">
            {list.map(({ d, lock }) => <Row key={d.key} title={d.label} detail={d.sub} img={d.img} lock={usedUp ? null : lock} disabled={usedUp || !d.options.length} onClick={() => openAction(d, sheet)} />)}
          </div>
        </SheetFrame>
      );
    }
    case 'choose': {
      const def = defOf(sheet.key);
      if (!def || (!def.free && !canPlay)) return null;
      if (sheet.key === 'propose_bill') {
        return (
          <SheetFrame kicker="For a card that you give away" title="Which law do you want to change?" onClose={onClose} onBack={backTo(sheet.back)}>
            <div className="heg-rows">
              {POLICY_ORDER.map((pid) => {
                const now = state.policies[pid];
                const locks = getAdjacentSections(now).map((sec) => billLock(state, me!, pid, sec));
                const lock = locks.every(Boolean) ? locks[0] : null;
                return <Row key={pid} title={`${POLICY_DEFS[pid].number}. ${POLICY_DEFS[pid].name}`} detail={`Now ${now}: ${POLICY_DEFS[pid].sections[now]}`} lock={lock} disabled={Boolean(lock)} onClick={() => open({ k: 'law', pid, back: sheet })} />;
              })}
            </div>
          </SheetFrame>
        );
      }
      const groups = [...new Set(def.options.map((o) => o.id.split(':')[0]))];
      if (!sheet.prefix && (sheet.key === 'adjust_wage' || sheet.key === 'adjust_price') && groups.length) {
        // Three levels each: first which company or which good, then the level.
        return (
          <SheetFrame kicker="A free action. You keep your cards" title={def.label} onClose={onClose} onBack={backTo(sheet.back)}>
            <p className="heg-note">{def.sub}.</p>
            <div className="heg-rows">
              {groups.map((id) => {
                const own = def.options.filter((o) => o.id.startsWith(`${id}:`));
                const lock = own.some((o) => !o.lock) ? null : own.find((o) => !o.current)?.lock ?? own[0].lock;
                const co = state.companies.find((c) => c.uid === id);
                return <Row key={id} img={own[0].img} title={co ? co.name : GOOD_META[id as MarketGoodType].name} detail={own[0].detail.split('. ')[0]} lock={lock} disabled={Boolean(lock)} onClick={() => open({ k: 'choose', key: sheet.key, prefix: id, back: sheet })} />;
              })}
            </div>
          </SheetFrame>
        );
      }
      return (
        <ChooseSheet key={`${sheet.key} ${sheet.prefix ?? ''} ${sheet.pick ?? ''}`} state={state} me={me} def={def} prefix={sheet.prefix} pick={sheet.pick} {...pay} onBack={backTo(sheet.back)} onConfirm={(a) => (def.free ? free(a as FreeActionPayload) : basic(a as BasicActionPayload))} />
      );
    }
    case 'assign':
      return canPlay && me ? <AssignSheet state={state} role={me} workerId={sheet.workerId} companyUid={sheet.companyUid} {...pay} onBack={backTo(sheet.back)} onConfirm={(assignments) => basic({ kind: 'assign_workers', assignments })} /> : null;
    case 'buy':
      return canPlay && (me === 'working' || me === 'middle') ? <BuySheet state={state} role={me} good={sheet.good} {...pay} onBack={backTo(sheet.back)} onConfirm={basic} /> : null;
    case 'law':
      return <LawSheet key={sheet.pid} state={state} me={me} pid={sheet.pid} canAct={canPlay} {...pay} onBack={backTo(sheet.back)} onConfirm={basic} />;
    case 'company': {
      const co = state.companies.find((c) => c.uid === sheet.uid);
      return co ? <CompanySheet board={board} co={co} onClose={onClose} /> : null;
    }
    case 'standings':
      return (
        <SheetFrame kicker={`Round ${state.round} of ${ROUNDS}`} title="All classes" onClose={onClose}>
          {[...state.turnOrder].sort((a, b) => points(b) - points(a)).map((r) => <Standing key={r} state={state} role={r} me={me} points={points(r)} />)}
        </SheetFrame>
      );
    case 'pile': {
      const p = me && state.players[me];
      return p ? (
        <SheetFrame kicker={`${plural(p.deck.length, 'card')} left to draw`} title="Your cards so far" onClose={onClose}>
          <p className="heg-note">Every round you get 5 new cards. When there are none left to draw, these are shuffled and come again.</p>
          {!p.discard.length && <p className="heg-note">You have not used a card yet.</p>}
          {[...p.discard].reverse().map((c) => <div key={c.id} className="heg-oldcard"><strong>{c.title}</strong><p>{c.effectText}</p></div>)}
        </SheetFrame>
      ) : null;
    }
    case 'log':
      return (
        <SheetFrame kicker="The newest first" title="What happened" onClose={onClose}>
          <ol className="heg-log">
            {state.log.map((line, i) => {
              const round = typeof line === 'string' ? null : line.round;
              const before = state.log[i - 1];
              const starts = round !== null && (i === 0 || typeof before === 'string' || before.round !== round);
              return (
                <li key={state.log.length - i}>
                  {starts && <h4>Round {round}</h4>}
                  <p style={typeof line === 'object' && line.role ? colorVar(ROLE_META[line.role].color) : undefined}>{logText(line, state.players, me)}</p>
                </li>
              );
            })}
          </ol>
        </SheetFrame>
      );
    case 'rules':
      return <HegRules state={state} me={me} onClose={onClose} />;
  }
};
