import React from 'react';
import { FTK_ASSETS } from './assets';
import { getPlayer } from './engine';
import { animalOf, MiniCourse } from './pieces';
import { truthOf } from './talk';
import type { CourseKey, FeedTheKrakenState } from './types';

/** When everything is over: who really had which cards, and who did what in secret. */
export const VoyageTruth: React.FC<{ state: FeedTheKrakenState; meId: string | null; children?: React.ReactNode }> = ({ state, meId, children }) => {
  const rounds = truthOf(state, meId);
  const who = (id: string | null) => {
    const p = getPlayer(state, id);
    return p && <b>{animalOf(p)} {p.id === meId ? 'You' : p.name}</b>;
  };
  const drew = (job: string, image: string, id: string | null, cards: CourseKey[]) => (
    <div>
      <span><img src={image} alt={job} />{who(id)}</span>
      <span className="ftk-minis">{cards.map((c, i) => <MiniCourse key={i} card={c} lost={i > 0} />)}</span>
    </div>
  );
  return (
    <section className="ftk-truth" aria-label="What really happened" style={{ '--rows': rounds.reduce((n, r) => n + r.turns.length + (r.notes.length ? 0.5 : 0), 0) } as React.CSSProperties}>
      <h2>What really happened</h2>
      {rounds.length === 0 ? <p>Nobody wrote anything down on this voyage.</p> : <p>The first card went into the logbook, the crossed-out one into the sea.</p>}
      <ol>
        {rounds.map((r) => (
          <li key={r.round}>
            <i>{r.round}</i>
            <div className="ftk-truth-turns">
              {r.turns.map((t, i) => (
                <div key={i} className="ftk-truth-turn">
                  {drew('Captain', FTK_ASSETS.pieces.captain, t.captainId, t.captain)}
                  {t.lieutenantId ? drew('Lieutenant', FTK_ASSETS.pieces.lieutenant, t.lieutenantId, t.lieutenant) : <div />}
                  <div data-steered="">
                    <span><img src={FTK_ASSETS.pieces.navigator} alt="Navigator" />{who(t.navigatorId)}</span>
                    <span className="ftk-minis">{t.played ? <MiniCourse card={t.played} /> : <em>jumped overboard</em>}</span>
                  </div>
                </div>
              ))}
              {r.notes.length > 0 && <p>{r.notes.join(' ')}</p>}
            </div>
          </li>
        ))}
      </ol>
      {children && <footer>{children}</footer>}
    </section>
  );
};
