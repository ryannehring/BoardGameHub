import React from 'react';
import { Dices } from 'lucide-react';
import { listNames } from '../../hub/words';
import { ChooseRacers } from './ChooseRacers';
import { getRacerDef } from './data';
import { getBorrowedPower, getPlayer, getRacer, getRacerDisplayName, getStartSpace, hasPower } from './engine';
import { RacerArt } from './RacerArt';
import { cardsOf, OwnerTag, Powers, RacerChoice, type ShowCards } from './RacersPanel';
import { careful, rideTo, statusOf, toGo, walkFor, walkWords } from './tell';
import type { ActiveRacer, MagicalAthleteAction, MagicalAthleteState, PendingPrompt, RacerId } from './types';

interface QuestionProps {
  state: MagicalAthleteState;
  top: PendingPrompt;
  /** The racer that is marked, when somebody chooses from cards. */
  picked: RacerId | null;
  onPicked: (id: RacerId) => void;
  onAction: (action: MagicalAthleteAction) => void;
  onCards: ShowCards;
}

/** The racer whose player is asked. */
export const racerOf = (state: MagicalAthleteState, top: PendingPrompt | undefined): ActiveRacer | undefined => {
  if (!top) return undefined;
  if ('racerInstanceId' in top) return getRacer(state, top.racerInstanceId);
  if (top.kind === 'critic_interrupt') return getRacer(state, top.criticInstanceId);
  return top.kind === 'reaction_choice' ? getRacer(state, top.sourceInstanceId) : undefined;
};

const Option: React.FC<{ go?: boolean; art?: ActiveRacer; borrowed?: RacerId | null; note?: React.ReactNode; disabled?: boolean; onClick: () => void; children: React.ReactNode }> = ({
  go, art, borrowed, note, disabled, onClick, children,
}) => (
  <button type="button" className={go ? 'ma-go' : 'ma-option'} disabled={disabled} onClick={onClick}>
    {art && <RacerArt racerId={art.racerId} isWeremouth={art.isWeremouth} borrowed={borrowed} size="3em" width="2em" />}
    <span>{children}{note && <small>{note}</small>}</span>
  </button>
);

const Numbers: React.FC<{ onPick: (value: number) => void }> = ({ onPick }) => (
  <div className="ma-numbers">
    {[1, 2, 3, 4, 5, 6].map((n) => <button key={n} type="button" onClick={() => onPick(n)}>{n}</button>)}
  </div>
);

const Group: React.FC<{ title?: string; children: React.ReactNode }> = ({ title, children }) => (
  <div className="ma-group">
    {title && <h3>{title}</h3>}
    {children}
  </div>
);

/** What else is possible: beside the big button where there is room, below it on a phone. */
const Others: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const groups = React.Children.toArray(children);
  return groups.length > 0 ? <div className="ma-others">{groups}</div> : null;
};

/** The racer it is all about now, with every word of its powers. A tap shows its card. */
export const OnTheMove: React.FC<{ state: MagicalAthleteState; racer: ActiveRacer; meId?: string | null; onCards: ShowCards }> = ({ state, racer, meId = null, onCards }) => (
  <button type="button" className="ma-asks" onClick={() => onCards(cardsOf(state, racer))}>
    <RacerArt racerId={racer.racerId} isWeremouth={racer.isWeremouth} borrowed={getBorrowedPower(state, racer)} size="4.6em" width="2.9em" />
    <span>
      <span className="ma-rr-head">
        <strong>{getRacerDisplayName(state, racer)}</strong>
        {racer.ownerId !== meId && <OwnerTag state={state} ownerId={racer.ownerId} meId={meId} />}
        <em>{[statusOf(state, racer), toGo(state, racer)].filter(Boolean).join(' · ')}</em>
      </span>
      <Powers state={state} racer={racer} meId={meId} full />
    </span>
  </button>
);

/** What you decide now. The line above the table asks the question; here are the racer it is about and the answers. */
export const Question: React.FC<QuestionProps> = (props) => {
  const { state, top, onCards } = props;
  const racer = racerOf(state, top);
  return (
    <section className="ma-panel ma-question" aria-label="Your move">
      {racer && <OnTheMove state={state} racer={racer} meId={top.actorPlayerId} onCards={onCards} />}
      <Answers {...props} />
    </section>
  );
};

const Answers: React.FC<QuestionProps> = ({ state, top, picked, onPicked, onAction, onCards }) => {
  const playerId = top.actorPlayerId;
  const racer = racerOf(state, top);
  const name = racer ? getRacerDisplayName(state, racer) : 'your racer';
  const racers = (ids: readonly (string | undefined)[]) => ids.map((id) => getRacer(state, id)).filter((r): r is ActiveRacer => Boolean(r));
  /** One button for each racer that can be chosen. `same`: what to say of a racer on the same space, where the choice moves nobody. */
  const targets = (ids: readonly (string | undefined)[], label: (name: string) => string, action: (id: string) => MagicalAthleteAction, { powers = false, same }: { powers?: boolean; same?: string } = {}) => {
    const level = (r: ActiveRacer) => same !== undefined && r.space === racer?.space;
    return racers(ids).sort((a, b) => Number(level(a)) - Number(level(b))).map((r) => (
      <Option
        key={r.instanceId} art={r} borrowed={getBorrowedPower(state, r)} onClick={() => onAction(action(r.instanceId))}
        note={<><OwnerTag state={state} ownerId={r.ownerId} meId={playerId} /> {level(r) ? same : statusOf(state, r)}{powers && <Powers state={state} racer={r} meId={playerId} full={false} />}</>}
      >
        {label(getRacerDisplayName(state, r))}
      </Option>
    ));
  };
  /** Racers that are not in the race: here their cards say what they can do. */
  const cards = (ids: readonly RacerId[], action: (id: RacerId) => MagicalAthleteAction) => {
    const marked = picked && ids.includes(picked) ? picked : null;
    return (
      <ChooseRacers
        ids={ids} marked={marked ? [marked] : []} onMark={onPicked} rows onCards={onCards}
        go={marked && { label: `Take the power of ${getRacerDef(marked).name}`, onClick: () => onAction(action(marked)) }}
      />
    );
  };

  /** A choice that ends in a walk: how far, and how that adds up. */
  const walk = (action: MagicalAthleteAction, words: (walk: string) => string, plain: string, go = false) => {
    const sum = walkFor(state, action);
    return (
      <Option go={go} key={plain} onClick={() => onAction(action)} note={careful(state, action, sum) ?? (sum?.changed ? sum.text : undefined)}>
        {sum ? words(walkWords(sum.total)) : plain}
      </Option>
    );
  };

  switch (top.kind) {
    case 'egg_pick':
      return cards(top.options, (racerId) => ({ type: 'EGG_PICK', playerId, racerId }));

    case 'twin_pick':
      return (
        <>
          {cards(top.options, (racerId) => ({ type: 'TWIN_PICK', playerId, racerId }))}
          <Group><Option onClick={() => onAction({ type: 'TWIN_PICK', playerId, racerId: null })}>Run without another power</Option></Group>
        </>
      );

    case 'soulmate_pick':
      return <Group>{targets(top.targetInstanceIds, (r) => r, (targetInstanceId) => ({ type: 'SOULMATE_PICK', playerId, targetInstanceId }), { powers: true })}</Group>;
    case 'understudy_pick':
      return <Group>{targets(top.targetInstanceIds, (r) => `The power of ${r}`, (targetInstanceId) => ({ type: 'UNDERSTUDY_PICK', playerId, targetInstanceId }), { powers: true })}</Group>;
    case 'copy_cat_pick':
      return <Group>{targets(top.tiedLeaderIds, (r) => `The power of ${r}`, (targetInstanceId) => ({ type: 'COPY_CAT_PICK', playerId, targetInstanceId }), { powers: true })}</Group>;
    case 'mastermind_pick':
      return <Group>{targets(top.targetInstanceIds, (r) => `${r} will win`, (targetInstanceId) => ({ type: 'MASTERMIND_PICK', playerId, targetInstanceId }), { powers: true })}</Group>;
    case 'magical_athlete_target':
      return <Group>{targets(top.targetInstanceIds, (r) => `Jump to ${r}`, (targetInstanceId) => ({ type: 'MAGICAL_ATHLETE_PICK_TARGET', playerId, targetInstanceId }))}</Group>;

    case 'racer_order':
      return (
        <Group>
          <p>On your turn you move all of your racers, one after the other, in this order.</p>
          {targets(top.optionInstanceIds, (r) => r, (racerInstanceId) => ({ type: 'RACER_ORDER_PICK', playerId, racerInstanceId }), { powers: true })}
        </Group>
      );

    case 'cheatah_secret':
      return <Numbers onPick={(value) => onAction({ type: 'CHEATAH_SECRET_PICK', playerId, value })} />;
    case 'cheatah_guess':
      return <Numbers onPick={(value) => onAction({ type: 'CHEATAH_GUESS', playerId, value })} />;

    case 'pre_roll': {
      const first = (
        <>
          {top.canKraken && <Option onClick={() => onAction({ type: 'USE_KRAKEN', playerId })} note="Once per race">Pull all rivals here and trip them</Option>}
          {top.canCheerleader && <Option onClick={() => onAction({ type: 'USE_CHEERLEADER', playerId })}>Cheer: whoever is last walks 2, and you walk 1</Option>}
          {top.canTail && <Option onClick={() => onAction({ type: 'USE_TAIL', playerId })}>Jump right behind the next racer</Option>}
          {top.canThirdWheel && top.thirdWheelSpaces.map((space) => (
            <Option key={space} onClick={() => onAction({ type: 'USE_THIRD_WHEEL', playerId, space })}>
              Jump to {listNames(state.activeRacers.filter((r) => r.space === space && !r.eliminated && r !== racer).map((r) => getRacerDisplayName(state, r)))} on space {space}
            </Option>
          ))}
          {top.canKingtripper && targets(top.kingtripperTargets, (r) => `Trip ${r}`, (targetInstanceId) => ({ type: 'USE_KINGTRIPPER', playerId, targetInstanceId }))}
          {top.canHypnotist && targets(top.hypnotistTargets, (r) => `Pull ${r} here`, (targetInstanceId) => ({ type: 'USE_HYPNOTIST', playerId, targetInstanceId }), { same: 'Already here' })}
        </>
      );
      const mayFirst = top.canKraken || top.canCheerleader || top.canTail || top.canThirdWheel || top.canKingtripper || top.canHypnotist;
      return (
        <>
          {!top.rollBlocked && (
            <Option go onClick={() => onAction({ type: 'ROLL_MAIN_MOVE', playerId })} note={top.standUp ? 'No roll this turn' : undefined}>
              {top.standUp ? 'Stand up' : <><Dices size={24} aria-hidden="true" /> Roll the die</>}
            </Option>
          )}
          <Others>
          {top.canDivaTie && <Group>{targets(top.divaTargets, (r) => `Change places with ${r}`, (targetInstanceId) => ({ type: 'DIVA_PICK_TARGET', playerId, targetInstanceId }))}</Group>}
          {(top.canLegs || top.canMole || top.canCheatah || top.canFlipFlop) && (
            <Group title={top.rollBlocked ? undefined : 'Instead of rolling'}>
              {top.canLegs && walk({ type: 'USE_LEGS', playerId }, (w) => w, 'Walk exactly 5')}
              {top.canMole && walk({ type: 'USE_MOLE', playerId }, (w) => `Dig: ${w.toLowerCase()}`, 'Dig 6 spaces ahead')}
              {top.canCheatah && <Option go={top.rollBlocked === 'cheatah'} onClick={() => onAction({ type: 'START_CHEATAH', playerId })}>Set the die in secret</Option>}
              {top.canFlipFlop && targets(top.flipFlopTargets, (r) => `Change places with ${r}`, (targetInstanceId) => ({ type: 'USE_FLIP_FLOP', playerId, targetInstanceId }), { same: 'On your space: nothing changes' })}
            </Group>
          )}
          {mayFirst && <Group title={top.standUp ? 'Before that, if you like' : 'Before you roll, if you like'}>{first}</Group>}
          {top.canGenius && (
            <Group title="Guess your roll. If you are right, you go again">
              <Numbers onPick={(value) => onAction({ type: 'SET_GENIUS_PREDICTION', playerId, value })} />
            </Group>
          )}
          </Others>
        </>
      );
    }

    case 'post_roll': {
      if (top.mrDiceChoices) {
        const only = top.mrDiceChoices.length === 1;
        return <Group>{top.mrDiceChoices.map((value) => walk({ type: 'PICK_MR_DICE_VALUE', playerId, value }, (w) => `Take the ${value}: ${w.toLowerCase()}`, `Take the ${value}`, only))}</Group>;
      }
      const stuck = top.canShowOff && top.showOffLastRoll >= 6;
      return (
        <>
          {walk({ type: 'CONFIRM_MAIN_MOVE', playerId }, (w) => w, `Keep the ${top.canShowOff ? top.showOffRunningTotal : top.roll}`, true)}
          <Others><Group>
            {top.canAlchemist && walk({ type: 'USE_ALCHEMIST', playerId }, (w) => `Turn it into a 4: ${w.toLowerCase()}`, 'Turn it into a 4')}
            {top.canRocketDouble && walk({ type: 'USE_ROCKET_DOUBLE', playerId }, (w) => `Double it: ${w.toLowerCase()}, then fall over`, 'Double it, then fall over')}
            {top.canShowOff && (
              <Option disabled={stuck} onClick={() => onAction({ type: 'SHOW_OFF_ROLL_AGAIN', playerId })} note={stuck ? 'Nothing is higher than a 6' : `You need more than ${top.showOffLastRoll}, or you do not move at all`}>
                Roll again
              </Option>
            )}
            {top.rerollsLeft > 0 && <Option onClick={() => onAction({ type: 'REROLL_MAIN_MOVE', playerId, source: 'magician' })} note={`${top.rerollsLeft} left this turn`}>Roll again</Option>}
            {top.dicemongerAvailable && <Option onClick={() => onAction({ type: 'REROLL_MAIN_MOVE', playerId, source: 'dicemonger' })} note={racer && hasPower(state, racer, 'dicemonger') ? 'Once per turn' : 'Once per turn. Dicemonger walks 1 for it'}>Roll again, thanks to Dicemonger</Option>}
          </Group></Others>
        </>
      );
    }

    case 'critic_interrupt': {
      const target = getRacer(state, top.targetRacerInstanceId);
      const roller = target?.ownerId === playerId ? null : getPlayer(state, target?.ownerId)?.name;
      return (
        <Group>
          <Option onClick={() => onAction({ type: 'CRITIC_DECIDE', playerId, forceReroll: true })}>{roller ? `Make ${roller} roll again` : 'Roll again'}</Option>
          <Option onClick={() => onAction({ type: 'CRITIC_DECIDE', playerId, forceReroll: false })}>Let the {top.roll} count</Option>
        </Group>
      );
    }

    case 'reaction_choice': {
      const options = top.targetOptions ?? [top.targetInstanceId];
      const decide = (accept: boolean, targetInstanceId?: string) => onAction({ type: 'REACTION_DECIDE', playerId, accept, targetInstanceId });
      if (top.reactionKind === 'switcharoo') {
        return (
          <Group>
            <p>That player takes {name}, and you take their racer for the rest of the race. The turn order stays the same.</p>
            {targets(options, (r) => `Take ${r}`, (targetInstanceId) => ({ type: 'REACTION_DECIDE', playerId, accept: true, targetInstanceId }), { powers: true })}
            <Option onClick={() => decide(false)}>Keep {name}</Option>
          </Group>
        );
      }
      if (top.reactionKind === 'duelist') {
        return (
          <Group>
            <p>You both roll. The higher number walks 2, and you win a tie.</p>
            {targets(options, (r) => `Duel with ${r}`, (targetInstanceId) => ({ type: 'REACTION_DECIDE', playerId, accept: true, targetInstanceId }))}
            <Option onClick={() => decide(false)}>No duel</Option>
          </Group>
        );
      }
      if (top.reactionKind === 'suckerfish') {
        return (
          <Group>
            <Option onClick={() => decide(true)}>Go along to space {rideTo(state, racer?.space ?? 0, top.moveDelta ?? 0)}</Option>
            <Option onClick={() => decide(false)}>{racer && racer.space !== getStartSpace(state) ? `Stay on space ${racer.space}` : 'Stay at the start'}</Option>
          </Group>
        );
      }
      return (
        <Group>
          <Option onClick={() => decide(true)}>Roll for {name}</Option>
          <Option onClick={() => decide(false)}>Do not roll</Option>
        </Group>
      );
    }

    case 'swap_meet_pick': {
      const offered = getRacerDef(top.offeredRacerId).name;
      return (
        <>
          <ul className="ma-choices"><RacerChoice id={top.offeredRacerId} on={false} onPick={null} onCards={onCards} /></ul>
          <Group>
            <Option onClick={() => onAction({ type: 'SWAP_MEET_DECIDE', playerId, accept: true })}>Change into {offered}</Option>
            <Option onClick={() => onAction({ type: 'SWAP_MEET_DECIDE', playerId, accept: false })}>Stay {name}</Option>
          </Group>
        </>
      );
    }

    case 'hose_spray':
      return <Option go onClick={() => onAction({ type: 'HOSE_SPRAY', playerId })}><Dices size={24} aria-hidden="true" /> Roll for the spray</Option>;
  }
};
