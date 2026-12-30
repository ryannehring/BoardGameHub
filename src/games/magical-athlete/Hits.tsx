import React from 'react';

/** What the others have done to your racers since you last tapped. */
export const Hits: React.FC<{ hits: readonly string[] }> = ({ hits }) => hits.length > 0 && (
  <section className="ma-panel ma-hits">
    <h2>What happened to you</h2>
    {hits.map((text, i) => <p key={i}>{text}</p>)}
  </section>
);
