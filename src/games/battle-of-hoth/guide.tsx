import React from 'react';
import type { GameGuide } from '../../hub/tableCoach';
import { getHothCardImage, getHothUnitMiniImage, HOTH_DIE_FACE_IMG, HOTH_EMBLEM_IMG, HOTH_MEDAL_IMG } from './hothAssets';
import { SCENARIO_BY_ID, type ScenarioId } from './hothEngine';
import { HothMiniMap } from './HothMiniMap';

/** The game in a minute, for the mission that is played. */
export function hothGuide(scenarioId: ScenarioId): GameGuide {
  const mission = SCENARIO_BY_ID[scenarioId];
  return {
    name: 'Battle of Hoth',
    cards: [
      {
        title: 'Two sides in the snow',
        text: 'One of you leads the Rebellion, the other one the Empire. A destroyed enemy unit usually brings you a medal. Enough medals win, and some missions have other goals, too.',
        art: (
          <div className="hoth-guide-sides" aria-hidden="true">
            <img src={HOTH_EMBLEM_IMG.rebel} alt="" />
            <img src={HOTH_MEDAL_IMG} alt="" />
            <img src={HOTH_EMBLEM_IMG.empire} alt="" />
          </div>
        ),
      },
      { title: mission.name, text: mission.briefing, art: <HothMiniMap mission={mission} /> },
      {
        title: 'Play one card',
        text: 'Your card says how many units may act in this turn, and where: on the left, in the center or on the right. Tap a card to read it. Its units light up on the map.',
        image: getHothCardImage('rebel', 'raid-center'),
      },
      {
        title: 'Move, then fire',
        text: 'First all your chosen units move, then they fire. Troopers walk 1 hex and can still fire, or 2 hexes without firing. Snowspeeders fly 3 hexes and still fire.',
        image: getHothUnitMiniImage('speeder', 3),
      },
      {
        title: 'The dice decide',
        text: 'The closer the target, the more dice. The symbol of the target or a blast is a hit, and takes 1 figure away. A purple arrow pushes the unit back 1 hex. If there is no room behind it, it loses a figure.',
        art: (
          <div className="hoth-guide-dice" aria-hidden="true">
            {(['infantry', 'blast', 'retreat'] as const).map((face) => <img key={face} src={HOTH_DIE_FACE_IMG[face]} alt="" />)}
          </div>
        ),
      },
      {
        title: 'Draw a card',
        text: 'At the end of your turn you draw a new card. Beside your hand lie your support cards: each one works once, and says when.',
        image: getHothCardImage('rebel', 'air-support'),
      },
    ],
  };
}
