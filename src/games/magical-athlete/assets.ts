import type { RacerId, TrackId, TwistId } from './types';

export const MA_ASSETS = {
  cover: '/assets/hub/cover-magical-athlete.webp',
  playmat: '/assets/magical-athlete/bg-tabletop.webp',
  boards: {
    mild_mile: '/assets/magical-athlete/boards/board-mild-mile.webp',
    wild_wilds: '/assets/magical-athlete/boards/board-wild-wilds.webp',
    twisty_twirl: '/assets/magical-athlete/boards/board-twisty-twirl.webp',
    whirly_world: '/assets/magical-athlete/boards/board-whirly-world.webp',
  } satisfies Record<TrackId, string>,
  cards: {
    backRacer: '/assets/magical-athlete/cards/card-back-racer.webp',
    backTwist: '/assets/magical-athlete/cards/card-back-twist.webp',
  },
  tokens: {
    hog: '/assets/magical-athlete/tokens/token-hog.webp',
    weremouth: '/assets/magical-athlete/tokens/token-weremouth.webp',
    gold3: '/assets/magical-athlete/tokens/gold-3.webp',
    gold4: '/assets/magical-athlete/tokens/gold-4.webp',
    gold5: '/assets/magical-athlete/tokens/gold-5.webp',
    silver1: '/assets/magical-athlete/tokens/silver-1.webp',
    silver2: '/assets/magical-athlete/tokens/silver-2.webp',
    silver3: '/assets/magical-athlete/tokens/silver-3.webp',
    bronze1: '/assets/magical-athlete/tokens/bronze-1.webp',
    bronze3: '/assets/magical-athlete/tokens/bronze-3.webp',
  },
} as const;

export const RACER_CARD_URLS: Record<RacerId, string> = {
  alchemist: '/assets/magical-athlete/cards/alchemist.webp',
  baba_yaga: '/assets/magical-athlete/cards/baba_yaga.webp',
  banana: '/assets/magical-athlete/cards/banana.webp',
  blimp: '/assets/magical-athlete/cards/blimp.webp',
  centaur: '/assets/magical-athlete/cards/centaur.webp',
  cheerleader: '/assets/magical-athlete/cards/cheerleader.webp',
  coach: '/assets/magical-athlete/cards/coach.webp',
  copy_cat: '/assets/magical-athlete/cards/copy_cat.webp',
  dicemonger: '/assets/magical-athlete/cards/dicemonger.webp',
  duelist: '/assets/magical-athlete/cards/duelist.webp',
  egg: '/assets/magical-athlete/cards/egg.webp',
  flip_flop: '/assets/magical-athlete/cards/flip_flop.webp',
  genius: '/assets/magical-athlete/cards/genius.webp',
  gunk: '/assets/magical-athlete/cards/gunk.webp',
  hare: '/assets/magical-athlete/cards/hare.webp',
  heckler: '/assets/magical-athlete/cards/heckler.webp',
  huge_baby: '/assets/magical-athlete/cards/huge_baby.webp',
  hypnotist: '/assets/magical-athlete/cards/hypnotist.webp',
  inchworm: '/assets/magical-athlete/cards/inchworm.webp',
  lackey: '/assets/magical-athlete/cards/lackey.webp',
  leaptoad: '/assets/magical-athlete/cards/leaptoad.webp',
  legs: '/assets/magical-athlete/cards/legs.webp',
  lovable_loser: '/assets/magical-athlete/cards/lovable_loser.webp',
  magician: '/assets/magical-athlete/cards/magician.webp',
  mastermind: '/assets/magical-athlete/cards/mastermind.webp',
  mouth: '/assets/magical-athlete/cards/mouth.webp',
  party_animal: '/assets/magical-athlete/cards/party_animal.webp',
  rocket_scientist: '/assets/magical-athlete/cards/rocket_scientist.webp',
  romantic: '/assets/magical-athlete/cards/romantic.webp',
  scoocher: '/assets/magical-athlete/cards/scoocher.webp',
  sisyphus: '/assets/magical-athlete/cards/sisyphus.webp',
  skipper: '/assets/magical-athlete/cards/skipper.webp',
  stickler: '/assets/magical-athlete/cards/stickler.webp',
  suckerfish: '/assets/magical-athlete/cards/suckerfish.webp',
  third_wheel: '/assets/magical-athlete/cards/third_wheel.webp',
  twin: '/assets/magical-athlete/cards/twin.webp',
  bite_mark: '/assets/magical-athlete/cards/bite_mark.webp',
  blunderdog: '/assets/magical-athlete/cards/blunderdog.webp',
  cheatah: '/assets/magical-athlete/cards/cheatah.webp',
  critic: '/assets/magical-athlete/cards/critic.webp',
  diva: '/assets/magical-athlete/cards/diva.webp',
  doppelgangster: '/assets/magical-athlete/cards/doppelgangster.webp',
  gloth: '/assets/magical-athlete/cards/gloth.webp',
  hog_knight: '/assets/magical-athlete/cards/hog_knight.webp',
  hopfrog: '/assets/magical-athlete/cards/hopfrog.webp',
  hotel: '/assets/magical-athlete/cards/hotel.webp',
  icarus: '/assets/magical-athlete/cards/icarus.webp',
  kingtripper: '/assets/magical-athlete/cards/kingtripper.webp',
  kraken: '/assets/magical-athlete/cards/kraken.webp',
  le_saboteur: '/assets/magical-athlete/cards/le_saboteur.webp',
  magical_athlete: '/assets/magical-athlete/cards/magical_athlete.webp',
  mole: '/assets/magical-athlete/cards/mole.webp',
  mr_dice_guy: '/assets/magical-athlete/cards/mr_dice_guy.webp',
  mush: '/assets/magical-athlete/cards/mush.webp',
  nemesis: '/assets/magical-athlete/cards/nemesis.webp',
  nepo_baby: '/assets/magical-athlete/cards/nepo_baby.webp',
  null_racer: '/assets/magical-athlete/cards/null_racer.webp',
  overtaker: '/assets/magical-athlete/cards/overtaker.webp',
  party_pooper: '/assets/magical-athlete/cards/party_pooper.webp',
  penguin: '/assets/magical-athlete/cards/penguin.webp',
  re_runner: '/assets/magical-athlete/cards/re_runner.webp',
  show_off: '/assets/magical-athlete/cards/show_off.webp',
  soulmate: '/assets/magical-athlete/cards/soulmate.webp',
  speed_demon: '/assets/magical-athlete/cards/speed_demon.webp',
  spoilsport: '/assets/magical-athlete/cards/spoilsport.webp',
  stepdad: '/assets/magical-athlete/cards/stepdad.webp',
  streaker: '/assets/magical-athlete/cards/streaker.webp',
  stunner: '/assets/magical-athlete/cards/stunner.webp',
  switcharoo: '/assets/magical-athlete/cards/switcharoo.webp',
  tail: '/assets/magical-athlete/cards/tail.webp',
  the_hose: '/assets/magical-athlete/cards/the_hose.webp',
  understudy: '/assets/magical-athlete/cards/understudy.webp',
};

export const RACER_STANDEE_URLS: Record<RacerId, string> = {
  alchemist: '/assets/magical-athlete/standees/alchemist.webp',
  baba_yaga: '/assets/magical-athlete/standees/baba_yaga.webp',
  banana: '/assets/magical-athlete/standees/banana.webp',
  blimp: '/assets/magical-athlete/standees/blimp.webp',
  centaur: '/assets/magical-athlete/standees/centaur.webp',
  cheerleader: '/assets/magical-athlete/standees/cheerleader.webp',
  coach: '/assets/magical-athlete/standees/coach.webp',
  copy_cat: '/assets/magical-athlete/standees/copy_cat.webp',
  dicemonger: '/assets/magical-athlete/standees/dicemonger.webp',
  duelist: '/assets/magical-athlete/standees/duelist.webp',
  egg: '/assets/magical-athlete/standees/egg.webp',
  flip_flop: '/assets/magical-athlete/standees/flip_flop.webp',
  genius: '/assets/magical-athlete/standees/genius.webp',
  gunk: '/assets/magical-athlete/standees/gunk.webp',
  hare: '/assets/magical-athlete/standees/hare.webp',
  heckler: '/assets/magical-athlete/standees/heckler.webp',
  huge_baby: '/assets/magical-athlete/standees/huge_baby.webp',
  hypnotist: '/assets/magical-athlete/standees/hypnotist.webp',
  inchworm: '/assets/magical-athlete/standees/inchworm.webp',
  lackey: '/assets/magical-athlete/standees/lackey.webp',
  leaptoad: '/assets/magical-athlete/standees/leaptoad.webp',
  legs: '/assets/magical-athlete/standees/legs.webp',
  lovable_loser: '/assets/magical-athlete/standees/lovable_loser.webp',
  magician: '/assets/magical-athlete/standees/magician.webp',
  mastermind: '/assets/magical-athlete/standees/mastermind.webp',
  mouth: '/assets/magical-athlete/standees/mouth.webp',
  party_animal: '/assets/magical-athlete/standees/party_animal.webp',
  rocket_scientist: '/assets/magical-athlete/standees/rocket_scientist.webp',
  romantic: '/assets/magical-athlete/standees/romantic.webp',
  scoocher: '/assets/magical-athlete/standees/scoocher.webp',
  sisyphus: '/assets/magical-athlete/standees/sisyphus.webp',
  skipper: '/assets/magical-athlete/standees/skipper.webp',
  stickler: '/assets/magical-athlete/standees/stickler.webp',
  suckerfish: '/assets/magical-athlete/standees/suckerfish.webp',
  third_wheel: '/assets/magical-athlete/standees/third_wheel.webp',
  twin: '/assets/magical-athlete/standees/twin.webp',
  bite_mark: '/assets/magical-athlete/standees/bite_mark.webp',
  blunderdog: '/assets/magical-athlete/standees/blunderdog.webp',
  cheatah: '/assets/magical-athlete/standees/cheatah.webp',
  critic: '/assets/magical-athlete/standees/critic.webp',
  diva: '/assets/magical-athlete/standees/diva.webp',
  doppelgangster: '/assets/magical-athlete/standees/doppelgangster.webp',
  gloth: '/assets/magical-athlete/standees/gloth.webp',
  hog_knight: '/assets/magical-athlete/standees/hog_knight.webp',
  hopfrog: '/assets/magical-athlete/standees/hopfrog.webp',
  hotel: '/assets/magical-athlete/standees/hotel.webp',
  icarus: '/assets/magical-athlete/standees/icarus.webp',
  kingtripper: '/assets/magical-athlete/standees/kingtripper.webp',
  kraken: '/assets/magical-athlete/standees/kraken.webp',
  le_saboteur: '/assets/magical-athlete/standees/le_saboteur.webp',
  magical_athlete: '/assets/magical-athlete/standees/magical_athlete.webp',
  mole: '/assets/magical-athlete/standees/mole.webp',
  mr_dice_guy: '/assets/magical-athlete/standees/mr_dice_guy.webp',
  mush: '/assets/magical-athlete/standees/mush.webp',
  nemesis: '/assets/magical-athlete/standees/nemesis.webp',
  nepo_baby: '/assets/magical-athlete/standees/nepo_baby.webp',
  null_racer: '/assets/magical-athlete/standees/null_racer.webp',
  overtaker: '/assets/magical-athlete/standees/overtaker.webp',
  party_pooper: '/assets/magical-athlete/standees/party_pooper.webp',
  penguin: '/assets/magical-athlete/standees/penguin.webp',
  re_runner: '/assets/magical-athlete/standees/re_runner.webp',
  show_off: '/assets/magical-athlete/standees/show_off.webp',
  soulmate: '/assets/magical-athlete/standees/soulmate.webp',
  speed_demon: '/assets/magical-athlete/standees/speed_demon.webp',
  spoilsport: '/assets/magical-athlete/standees/spoilsport.webp',
  stepdad: '/assets/magical-athlete/standees/stepdad.webp',
  streaker: '/assets/magical-athlete/standees/streaker.webp',
  stunner: '/assets/magical-athlete/standees/stunner.webp',
  switcharoo: '/assets/magical-athlete/standees/switcharoo.webp',
  tail: '/assets/magical-athlete/standees/tail.webp',
  the_hose: '/assets/magical-athlete/standees/the_hose.webp',
  understudy: '/assets/magical-athlete/standees/understudy.webp',
};

export const TWIST_CARD_URLS: Record<TwistId, string> = {
  containment_breach: '/assets/magical-athlete/twists/containment_breach.webp',
  fans_demand_chaos: '/assets/magical-athlete/twists/fans_demand_chaos.webp',
  bonkbug_infestation: '/assets/magical-athlete/twists/bonkbug_infestation.webp',
  mirror_world: '/assets/magical-athlete/twists/mirror_world.webp',
  conveyor_belt: '/assets/magical-athlete/twists/conveyor_belt.webp',
  scrying_pool: '/assets/magical-athlete/twists/scrying_pool.webp',
  curse_wands: '/assets/magical-athlete/twists/curse_wands.webp',
  pinata_leaking: '/assets/magical-athlete/twists/pinata_leaking.webp',
  randomness_ceased: '/assets/magical-athlete/twists/randomness_ceased.webp',
  roast_chicken: '/assets/magical-athlete/twists/roast_chicken.webp',
  season_finale: '/assets/magical-athlete/twists/season_finale.webp',
  swap_meet: '/assets/magical-athlete/twists/swap_meet.webp',
  time_imp: '/assets/magical-athlete/twists/time_imp.webp',
};

export function getRacerCardUrl(racerId: RacerId): string {
  return RACER_CARD_URLS[racerId];
}

export function getRacerStandeeUrl(racerId: RacerId): string {
  return RACER_STANDEE_URLS[racerId];
}

export function getTwistCardUrl(twistId: TwistId): string {
  return TWIST_CARD_URLS[twistId];
}

export function getGoldTokenAsset(pts: number): string {
  if (pts <= 3) return MA_ASSETS.tokens.gold3;
  if (pts === 4) return MA_ASSETS.tokens.gold4;
  return MA_ASSETS.tokens.gold5;
}

export function getSilverTokenAsset(pts: number): string {
  if (pts <= 1) return MA_ASSETS.tokens.silver1;
  if (pts === 2) return MA_ASSETS.tokens.silver2;
  return MA_ASSETS.tokens.silver3;
}

export function getTwistIcon(twistId: TwistId): string {
  switch (twistId) {
    case 'containment_breach':
      return '👾';
    case 'fans_demand_chaos':
      return '📣';
    case 'bonkbug_infestation':
      return '🪲';
    case 'mirror_world':
      return '🪞';
    case 'conveyor_belt':
      return '⏩';
    case 'scrying_pool':
      return '🔮';
    case 'curse_wands':
      return '🪄';
    case 'pinata_leaking':
      return '🎉';
    case 'randomness_ceased':
      return '🧊';
    case 'roast_chicken':
      return '🍗';
    case 'season_finale':
      return '🔥';
    case 'swap_meet':
      return '🔁';
    case 'time_imp':
      return '⏳';
  }
}
