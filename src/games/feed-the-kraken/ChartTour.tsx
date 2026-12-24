import React, { useEffect, useState } from 'react';
import { FTK_ASSETS } from './assets';
import { getMapNodes } from './data';
import type { FeedTheKrakenState, MapNode } from './types';

/* While everybody looks at their secret card, the chart introduces itself, one place after the other. */

export type TourSpot = 'ship' | 'sailor' | 'pirate' | 'cult' | 'stops';
export interface TourStop { spot: TourSpot; title: string; text: string; art: string }

/** Long enough to find the place on the chart and to read two short sentences. */
export const TOUR_MS = 5800;

export function chartTour(state: FeedTheKrakenState): readonly TourStop[] {
  const harbor = (of: MapNode['harborWinner']) => getMapNodes(state.journey).find((n) => n.harborWinner === of)!.name;
  const { cards, pieces } = FTK_ASSETS;
  return [
    { spot: 'ship', title: 'You are all on this ship', text: 'Every round, one card moves it one stop further.', art: pieces.ship },
    { spot: 'sailor', title: 'The sailors want to go here', text: `Blue cards sail east, to ${harbor('sailor')}.`, art: cards.sailor },
    { spot: 'pirate', title: 'The pirates want to go here', text: `Red cards sail west, to ${harbor('pirate')}.`, art: cards.pirate },
    { spot: 'cult', title: 'The cult wants to go here', text: 'Yellow cards sail north, right into the arms of the Kraken.', art: cards.cultLeader },
    { spot: 'stops', title: 'A lot can happen on the way', text: 'Cabins are searched, and somebody may have to walk the plank.', art: pieces.cabinSearch },
  ];
}

/** The stop everybody is looking at. It starts over for as long as the others need. */
export function useChartTour(state: FeedTheKrakenState, on: boolean): TourStop | null {
  const [at, setAt] = useState(0);
  useEffect(() => {
    if (!on) return;
    setAt(0);
    const timer = window.setInterval(() => setAt((n) => n + 1), TOUR_MS);
    return () => window.clearInterval(timer);
  }, [on]);
  const stops = chartTour(state);
  return on ? stops[at % stops.length] : null;
}

export const TourCard: React.FC<{ stop: TourStop }> = ({ stop }) => (
  <section className="ftk-tour" data-spot={stop.spot}>
    <img src={stop.art} alt="" />
    <div>
      <h3>{stop.title}</h3>
      <p>{stop.text}</p>
    </div>
  </section>
);
