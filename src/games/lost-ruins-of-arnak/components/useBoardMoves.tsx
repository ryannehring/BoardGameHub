import React, { useEffect, useMemo, useState } from 'react';
import { guardianUrl } from '../assets';
import { DISCOVER_COST, boardSide } from '../data/board';
import { bagTotal, guardianDef } from '../engine/arnakEngine';
import { whySiteGivesNothing } from '../engine/hints';
import { targetsOf } from '../engine/targets';
import { siteGives, theSite } from '../engine/words';
import type { AnswerValue, ArnakAction, ArnakState, PaymentSpec, TravelIcon } from '../types';
import type { PayRequest } from './ArnakPayment';
import { Cost, glyphs } from './ArnakPieces';
import { SiteArt } from './ArnakSheets';

/** Something that can be done at a site now, as a button in its window. */
export interface SiteAction {
  label: React.ReactNode;
  run: () => void;
  /** Opens the payment window, which is the question itself. */
  pays?: boolean;
}

interface Payment { req: PayRequest; confirm: (pay: PaymentSpec) => void }

/** What can be done on the board now, and what happens after a tap there. */
export function useBoardMoves(state: ArnakState | null, canAct: boolean, act: (a: ArnakAction) => void) {
  // Some choices take two taps: who moves, and then where to.
  const [archFrom, setArchFrom] = useState<{ site: number; space: number } | null>(null);
  const [guardFrom, setGuardFrom] = useState<number | null>(null);
  const [payment, setPayment] = useState<Payment | null>(null);
  const pend = state?.pending ?? null;
  const targets = useMemo(() => (state && canAct ? targetsOf(state, archFrom, guardFrom) : {}), [state, canAct, archFrom, guardFrom]);
  const stepBack = () => {
    setArchFrom(null);
    setGuardFrom(null);
  };
  useEffect(() => {
    stepBack();
    setPayment(null);
  }, [pend?.type, state?.turnNo, canAct]);

  const answer = (value: AnswerValue) => act({ t: 'answer', value });
  const pay = (req: PayRequest, confirm: (pay: PaymentSpec) => void) =>
    setPayment({ req, confirm: (p) => { setPayment(null); confirm(p); } });

  const go = (site: number, space: number) => {
    if (!state) return;
    if (pend?.type === 'freeDigL0') return answer({ kind: 'site', site, space });
    if (pend?.type === 'relocate' && archFrom) {
      return answer({ kind: 'relocate', fromSite: archFrom.site, fromSpace: archFrom.space, toSite: site, toSpace: space });
    }
    const s = state.board.sites[site];
    const beast = s.guardian && guardianDef(s.guardian).name;
    pay(
      {
        title: s.level ? 'Go to this site' : `Go to ${theSite(s)}`,
        art: <SiteArt site={s} />,
        gives: `${siteGives(s)}${beast ? ` The ${beast} is still here: if you stand beside it when the round ends, you get a Fear card.` : ''}`,
        cost: boardSide(state).sites[site].spaces[space],
        discount: pend?.type === 'arch' ? pend.travelDiscount : [],
        nothing: (p) => whySiteGivesNothing(state, site, p),
        yes: 'Go there',
      },
      (p) => (pend?.type === 'arch' ? answer({ kind: 'site', site, space, pay: p }) : act({ t: 'dig', site, space, pay: p }))
    );
  };

  const discover = (site: number) => {
    if (!state) return;
    const slot = boardSide(state).sites[site];
    const cheaper = pend?.type === 'arch' ? pend.compassDiscount : 0;
    pay(
      {
        title: `Discover a level-${slot.level} site`,
        art: <SiteArt site={state.board.sites[site]} />,
        gives: siteGives(state.board.sites[site]),
        cost: slot.spaces[0],
        discount: pend?.type === 'arch' ? pend.travelDiscount : [],
        price: { compass: Math.max(0, DISCOVER_COST[slot.level as 1 | 2] - cheaper) },
        yes: 'Discover this site',
      },
      (p) => (pend?.type === 'arch' ? answer({ kind: 'site', site, pay: p }) : act({ t: 'discover', site, pay: p }))
    );
  };

  /** Everything that can be done at this site now. */
  const siteActions = (index: number): SiteAction[] => {
    if (!state || !canAct) return [];
    const site = state.board.sites[index];
    const g = site.guardian ? guardianDef(site.guardian) : null;
    const out: SiteAction[] = [];
    if (targets.sites?.includes(index)) {
      const extra = pend?.type === 'activate' && site.level === 2 ? pend.l2Surcharge : undefined;
      out.push(
        pend?.type === 'moveGuardian'
          ? { label: 'Send the guardian here', run: () => guardFrom !== null && answer({ kind: 'moveGuardian', fromSite: guardFrom, toSite: index }) }
          : { label: <>Get this reward {extra && <Cost bag={extra} />}</>, run: () => answer({ kind: 'site', site: index }) }
      );
    }
    if (targets.guardians?.includes(index) && g) {
      const free = g.travel.length === 0 && !g.useUp;
      out.push(
        pend?.type === 'moveGuardian'
          ? { label: `Send the ${g.name} away`, run: () => setGuardFrom(index) }
          : pend?.type === 'overcome'
          ? { label: `Overcome the ${g.name} for free`, run: () => answer({ kind: 'site', site: index }) }
          : {
              label: <>Overcome the {g.name} {free && <Cost bag={g.cost} />}</>,
              pays: !free,
              run: () => {
                const overcome = (p: PaymentSpec) => act({ t: 'overcome', site: index, pay: p });
                if (free) return overcome({ cards: [], coinPlanes: 0, pool: [] });
                pay(
                  {
                    title: `Overcome the ${g.name}`,
                    art: <img src={guardianUrl(g.id)} alt="" />,
                    gives: `You get 5 points, and a bonus to use once: ${g.boonText.toLowerCase()}.`,
                    cost: g.travel,
                    price: bagTotal(g.cost) ? g.cost : undefined,
                    useUp: g.useUp,
                    yes: 'Overcome it',
                  },
                  overcome
                );
              },
            }
      );
    }
    for (const a of targets.archaeologists ?? []) {
      if (a.site === index) out.push({ label: 'Move this archaeologist', run: () => setArchFrom(a) });
    }
    // The places of a site bring the same, and the first free one is the cheapest.
    const space = targets.spaces?.find((s) => s.site === index)?.space;
    if (space !== undefined) {
      const free = pend?.type === 'freeDigL0' || pend?.type === 'relocate';
      out.push({
        label: free ? 'Send an archaeologist here' : `Go here for ${glyphs(boardSide(state).sites[index].spaces[space])}`,
        pays: !free,
        run: () => go(index, space),
      });
    }
    if (targets.discover?.includes(index)) out.push({ label: 'Discover this site', pays: true, run: () => discover(index) });
    return out;
  };

  return {
    targets,
    siteActions,
    /** What was picked with the first of two taps. */
    second: archFrom ? ('archaeologist' as const) : guardFrom !== null ? ('guardian' as const) : null,
    stepBack,
    payment,
    cancelPayment: () => setPayment(null),
    payTravel: (icons: TravelIcon[]) => pay({ title: 'Pay the way', cost: icons, yes: 'Pay' }, (p) => answer({ kind: 'pay', pay: p })),
  };
}
