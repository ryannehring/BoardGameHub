/** Votes, strikes and the end of a round: what the whole table reads together, each on their own device. */
import React, { useEffect, useRef } from 'react';
import { ArrowRight, Check, Eye, Hourglass, ThumbsDown, ThumbsUp, WifiOff } from 'lucide-react';
import { readingMs } from '../../../hub/autoCloseCutscenes';
import { CombatCutsceneModal } from '../../../hub/CombatCutsceneShell';
import { CoachTip, useFreshScreen, type FirstTimeTips } from '../../../hub/partyCoach';
import { useSteps } from '../../../hub/useSteps';
import { HEGEMONY_CUTOUT_ASSETS } from '../cutoutAssets';
import { HEGEMONY_ASSETS, POLICY_DEFS, ROLE_META } from '../data';
import { does, leadText, ledgerNotes, meFirst, personAt, personIn, resultText, ROUNDS, sceneWords, scoreNotes, stillToVote, voteNotes, voteParts, whoPlays } from '../tell';
import type { HegemonyCutsceneEvent, HegemonyState, RoleId } from '../types';
import { CLASS_NAME, goodFor, lawQuestion, lawText, ledgerParts, logText, plural, points, signed, upper } from '../words';
import { colorVar, Icon, Picture, RES, SheetFrame, Stepper } from './HegParts';

const { workers: PEOPLE } = HEGEMONY_CUTOUT_ASSETS;

const Cube: React.FC<{ role: RoleId; dim?: boolean }> = ({ role, dim }) => (
  <i className="heg-cube" data-dim={dim || undefined} style={{ background: ROLE_META[role].color }} title={ROLE_META[role].name}>{ROLE_META[role].shortName[0]}</i>
);

// ---------------------------------------------------------------- An open vote

export interface Ballot { stance: 'favor' | 'against' | null; paid: number }

/** For and against, and how much Influence. Nobody sees what the others chose before the count. */
export const VoteSheet: React.FC<{
  state: HegemonyState;
  me: RoleId;
  tips: FirstTimeTips;
  ballot: Ballot;
  away?: ReadonlySet<string>;
  onStandIn?: (role: RoleId, on: boolean) => void;
  onBallot: (next: Ballot) => void;
  onVote: () => void;
  onPeek: () => void;
}> = ({ state, me, tips, ballot, away, onStandIn, onBallot, onVote, onPeek }) => {
  const el = state.activeElection!;
  const own = el.proposer === me;
  const { stance, paid } = ballot;
  const setStance = (next: Ballot['stance']) => onBallot({ stance: next, paid });
  const fresh = useFreshScreen(`${state.round} ${el.policyId} ${el.targetSection} ${me}`, 700);
  const def = POLICY_DEFS[el.policyId];
  const influence = state.players[me].goods.influence;
  const cubes = me === 'state' ? 0 : el.drawnCubes.filter((c) => c === me).length;
  const helps = goodFor(el.policyId, el.targetSection);
  const others = state.turnOrder.filter((r) => r !== me);
  const open = stillToVote(state, el);
  const gone = away ? open.filter((r) => r !== me && !state.players[r].standIn && away.has(r)) : [];
  return (
    <div {...fresh}>
      <SheetFrame
        kicker={`${el.immediate ? `${personAt(state, el.proposer, me)} ${does(state, el.proposer, me, 'want')} a vote right now` : `Proposed by ${personIn(state, el.proposer, me)}`}${state.proposedBills.length && !el.immediate ? ` · ${state.proposedBills.length} more after this` : ''}`}
        title={lawQuestion(el.policyId, el.fromSection, el.targetSection)}
        aside={<button type="button" className="heg-btn" onClick={onPeek}><Eye size={16} aria-hidden="true" /> Peek Board</button>}
        foot={(
          <>
            {!own && (
              <div className="heg-two">
                <button type="button" className="heg-btn heg-stance is-yes" aria-pressed={stance === 'favor'} onClick={() => setStance('favor')}><ThumbsUp size={18} aria-hidden="true" /> For it</button>
                <button type="button" className="heg-btn heg-stance is-no" aria-pressed={stance === 'against'} onClick={() => setStance('against')}><ThumbsDown size={18} aria-hidden="true" /> Against it</button>
              </div>
            )}
            {influence > 0 && <Stepper label="Add Influence" note={`You have ${influence}. Each one is one more vote.`} value={paid} min={0} max={influence} onChange={(n) => onBallot({ stance, paid: n })} />}
            <button type="button" className="heg-btn heg-btn-gold heg-cta" disabled={!stance} onClick={onVote}>
              {!stance ? 'For or against?' : `Vote ${stance === 'favor' ? 'for it' : 'against it'}${paid ? ` with ${paid} Influence` : ''}`}
            </button>
          </>
        )}
      >
        {gone.map((r) => (
          <div key={r} className="heg-away-box" role="status">
            <WifiOff size={16} aria-hidden="true" />
            <span><b>Waiting for {personAt(state, r, me)}</b> Their phone is asleep or offline.</span>
            {onStandIn && (
              <button type="button" className="heg-btn" onClick={() => onStandIn(r, true)}>
                Let the computer play for {personAt(state, r, me)}
              </button>
            )}
          </div>
        ))}
        <div className="heg-change">
          <div><small>Now: {def.name}&nbsp;{el.fromSection}</small>{lawText(state, el.policyId, el.fromSection)}</div>
          <div className="to"><small>If it passes: {def.name}&nbsp;{el.targetSection}</small>{lawText(state, el.policyId, el.targetSection)}</div>
        </div>
        {helps && state.turnOrder.includes(helps) && <p className="heg-note is-gold">At the end of the game {def.name} {el.targetSection} is worth points for {helps === me ? 'you' : CLASS_NAME[helps]}.</p>}
        <div className="heg-cubes" aria-label="Five cubes from the bag">{el.drawnCubes.map((c, i) => <Cube key={i} role={c} dim={c === 'middle' && state.playerCount === 2} />)}</div>
        <p className="heg-note">
          {cubes ? `${cubes === 5 ? 'All' : cubes} of the five cubes ${cubes === 1 ? 'is yours and votes' : 'are yours and vote'} as you do.`
            : influence ? 'None of the five cubes is yours. Only Influence makes your vote count.'
            : 'None of the five cubes is yours, and you have no Influence. Your vote changes nothing this time.'}
          {state.playerCount === 2 && el.drawnCubes.includes('middle') && (el.drawnCubes.filter((c) => c === 'middle').length === 1 ? ' The yellow one does not count with two players.' : ' The yellow ones do not count with two players.')}
          {own && ' It is your own proposal, so you vote for it.'}
        </p>
        <div className="heg-bag">
          {others.map((r) => {
            const isOut = open.includes(r) && !state.players[r].standIn && away?.has(r);
            return (
              <span key={r} style={colorVar(ROLE_META[r].color)}>
                {!open.includes(r) ? <Check size={15} aria-hidden="true" /> : isOut ? <WifiOff size={14} aria-hidden="true" /> : <Hourglass size={14} aria-hidden="true" />}
                {personAt(state, r, me)}: {!open.includes(r) ? 'ready' : isOut ? 'offline' : 'still choosing'}
              </span>
            );
          })}
        </div>
        <div className="tc-theme">
          <CoachTip tips={tips} id="vote" title="How a vote works">
            Every cube votes as its class does. Then everybody can add Influence, in secret. More votes for it than against it, and the law changes.
          </CoachTip>
        </div>
      </SheetFrame>
    </div>
  );
};

/** The window is closed for a look at the board. */
export const PeekBar: React.FC<{ label: string; back: string; onBack: () => void }> = ({ label, back, onBack }) => (
  <div className="bgh-cs-peek-bar" role="status">
    <span className="bgh-cs-peek-label"><strong>{label}</strong></span>
    <button type="button" className="bgh-cs-btn is-primary" onClick={onBack}><Eye size={13} aria-hidden="true" /> {back} <kbd className="bgh-cs-kbd">P</kbd></button>
  </div>
);

// ---------------------------------------------------------------- Scenes

const CUBE_MS = 1000;
const INFLUENCE_MS = 1500;
const BEFORE_RESULT_MS = 1100;

/** How long online computers wait for a vote scene to reveal its cubes, Influence bids, and result. */
export function votePatienceMs(scene: HegemonyCutsceneEvent, state: HegemonyState): number {
  const vote = scene.vote;
  if (!vote) return 12_000;
  const parts = voteParts(vote, state.playerCount);
  const revealMs = parts.reduce((sum, p) => sum + (p.cube ? CUBE_MS : INFLUENCE_MS), 0) + BEFORE_RESULT_MS;
  const readText = [
    resultText(vote),
    lawText(state, vote.policyId, vote.passed ? vote.to : vote.from),
    ...voteNotes(vote, scene.role, state, null),
  ].join(' ');
  return Math.max(12_000, revealMs + Math.max(5_000, readingMs(readText)));
}

interface SceneProps {
  scene: HegemonyCutsceneEvent;
  state: HegemonyState;
  me: RoleId | null;
  peeking: boolean;
  onPeek: () => void;
  /** The count is over, so the board may show what came of it. */
  onTold: () => void;
  onOff: () => void;
  onClose: () => void;
}

const VoteCount: React.FC<{ scene: HegemonyCutsceneEvent; state: HegemonyState; me: RoleId | null; at: number; rolling: boolean }> = ({ scene, state, me, at, rolling }) => {
  const vote = scene.vote!;
  const parts = voteParts(vote, state.playerCount);
  // On a small phone the result comes up below the edge of the window
  const result = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!rolling) result.current?.scrollIntoView({ block: 'nearest', behavior: calm ? 'auto' : 'smooth' });
  }, [rolling]);
  const side = (favor: boolean) => {
    const here = parts.slice(0, at + 1).filter((p) => p.favor === favor && p.votes > 0);
    return (
      <div className={favor ? 'is-yes' : 'is-no'}>
        <span>{favor ? 'For it' : 'Against it'}</span>
        <b key={here.length}>{here.reduce((n, p) => n + p.votes, 0)}</b>
        <p>{here.map((p) => (p.cube ? <Cube key={p.key} role={p.role} /> : <em key={p.key} style={colorVar(ROLE_META[p.role].color)}><Icon src={RES.influence} alt="Influence" /> +{p.votes} {personIn(state, p.role, me).replace(/^the /, '')}</em>))}</p>
      </div>
    );
  };
  const ignored = parts.slice(0, at + 1).filter((p) => p.votes === 0);
  return (
    <div className="heg-votes">
      <div className="heg-votes-sides">{side(true)}{side(false)}</div>
      {ignored.length > 0 && <p className="heg-votes-out">{ignored.map((p) => <Cube key={p.key} role={p.role} dim />)} {ignored.length === 1 ? 'does' : 'do'} not count with two players.</p>}
      <div ref={result} className="heg-votes-end" data-told={!rolling || undefined}>
        <strong className={vote.passed ? 'tone-good' : 'tone-bad'}>{resultText(vote)}</strong>
        <p><b>{vote.passed ? 'From now on:' : 'It stays as it is:'}</b> {lawText(state, vote.policyId, vote.passed ? vote.to : vote.from)}</p>
        {voteNotes(vote, scene.role, state, me).map((note) => <p key={note}>{note}</p>)}
      </div>
    </div>
  );
};

/** The cubes are turned one by one, then comes the Influence, and only then the result. */
const VoteScene: React.FC<SceneProps> = ({ scene, state, me, peeking, onPeek, onTold, onOff, onClose }) => {
  const parts = voteParts(scene.vote!, state.playerCount);
  const steps = [...parts.map((p, i) => ({ ms: (p.cube ? CUBE_MS : INFLUENCE_MS) + (i === parts.length - 1 ? BEFORE_RESULT_MS : 0) })), { ms: 0 }];
  const [at] = useSteps('hegemony.vote', `${state.seed} ${scene.seq}`, steps);
  const rolling = at < steps.length - 1;
  useEffect(() => { if (!rolling) onTold(); }, [rolling]);
  return (
    <CombatCutsceneModal
      {...sceneWords(scene, state, me)} accentColor={ROLE_META[scene.role].color} rolling={rolling}
      peekBoard={peeking} onTogglePeek={onPeek} onDisableCutscenes={onOff} onClose={onClose}
    >
      {(hidden) => <VoteCount scene={scene} state={state} me={me} at={at} rolling={hidden} />}
    </CombatCutsceneModal>
  );
};

const EVENT_ART: Partial<Record<HegemonyCutsceneEvent['kind'], readonly string[]>> = {
  union: [PEOPLE.workingSkilled, PEOPLE.workingSkilled, PEOPLE.workingSkilled, PEOPLE.workingSkilled],
  demonstration: [PEOPLE.workingUnskilled, HEGEMONY_ASSETS.tokens.demo, PEOPLE.workingUnskilled],
  crisis: [PEOPLE.stateServant, RES.money],
};

export const Scene: React.FC<SceneProps> = (props) => {
  const { scene, state, me, peeking, onPeek, onOff, onClose } = props;
  if (scene.vote) return <VoteScene {...props} />;
  return (
    <CombatCutsceneModal
      {...sceneWords(scene, state, me)} accentColor={ROLE_META[scene.role].color}
      peekBoard={peeking} onTogglePeek={onPeek} onDisableCutscenes={onOff} onClose={onClose}
    >
      <div className="heg-event">
        {scene.companies?.map((c) => <figure key={c.name}><Picture src={c.image}><img className="heg-token" src={HEGEMONY_ASSETS.tokens.strike} alt="" /></Picture><figcaption>{c.name}</figcaption></figure>)}
        {EVENT_ART[scene.kind]?.map((src, i) => <img key={i} src={src} alt="" />)}
      </div>
    </CombatCutsceneModal>
  );
};

// ---------------------------------------------------------------- The two pages at the end of a round

export const isPage = (scene: HegemonyCutsceneEvent): boolean => scene.kind === 'production' || scene.kind === 'scoring';

const Ledger: React.FC<{ scene: HegemonyCutsceneEvent; state: HegemonyState; me: RoleId | null }> = ({ scene, state, me }) => (
  <>
    {meFirst(state.turnOrder, me).map((r) => {
      const l = scene.ledger?.[r];
      return l && (
        <section key={r} className="heg-end" data-me={r === me || undefined} style={{ ...colorVar(ROLE_META[r].color), background: ROLE_META[r].bg }}>
          <header><strong>{r === me ? 'You' : whoPlays(state, r)}</strong><span><Icon src={RES.money} alt="Money" />{l.before} <ArrowRight size={17} aria-label="to" /> <b>{l.after}</b></span></header>
          <div className="heg-bag">{ledgerParts(r, l).map((p) => <span key={p.label} data-tone={p.amount < 0 ? 'bad' : 'good'}>{upper(p.label)} <b>{signed(p.amount)}</b></span>)}</div>
          {ledgerNotes(r, l, r === me).map((note) => <p key={note}>{note}</p>)}
        </section>
      );
    })}
  </>
);

const Points: React.FC<{ scene: HegemonyCutsceneEvent; state: HegemonyState; me: RoleId | null }> = ({ scene, state, me }) => (
  <>
    {meFirst(state.turnOrder, me).map((r) => {
      const s = scene.scores?.[r];
      return s && (
        <section key={r} className="heg-end" data-me={r === me || undefined} style={{ ...colorVar(ROLE_META[r].color), background: ROLE_META[r].bg }}>
          <header><strong>{r === me ? 'You' : whoPlays(state, r)}</strong><span>{signed(s.gained)} <ArrowRight size={17} aria-hidden="true" /> <b>{points(s.total)}</b></span></header>
          {scoreNotes(s).map((note) => <p key={note}>{note}</p>)}
        </section>
      );
    })}
  </>
);

/** Everybody closes it for themselves, even when somebody else has already gone on. */
export const RoundPage: React.FC<{
  scene: HegemonyCutsceneEvent;
  state: HegemonyState;
  me: RoleId | null;
  tips: FirstTimeTips;
  /** What the button at the end does. */
  label: string;
  onClose: () => void;
  onPeek?: () => void;
}> = ({ scene, state, me, tips, label, onClose, onPeek }) => {
  const fresh = useFreshScreen(String(scene.seq), 700);
  const money = scene.kind === 'production';
  // The page opens in the same moment, so the last move of the round would go by unseen
  const last = money && state.log.find((line) => typeof line === 'object' && line.role && line.round === scene.round);
  const loan = me && (scene.ledger?.[me]?.loans ?? 0) > 0;
  return (
    <div {...fresh}>
      <SheetFrame
        key={scene.seq} wide kicker={`The end of round ${scene.round} of ${ROUNDS}`} title={money ? 'What came in and what went out' : `The points of round\u00a0${scene.round}`} closeLabel="Close this page"
        aside={onPeek && <button type="button" className="heg-btn" onClick={onPeek}><Eye size={16} aria-hidden="true" /> Peek Board</button>}
        onClose={onPeek ? undefined : onClose} foot={<button type="button" className="heg-btn heg-btn-gold heg-cta" onClick={onClose}>{label}</button>}
      >
        {last && <p className="heg-note">The last move: {logText(last, state.players, me)}</p>}
        {money ? <Ledger scene={scene} state={state} me={me} /> : <Points scene={scene} state={state} me={me} />}
        {!money && <p className="heg-note is-gold">{pageLead(scene, state, me)}</p>}
        {loan && (
          <div className="tc-theme">
            <CoachTip tips={tips} id="loan" title="You have a loan">
              It costs 5 at the start of every round. With 50 money you can pay it back as a free action. If you do not, it costs points at the end.
            </CoachTip>
          </div>
        )}
      </SheetFrame>
    </div>
  );
};

/** Who leads, as it was when the page was written. */
const pageLead = (scene: HegemonyCutsceneEvent, state: HegemonyState, me: RoleId | null) => leadText(
  { ...state, players: Object.fromEntries((Object.keys(state.players) as RoleId[]).map((r) => [r, { ...state.players[r], vp: scene.scores?.[r]?.total ?? state.players[r].vp }])) as HegemonyState['players'] },
  me,
);

/** What the button at the end of a page says. */
export function goOnLabel(scene: Pick<HegemonyCutsceneEvent, 'kind' | 'round'>, state: HegemonyState): string {
  if (state.round !== scene.round || state.phase !== scene.kind) return 'Go on';
  if (scene.kind === 'scoring') return scene.round >= ROUNDS ? 'Count the final points' : `Start round ${scene.round + 1}`;
  const bills = state.proposedBills.length;
  return bills ? `Go on to ${bills === 1 ? 'the vote' : plural(bills, 'vote')}` : 'Go on to the points';
}
