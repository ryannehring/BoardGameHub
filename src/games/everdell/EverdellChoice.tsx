import React, { useEffect, useState } from 'react';
import { Eye, Info } from 'lucide-react';
import { DialogPeekContext } from '../../hub/TableDialog';
import { isTypingInInput } from '../../hub/useTabletopPreferences';
import { EV_ASSETS, RESOURCE_LABEL, RESOURCE_LIST } from './assets';
import { isEmptyAnswer, questionOf, whyNotAnswer, type PlacePick } from './choices';
import { EVERDELL_CARD_MAP, FOREST_LOC_MAP, SPECIAL_EVENT_MAP } from './data';
import { PlacePicture, PlayWays, Sheet, Takers, type Target } from './EverdellSheets';
import { CardName, Goods } from './pieces';
import { cardsWord, emptyBag, goodsWord, placeKey, placeLabel, pointsWord, samePlace, totalResources } from './rules';
import { whoIsThere } from './telling';
import type { EverdellAnswer, EverdellPlayer, EverdellState, PlaceRef, ResourceBag } from './types';

/** What can be done with the card that was just chosen may lie below the cards. */
const intoView = (el: HTMLElement | null) => el?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });

const ZONES: Record<PlaceRef['zone'], string> = { basic: 'In the valley', forest: 'In the forest', event: 'Events', city: 'Red cards', journey: 'Journey' };

/** Places to choose from. What is not possible comes last, and says why. */
const PlaceList: React.FC<{ state: EverdellState; meId: string; places: readonly PlacePick[]; onPick: (place: PlaceRef) => void }> = ({ state, meId, places, onPick }) => (
  <div className="ev-place-list">
    {(Object.keys(ZONES) as PlaceRef['zone'][]).map((zone) => {
      const here = places.filter((p) => p.place.zone === zone).sort((a, b) => Number(Boolean(a.why)) - Number(Boolean(b.why)));
      return here.length > 0 && (
        <section key={zone}>
          <h3>{ZONES[zone]}</h3>
          {here.map(({ place, why }) => (
            <button key={placeKey(place)} type="button" data-choice data-zone={zone} disabled={Boolean(why)} onClick={() => onPick(place)}>
              <PlacePicture place={place} state={state} />
              <span>{placeLabel(state, place)}{(why ?? whoIsThere(state, place, meId)) && <small>{why ?? whoIsThere(state, place, meId)}</small>}</span>
            </button>
          ))}
        </section>
      );
    })}
  </div>
);

const GoodsPicker: React.FC<{ have: ResourceBag; own: boolean; max: number; value: ResourceBag; onChange: (goods: ResourceBag) => void }> = ({ have, own, max, value, onChange }) => (
  <div className="ev-goods-pick">
    {RESOURCE_LIST.map((r) => (
      <div key={r} data-none={!have[r] || undefined}>
        <img src={EV_ASSETS.tokens[r]} alt="" />
        <span>{RESOURCE_LABEL[r]}{own && <small>You have {have[r]}</small>}</span>
        <button type="button" aria-label={`One ${r} less`} disabled={!value[r]} onClick={() => onChange({ ...value, [r]: value[r] - 1 })}>−</button>
        <b>{value[r]}</b>
        <button type="button" data-choice aria-label={`One ${r} more`} disabled={value[r] >= have[r] || totalResources(value) >= max} onClick={() => onChange({ ...value, [r]: value[r] + 1 })}>+</button>
      </div>
    ))}
  </div>
);

/** The question that a card, a place or an event asks. The table can be looked at first, and nothing chosen so far is lost. */
export const ChoiceWindow: React.FC<{ state: EverdellState; me: EverdellPlayer; onAnswer: (answer: EverdellAnswer) => void; onLook: (target: Target) => void }> = ({ state, me, onAnswer, onLook }) => {
  const question = questionOf(state, state.pending!);
  const { form, about, title } = question;
  const takers = 'takers' in form ? form.takers ?? [] : [];
  const [peek, setPeek] = useState(false);
  const [cards, setCards] = useState<string[]>([]);
  const [goods, setGoods] = useState<ResourceBag>(emptyBag);
  const [to, setTo] = useState<string | null>(takers.length === 1 ? takers[0] : null);
  const [from, setFrom] = useState<PlaceRef | null>(form.type === 'move' && form.from.length === 1 ? form.from[0] : null);
  const [tooMany, setTooMany] = useState(false);

  useEffect(() => {
    if (!peek) return;
    const onKey = (e: KeyboardEvent) => {
      if (isTypingInInput(e) || (e.key.toLowerCase() !== 'p' && e.key !== 'Escape')) return;
      e.preventDefault();
      e.stopPropagation();
      setPeek(false);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [peek]);

  if (peek) {
    return (
      <div className="bgh-cs-peek-bar" role="status">
        <span className="bgh-cs-peek-label"><strong>{title}</strong></span>
        <button type="button" className="bgh-cs-btn is-primary" onClick={() => setPeek(false)}><Eye size={15} /> Return to Choice <kbd className="bgh-cs-kbd">P</kbd></button>
      </div>
    );
  }

  const send = (answer: EverdellAnswer) => onAnswer({ ...answer, ...(to ? { to } : {}) });
  const toggle = (key: string) => {
    if (form.type !== 'cards') return setCards([key]);
    const on = cards.includes(key);
    setTooMany(!on && form.max > 1 && cards.length >= form.max);
    if (on) setCards(cards.filter((k) => k !== key));
    else if (form.max === 1) setCards([key]);
    else if (cards.length < form.max) setCards([...cards, key]);
  };
  const image = about && (EVERDELL_CARD_MAP[about] ?? FOREST_LOC_MAP[about] ?? SPECIAL_EVENT_MAP[about])?.image;
  const picks = 'picks' in form ? form.picks : [];
  const chosen = form.type === 'play' ? picks.find((p) => p.key === cards[0]) : undefined;
  /** Where cards are only cheaper, each one says what is left to pay. */
  const costs = picks.some((p) => p.ways?.some((w) => totalResources(w.pay)));

  /** The answer that the big button gives, and what it says. */
  const ready: { answer: EverdellAnswer; label: string } | null =
    form.type === 'cards' ? { answer: { cards }, label: cards.length || !form.min ? form.go(cards.length) : 'Choose first' }
      : form.type === 'goods' && form.max > 1 ? { answer: { goods }, label: totalResources(goods) ? form.go(goods) : 'Choose first' }
        : null;
  // Whoever wants nothing has a button for that: the big one never means "nothing" by accident.
  const why = ready && (question.skip && isEmptyAnswer(ready.answer) ? 'Choose something first.' : whyNotAnswer(question, { ...ready.answer, ...(to ? { to } : {}) }));
  const needsTaker = takers.length > 0 && !to;
  const picked = form.type === 'cards' ? cards.length : form.type === 'goods' ? totalResources(goods) : 0;
  const short = ready && (form.type === 'cards' || form.type === 'goods') && picked > 0 && picked < form.min ? form.min - picked : 0;
  const goLabel = short ? `Choose ${short} more` : why && needsTaker && picked > 0 ? why : ready?.label;

  return (
    <DialogPeekContext.Provider value={() => setPeek(true)}>
      <Sheet
        title={title} wide={picks.length > 2} className="ev-choice" onAway={() => setPeek(true)}
        onKeyDown={(e) => {
          if (!/^[1-9]$/.test(e.key) || e.ctrlKey || e.metaKey || e.altKey) return;
          e.currentTarget.querySelectorAll<HTMLButtonElement>('[data-choice]')[Number(e.key) - 1]?.click();
        }}
        footer={(question.skip || ready) && (
          <>
            {question.skip && <button type="button" onClick={() => onAnswer({})}>{question.skip}</button>}
            {ready && <button type="button" className="is-go" disabled={Boolean(why)} onClick={() => send(ready.answer)}>{goLabel}</button>}
          </>
        )}
      >
        <div className="ev-ask">
          {image && <img src={image} alt="" />}
          <p>{question.say}</p>
        </div>
        {takers.length > 1 && (
          <Takers
            state={state} ids={takers} value={to} onChange={setTo}
            label={state.pending!.kind === 'teacher' ? 'Who gets the other one?' : 'max' in form && form.max === 1 ? 'Who gets it?' : 'Who gets them?'}
          />
        )}

        {form.type === 'bundles' && (
          <div className="ev-options">
            {form.options.map((o) => (
              <button key={o.resource} type="button" data-choice onClick={() => send({ resource: o.resource })}><Goods bag={{ [o.resource]: o.count }} /><span>{goodsWord(o.resource, o.count)}</span></button>
            ))}
          </div>
        )}

        {form.type === 'goods' && (form.max === 1 ? (
          <div className="ev-options">
            {RESOURCE_LIST.map((r) => (
              <button key={r} type="button" data-choice disabled={!form.have[r] || needsTaker} onClick={() => send({ goods: { ...emptyBag(), [r]: 1 } })}>
                <img src={EV_ASSETS.tokens[r]} alt="" /><span>{RESOURCE_LABEL[r]}{form.own && <small>You have {form.have[r]}</small>}</span>
              </button>
            ))}
          </div>
        ) : <GoodsPicker have={form.have} own={form.own} max={form.max} value={goods} onChange={setGoods} />)}

        {form.type === 'amount' && (
          <div className="ev-options">
            {Array.from({ length: form.max }, (_, i) => i + 1).map((n) => (
              <button key={n} type="button" data-choice disabled={needsTaker} onClick={() => send({ amount: n })}><Goods bag={{ [form.resource]: n }} /><span>{goodsWord(form.resource, n)}<small>for {pointsWord(n * form.worth)}</small></span></button>
            ))}
          </div>
        )}

        {picks.length > 0 && (
          <>
            {form.type === 'cards' && form.max > 1 && <p className="ev-count" role="status">{tooMany ? `You can choose only ${form.max}. Tap one of them to put it back.` : `${cards.length} ${form.min === form.max ? `of ${form.max} chosen` : `chosen, up to ${form.max}`}`}</p>}
            <div className="ev-picks" data-few={picks.length <= 4 || undefined}>
              {picks.map((p) => {
                const def = EVERDELL_CARD_MAP[p.defId];
                const owner = p.ownerId && state.players.find((pl) => pl.id === p.ownerId)?.name;
                const goods = p.goods ?? (costs ? p.ways?.[0].pay : undefined);
                return (
                  <div key={p.key} className="ev-pick" data-off={p.why ? true : undefined}>
                    <button type="button" className="ev-card" data-choice aria-pressed={cards.includes(p.key)} disabled={Boolean(p.why)} onClick={() => toggle(p.key)}>
                      <img src={def.image} alt="" draggable={false} />
                      <CardName def={def} note={[owner && `${owner}:`, p.why ?? p.note ?? (goods && (totalResources(goods) ? 'Costs' : 'Free'))].filter(Boolean).join(' ')} goods={goods} />
                    </button>
                    <button type="button" className="ev-info" aria-label={`Look at the ${def.name}`} onClick={() => onLook({ kind: 'card', defId: p.defId })}><Info size={14} aria-hidden="true" /> Read</button>
                  </div>
                );
              })}
            </div>
            {form.type === 'play' && (chosen
              ? <div key={chosen.key} ref={intoView}><PlayWays state={state} me={me} def={EVERDELL_CARD_MAP[chosen.defId]} ways={chosen.ways!} onPlay={(plan) => send({ cards: [chosen.key], plan })} /></div>
              : <p className="ev-count">{picks.some((p) => !p.why) ? 'Tap a card.' : 'You can play none of these.'}</p>)}
          </>
        )}

        {form.type === 'places' && <PlaceList state={state} meId={me.id} places={form.places} onPick={(place) => send({ place })} />}

        {form.type === 'move' && (from === null ? (
          <><h3 className="ev-step">Which worker?</h3><PlaceList state={state} meId={me.id} places={form.from.map((place) => ({ place }))} onPick={setFrom} /></>
        ) : (
          <>
            <h3 className="ev-step">From “{placeLabel(state, from)}” to?{form.from.length > 1 && <button type="button" onClick={() => setFrom(null)}>Another worker</button>}</h3>
            <PlaceList state={state} meId={me.id} places={form.to.filter((p) => !samePlace(p.place, from))} onPick={(place) => send({ from, place })} />
          </>
        ))}

        {form.type === 'pile' && (
          <div className="ev-options">
            {(['deck', 'discard'] as const).map((pile) => (
              <button key={pile} type="button" data-choice disabled={!form[pile]} onClick={() => send({ pile })}><img className="is-card" src={EV_ASSETS.cardBack} alt="" /><span>{pile === 'deck' ? 'From the pile' : 'The last discarded ones'}<small>{cardsWord(form[pile])}</small></span></button>
            ))}
          </div>
        )}
      </Sheet>
    </DialogPeekContext.Provider>
  );
};
