import React from 'react';
import { journalArt } from '../assets';
import { FIELD_META, journalById, zoneFor } from '../data';
import { siteOptions } from '../options';
import { journalText } from '../tell';
import { Picture, type TableView } from './parts';
import { Symbol } from './Symbol';

const JournalRow: React.FC<{ id: string; onLook: () => void; children?: React.ReactNode; button?: React.ReactNode }> = ({ id, onLook, children, button }) => {
  const def = journalById(id);
  const { you, others, slots } = journalText(def);
  return (
    <li className="eds-row">
      <span className="eds-row-pic"><Picture src={journalArt(id)} name={def.title} onClick={onLook} /></span>
      <div>
        <b>{def.title}</b>
        <span className="eds-fields">{def.fields.map((field) => <span key={field}><Symbol name={field} /> {FIELD_META[field].name}</span>)}</span>
        <p>{you && `Brings ${you}.`}{others && ` The others get ${others}.`}{slots && ` ${slots}.`}</p>
        {children}
      </div>
      {button}
    </li>
  );
};

/** The four journals that can be published, and what the player has published */
export const JournalsPanel: React.FC<{ view: TableView }> = ({ view }) => {
  const { state, seat, me, mine, act, inspect } = view;
  const prompt = state.pending[0];
  const options = mine && seat !== null && prompt?.kind === 'action-step' ? siteOptions(state, seat, prompt.remaining).filter((o) => o.kind === 'journal') : [];
  const research = seat === null ? null : state.players[seat].research;
  return (
    <>
      <p className="eds-lead">
        A Journal action publishes one of these: at a zone with its symbol, for a disc and some research.
        {research !== null && seat === me && ` You have ${research} research.`}
      </p>
      <ul className="eds-rows">
        {state.journalDisplay.map((id) => {
          const { cost } = journalById(id);
          const here = options.filter((o) => o.journalId === id);
          return (
            <JournalRow
              key={id} id={id} onLook={() => inspect({ kind: 'journal', id })}
              button={here.length === 1 && <button type="button" className="eds-btn is-bright" onClick={() => act(here[0].action)}>Publish</button>}
            >
              <small>Costs {cost === 0 ? 'no research' : `${cost} research`}{here.length === 1 ? `, at ${zoneFor(state, here[0].zoneId).name}` : ''}.</small>
              {here.length > 1 && (
                <span className="eds-wheres">
                  {here.map((o) => <button key={o.id} type="button" className="eds-btn is-bright" onClick={() => act(o.action)}>Publish at {zoneFor(state, o.zoneId).name} <Symbol name={o.field!} /></button>)}
                </span>
              )}
            </JournalRow>
          );
        })}
      </ul>
      {state.journalDisplay.length === 0 && <p>All journals are published.</p>}
      {state.players.filter((p) => p.journals.length > 0).map((p) => (
        <React.Fragment key={p.id}>
          <h3>Published by {p.id === me ? 'you' : p.name}</h3>
          <ul className="eds-shelf">
            {p.journals.map(({ defId }) => <li key={defId}><Picture src={journalArt(defId)} name={journalById(defId).title} onClick={() => inspect({ kind: 'journal', id: defId })} /></li>)}
          </ul>
        </React.Fragment>
      ))}
    </>
  );
};
