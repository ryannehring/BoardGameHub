import React from 'react';
import { CloudUpload } from 'lucide-react';
import './partyLobby.css';

/** What the bar on top says to somebody who was away, and for whom the computer has played since. */
export const AWAY_NOW = { mine: true, title: 'The computer plays for you', text: 'You were away for a while. Take over again?' } as const;

/** For whoever comes back: the computer goes on until they say so, so nobody is thrown into the middle of a turn. */
export const BackAgain: React.FC<{
  /** What it has done in the meantime. */
  children: React.ReactNode;
  label?: string;
  onBack: () => void;
}> = ({ children, label = 'I’m back! I play for myself', onBack }) => (
  <section className="pl-back">
    <span aria-hidden="true">🤖</span>
    <p>{children}</p>
    <button type="button" className="pl-btn is-go" onClick={onBack}>{label}</button>
  </section>
);

/** This player's tap has not reached the others yet. How it goes on would be a surprise for everybody, so it waits here as well. */
export const TapSaved: React.FC = () => (
  <section className="pl-back is-saved">
    <CloudUpload size={44} aria-hidden="true" />
    <b>Your tap is saved on this phone</b>
    <p>The others get it as soon as you are online again. Then you will see how it goes on.</p>
  </section>
);
