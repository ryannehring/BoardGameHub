import React, { useState } from 'react';
import { Dices, Info, RefreshCw, X } from 'lucide-react';
import { TableDialog } from '../../../hub/TableDialog';
import { FIGHTERS, getRosterList } from '../fighters';
import type { HelpTarget } from '../TagTeamHelpCard';
import type { FighterId } from '../types';
import { surpriseTeam, type Team } from '../viewHelpers';

interface TeamPickerProps {
  title: string;
  team: Team;
  /** The other team has these. */
  taken: readonly FighterId[];
  takenBy: string;
  legacy: boolean;
  onTeam: (team: Team) => void;
  onHelp: (target: HelpTarget) => void;
}

/** The two fighters of one team. There are always two, so nobody has to choose before the first match. */
export const TeamPicker: React.FC<TeamPickerProps> = ({ title, team, taken, takenBy, legacy, onTeam, onHelp }) => {
  const [changing, setChanging] = useState<0 | 1 | null>(null);
  const choose = (id: FighterId) => {
    onTeam(changing === 0 ? [id, team[1]] : [team[0], id]);
    setChanging(null);
  };
  return (
    <>
      <section className="tt-team-pick">
        <header>
          <h3>{title}</h3>
          <button type="button" onClick={() => onTeam(surpriseTeam(taken, legacy))}><Dices size={18} aria-hidden="true" /> Surprise me</button>
        </header>
        {([0, 1] as const).map((i) => {
          const f = FIGHTERS[team[i]];
          return (
            <div key={i} style={{ '--tt-fighter-color': f.color } as React.CSSProperties}>
              <button type="button" className="tt-pick-face" onClick={() => onHelp({ kind: 'fighter', id: f.id })} aria-label={`About ${f.name}`}><img src={f.portraitUrl} alt="" /><Info size={16} aria-hidden="true" /></button>
              <h4>{f.name}</h4>
              <p>{f.plain}</p>
              <button type="button" onClick={() => setChanging(i)} aria-label={`Choose somebody else than ${f.name}`}><RefreshCw size={17} aria-hidden="true" /> Change</button>
            </div>
          );
        })}
      </section>
      {changing !== null && (
        <TableDialog label="Choose a fighter" onDismiss={() => setChanging(null)} maxWidth={860} className="bgh-dialog tc-dialog tt-roster">
          <header>
            <h2>Who fights instead of {FIGHTERS[team[changing]].name}?</h2>
            <button type="button" className="tc-close" onClick={() => setChanging(null)} aria-label="Close: Choose a fighter"><X size={22} /></button>
          </header>
          <ul>
            {getRosterList(legacy).map((f) => {
              const no = team.includes(f.id) ? 'In this team already' : taken.includes(f.id) ? takenBy : null;
              return (
                <li key={f.id} style={{ '--tt-fighter-color': f.color } as React.CSSProperties}>
                  <button type="button" disabled={no !== null} onClick={() => choose(f.id)}>
                    <img src={f.portraitUrl} alt="" loading="lazy" />
                    <span><b>{f.name}</b><small>{no ?? `Difficulty ${f.complexity} of 5`}</small>{f.plain}</span>
                  </button>
                  <button type="button" onClick={() => onHelp({ kind: 'fighter', id: f.id })} aria-label={`About ${f.name}`}><Info size={20} /></button>
                </li>
              );
            })}
          </ul>
        </TableDialog>
      )}
    </>
  );
};
