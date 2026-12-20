import type { CaveDef, ForestCardDef } from './types';

export const WINTER_IMAGES: readonly string[] = [
  "/assets/forest-shuffle/cards/base/dk7-08-x.webp",
  "/assets/forest-shuffle/cards/base/dk7-56-x.webp",
  "/assets/forest-shuffle/cards/base/dk7-57-x.webp"
];

export const CAVE_DEFS: readonly CaveDef[] = [
  {
    "id": "collectors",
    "name": "Collector's Cave",
    "image": "/assets/forest-shuffle/cards/caves/dk2662-00-collector-s-cave.webp",
    "effectText": "Tuck cards face-down here.",
    "scoreText": "2 pts per card in your cave.",
    "kind": "collectors"
  },
  {
    "id": "lonely",
    "name": "Lonely Cave",
    "image": "/assets/forest-shuffle/cards/caves/dk2663-01-lonely-cave.webp",
    "effectText": "Tuck cards face-down here.",
    "scoreText": "1 pt per cave card, +5 if empty.",
    "kind": "lonely"
  },
  {
    "id": "smugglers",
    "name": "Smuggler's Cave",
    "image": "/assets/forest-shuffle/cards/caves/dk2664-02-smuggler-s-cave.webp",
    "effectText": "Whenever you gain a bonus: tuck 1 paid card in your cave.",
    "scoreText": "1 pt per card in your cave.",
    "kind": "smugglers"
  },
  {
    "id": "supply",
    "name": "Supply Cave",
    "image": "/assets/forest-shuffle/cards/caves/dk2665-03-supply-cave.webp",
    "effectText": "Whenever you tuck a card in your cave: draw 1 card.",
    "scoreText": "1 pt per card in your cave.",
    "kind": "supply"
  },
  {
    "id": "bat",
    "name": "Bat Cave",
    "image": "/assets/forest-shuffle/cards/caves/dk2666-04-bat-cave.webp",
    "effectText": "Tuck cards face-down here.",
    "scoreText": "1 pt per cave card, +3 per Bat in your forest.",
    "kind": "bat"
  },
  {
    "id": "standard",
    "name": "Cave",
    "image": "/assets/forest-shuffle/cards/caves/dk16-03-cave.webp",
    "effectText": "Tuck cards face-down here.",
    "scoreText": "1 pt per card in your cave.",
    "kind": "standard"
  }
];

export const FOREST_CARDS: readonly ForestCardDef[] = [
  {
    "id": "alpine-18-0",
    "code": "European Larch",
    "expansion": "alpine",
    "kind": "tree",
    "count": 7,
    "image": "/assets/forest-shuffle/cards/alpine/dk18-00-european-larch.webp",
    "name": "European Larch",
    "symbol": "European Larch",
    "cost": 1,
    "tags": [
      "Alps",
      "Tree"
    ],
    "effect": null,
    "bonus": "Play 1 card with Alps for free.",
    "scoreText": "3 pts."
  },
  {
    "id": "alpine-18-1",
    "code": "Stone Pine",
    "expansion": "alpine",
    "kind": "tree",
    "count": 7,
    "image": "/assets/forest-shuffle/cards/alpine/dk18-01-stone-pine.webp",
    "name": "Stone Pine",
    "symbol": "Stone Pine",
    "cost": 2,
    "tags": [
      "Alps",
      "Tree"
    ],
    "effect": null,
    "bonus": "Draw 2 cards.",
    "scoreText": "1 pt per Alps card in your forest."
  },
  {
    "id": "alpine-18-2",
    "code": "A15",
    "expansion": "alpine",
    "kind": "leftRight",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/alpine/dk18-02-a15.webp",
    "left": {
      "name": "Alpine Marmot",
      "symbol": "Beech",
      "cost": 1,
      "tags": [
        "Alps",
        "Paw"
      ],
      "effect": null,
      "bonus": null,
      "scoreText": "3 pts per different Plant."
    },
    "right": {
      "name": "Chamois",
      "symbol": "Stone Pine",
      "cost": 1,
      "tags": [
        "Alps",
        "Hoof"
      ],
      "effect": null,
      "bonus": null,
      "scoreText": "3 pts per matching tree symbol."
    }
  },
  {
    "id": "alpine-18-3",
    "code": "A16",
    "expansion": "alpine",
    "kind": "leftRight",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/alpine/dk18-03-a16.webp",
    "left": {
      "name": "Alpine Marmot",
      "symbol": "European Larch",
      "cost": 1,
      "tags": [
        "Alps",
        "Paw"
      ],
      "effect": null,
      "bonus": null,
      "scoreText": "3 pts per different Plant."
    },
    "right": {
      "name": "Capercaillie",
      "symbol": "Douglas Fir",
      "cost": 1,
      "tags": [
        "Alps",
        "Bird"
      ],
      "effect": "Play 1 card with Plant for free.",
      "bonus": null,
      "scoreText": "1 pt per Plant."
    }
  },
  {
    "id": "alpine-18-4",
    "code": "A17",
    "expansion": "alpine",
    "kind": "leftRight",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/alpine/dk18-04-a17.webp",
    "left": {
      "name": "Mountain Hare",
      "symbol": "Silver Fir",
      "cost": 0,
      "tags": [
        "Alps",
        "Paw"
      ],
      "effect": "Counts as a European Hare (may share spot).",
      "bonus": null,
      "scoreText": "1 pt per Hare."
    },
    "right": {
      "name": "Alpine Marmot",
      "symbol": "Stone Pine",
      "cost": 1,
      "tags": [
        "Alps",
        "Paw"
      ],
      "effect": null,
      "bonus": null,
      "scoreText": "3 pts per different Plant."
    }
  },
  {
    "id": "alpine-18-5",
    "code": "A18",
    "expansion": "alpine",
    "kind": "leftRight",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/alpine/dk18-05-a18.webp",
    "left": {
      "name": "Steinbock",
      "symbol": "European Larch",
      "cost": 3,
      "tags": [
        "Alps",
        "Hoof"
      ],
      "effect": "Extra turn.",
      "bonus": null,
      "scoreText": "10 pts."
    },
    "right": {
      "name": "Alpine Marmot",
      "symbol": "Birch",
      "cost": 1,
      "tags": [
        "Alps",
        "Paw"
      ],
      "effect": null,
      "bonus": null,
      "scoreText": "3 pts per different Plant."
    }
  },
  {
    "id": "alpine-18-6",
    "code": "A19",
    "expansion": "alpine",
    "kind": "leftRight",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/alpine/dk18-06-a19.webp",
    "left": {
      "name": "Chamois",
      "symbol": "European Larch",
      "cost": 1,
      "tags": [
        "Alps",
        "Hoof"
      ],
      "effect": null,
      "bonus": null,
      "scoreText": "3 pts per matching tree symbol."
    },
    "right": {
      "name": "Capercaillie",
      "symbol": "Beech",
      "cost": 1,
      "tags": [
        "Alps",
        "Bird"
      ],
      "effect": "Play 1 card with Plant for free.",
      "bonus": null,
      "scoreText": "1 pt per Plant."
    }
  },
  {
    "id": "alpine-18-7",
    "code": "A20",
    "expansion": "alpine",
    "kind": "leftRight",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/alpine/dk18-07-a20.webp",
    "left": {
      "name": "Mountain Hare",
      "symbol": "European Larch",
      "cost": 0,
      "tags": [
        "Alps",
        "Paw"
      ],
      "effect": "Counts as a European Hare (may share spot).",
      "bonus": null,
      "scoreText": "1 pt per Hare."
    },
    "right": {
      "name": "Chamois",
      "symbol": "Douglas Fir",
      "cost": 1,
      "tags": [
        "Alps",
        "Hoof"
      ],
      "effect": null,
      "bonus": null,
      "scoreText": "3 pts per matching tree symbol."
    }
  },
  {
    "id": "alpine-18-8",
    "code": "A21",
    "expansion": "alpine",
    "kind": "leftRight",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/alpine/dk18-08-a21.webp",
    "left": {
      "name": "Savi's Pipistrelle",
      "symbol": "Silver Fir",
      "cost": 1,
      "tags": [
        "Tree"
      ],
      "effect": null,
      "bonus": null,
      "scoreText": "5 pts if \u22653 different Bat species."
    },
    "right": {
      "name": "Steinbock",
      "symbol": "Stone Pine",
      "cost": 3,
      "tags": [
        "Alps",
        "Hoof"
      ],
      "effect": "Extra turn.",
      "bonus": null,
      "scoreText": "10 pts."
    }
  },
  {
    "id": "alpine-18-9",
    "code": "A22",
    "expansion": "alpine",
    "kind": "leftRight",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/alpine/dk18-09-a22.webp",
    "left": {
      "name": "Capercaillie",
      "symbol": "European Larch",
      "cost": 1,
      "tags": [
        "Alps",
        "Bird"
      ],
      "effect": "Play 1 card with Plant for free.",
      "bonus": null,
      "scoreText": "1 pt per Plant."
    },
    "right": {
      "name": "Savi's Pipistrelle",
      "symbol": "Stone Pine",
      "cost": 1,
      "tags": [
        "Tree"
      ],
      "effect": null,
      "bonus": null,
      "scoreText": "5 pts if \u22653 different Bat species."
    }
  },
  {
    "id": "alpine-18-10",
    "code": "A23",
    "expansion": "alpine",
    "kind": "leftRight",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/alpine/dk18-10-a23.webp",
    "left": {
      "name": "Capercaillie",
      "symbol": "Stone Pine",
      "cost": 1,
      "tags": [
        "Alps",
        "Bird"
      ],
      "effect": "Play 1 card with Plant for free.",
      "bonus": null,
      "scoreText": "1 pt per Plant."
    },
    "right": {
      "name": "Steinbock",
      "symbol": "Douglas Fir",
      "cost": 3,
      "tags": [
        "Alps",
        "Hoof"
      ],
      "effect": "Extra turn.",
      "bonus": null,
      "scoreText": "10 pts."
    }
  },
  {
    "id": "alpine-18-11",
    "code": "A24",
    "expansion": "alpine",
    "kind": "topBottom",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/alpine/dk18-11-a24.webp",
    "top": {
      "name": "Phoebus Apollo",
      "symbol": "Stone Pine",
      "cost": 0,
      "tags": [
        "Alps",
        "Insect",
        "Butterfly"
      ],
      "effect": null,
      "bonus": null,
      "scoreText": "Butterfly set: 0/3/6/12/20/35/55 pts."
    },
    "bottom": {
      "name": "Black Trumpet",
      "symbol": "European Larch",
      "cost": 2,
      "tags": [
        "Alps",
        "Mushroom"
      ],
      "effect": "Whenever you play an Alps card: draw 1 card.",
      "bonus": null,
      "scoreText": "0 pts."
    }
  },
  {
    "id": "alpine-18-12",
    "code": "A25",
    "expansion": "alpine",
    "kind": "topBottom",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/alpine/dk18-12-a25.webp",
    "top": {
      "name": "Phoebus Apollo",
      "symbol": "Douglas Fir",
      "cost": 0,
      "tags": [
        "Alps",
        "Insect",
        "Butterfly"
      ],
      "effect": null,
      "bonus": null,
      "scoreText": "Butterfly set: 0/3/6/12/20/35/55 pts."
    },
    "bottom": {
      "name": "Edelweiss",
      "symbol": "Stone Pine",
      "cost": 1,
      "tags": [
        "Alps",
        "Plant"
      ],
      "effect": "Draw 1 card.",
      "bonus": "Draw 1 card.",
      "scoreText": "3 pts."
    }
  },
  {
    "id": "alpine-18-13",
    "code": "A26",
    "expansion": "alpine",
    "kind": "topBottom",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/alpine/dk18-13-a26.webp",
    "top": {
      "name": "Phoebus Apollo",
      "symbol": "European Larch",
      "cost": 0,
      "tags": [
        "Alps",
        "Insect",
        "Butterfly"
      ],
      "effect": null,
      "bonus": null,
      "scoreText": "Butterfly set: 0/3/6/12/20/35/55 pts."
    },
    "bottom": {
      "name": "Blueberry",
      "symbol": "Birch",
      "cost": 1,
      "tags": [
        "Alps",
        "Plant"
      ],
      "effect": null,
      "bonus": null,
      "scoreText": "2 pts per different Bird."
    }
  },
  {
    "id": "alpine-18-14",
    "code": "A27",
    "expansion": "alpine",
    "kind": "topBottom",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/alpine/dk18-14-a27.webp",
    "top": {
      "name": "Phoebus Apollo",
      "symbol": "Silver Fir",
      "cost": 0,
      "tags": [
        "Alps",
        "Insect",
        "Butterfly"
      ],
      "effect": null,
      "bonus": null,
      "scoreText": "Butterfly set: 0/3/6/12/20/35/55 pts."
    },
    "bottom": {
      "name": "Alpine Newt",
      "symbol": "Stone Pine",
      "cost": 1,
      "tags": [
        "Alps",
        "Amphibian"
      ],
      "effect": null,
      "bonus": "Play 1 card with Insect for free.",
      "scoreText": "2 pts per Insect."
    }
  },
  {
    "id": "alpine-18-15",
    "code": "A28",
    "expansion": "alpine",
    "kind": "topBottom",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/alpine/dk18-15-a28.webp",
    "top": {
      "name": "Golden Eagle",
      "symbol": "Beech",
      "cost": 1,
      "tags": [
        "Alps",
        "Bird"
      ],
      "effect": null,
      "bonus": null,
      "scoreText": "1 pt per Paw and Amphibian."
    },
    "bottom": {
      "name": "Black Trumpet",
      "symbol": "Stone Pine",
      "cost": 2,
      "tags": [
        "Alps",
        "Mushroom"
      ],
      "effect": "Whenever you play an Alps card: draw 1 card.",
      "bonus": null,
      "scoreText": "0 pts."
    }
  },
  {
    "id": "alpine-18-16",
    "code": "A29",
    "expansion": "alpine",
    "kind": "topBottom",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/alpine/dk18-16-a29.webp",
    "top": {
      "name": "Bearded Vulture",
      "symbol": "Silver Fir",
      "cost": 1,
      "tags": [
        "Alps",
        "Bird"
      ],
      "effect": "Put 2 cards from the Clearing into your cave.",
      "bonus": null,
      "scoreText": "1 pt per card in your cave."
    },
    "bottom": {
      "name": "Gentian",
      "symbol": "European Larch",
      "cost": 0,
      "tags": [
        "Alps",
        "Plant"
      ],
      "effect": null,
      "bonus": "Play 1 card with Butterfly for free.",
      "scoreText": "3 pts per Butterfly."
    }
  },
  {
    "id": "alpine-18-17",
    "code": "A30",
    "expansion": "alpine",
    "kind": "topBottom",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/alpine/dk18-17-a30.webp",
    "top": {
      "name": "Golden Eagle",
      "symbol": "European Larch",
      "cost": 1,
      "tags": [
        "Alps",
        "Bird"
      ],
      "effect": null,
      "bonus": null,
      "scoreText": "1 pt per Paw and Amphibian."
    },
    "bottom": {
      "name": "Alpine Newt",
      "symbol": "Douglas Fir",
      "cost": 1,
      "tags": [
        "Alps",
        "Amphibian"
      ],
      "effect": null,
      "bonus": "Play 1 card with Insect for free.",
      "scoreText": "2 pts per Insect."
    }
  },
  {
    "id": "alpine-18-18",
    "code": "A31",
    "expansion": "alpine",
    "kind": "topBottom",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/alpine/dk18-18-a31.webp",
    "top": {
      "name": "Common Raven",
      "symbol": "European Larch",
      "cost": 1,
      "tags": [
        "Alps",
        "Bird"
      ],
      "effect": "Draw 1 card.",
      "bonus": null,
      "scoreText": "5 pts."
    },
    "bottom": {
      "name": "Gentian",
      "symbol": "Beech",
      "cost": 0,
      "tags": [
        "Alps",
        "Plant"
      ],
      "effect": null,
      "bonus": "Play 1 card with Butterfly for free.",
      "scoreText": "3 pts per Butterfly."
    }
  },
  {
    "id": "alpine-18-19",
    "code": "A32",
    "expansion": "alpine",
    "kind": "topBottom",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/alpine/dk18-19-a32.webp",
    "top": {
      "name": "Common Raven",
      "symbol": "Douglas Fir",
      "cost": 1,
      "tags": [
        "Alps",
        "Bird"
      ],
      "effect": "Draw 1 card.",
      "bonus": null,
      "scoreText": "5 pts."
    },
    "bottom": {
      "name": "Blueberry",
      "symbol": "Stone Pine",
      "cost": 1,
      "tags": [
        "Alps",
        "Plant"
      ],
      "effect": null,
      "bonus": null,
      "scoreText": "2 pts per different Bird."
    }
  },
  {
    "id": "alpine-18-20",
    "code": "A33",
    "expansion": "alpine",
    "kind": "topBottom",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/alpine/dk18-20-a33.webp",
    "top": {
      "name": "Bearded Vulture",
      "symbol": "European Larch",
      "cost": 1,
      "tags": [
        "Alps",
        "Bird"
      ],
      "effect": "Put 2 cards from the Clearing into your cave.",
      "bonus": null,
      "scoreText": "1 pt per card in your cave."
    },
    "bottom": {
      "name": "Alpine Newt",
      "symbol": "Silver Fir",
      "cost": 1,
      "tags": [
        "Alps",
        "Amphibian"
      ],
      "effect": null,
      "bonus": "Play 1 card with Insect for free.",
      "scoreText": "2 pts per Insect."
    }
  },
  {
    "id": "alpine-18-21",
    "code": "A34",
    "expansion": "alpine",
    "kind": "topBottom",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/alpine/dk18-21-a34.webp",
    "top": {
      "name": "Bearded Vulture",
      "symbol": "Stone Pine",
      "cost": 1,
      "tags": [
        "Alps",
        "Bird"
      ],
      "effect": "Put 2 cards from the Clearing into your cave.",
      "bonus": null,
      "scoreText": "1 pt per card in your cave."
    },
    "bottom": {
      "name": "Edelweiss",
      "symbol": "European Larch",
      "cost": 1,
      "tags": [
        "Alps",
        "Plant"
      ],
      "effect": "Draw 1 card.",
      "bonus": "Draw 1 card.",
      "scoreText": "3 pts."
    }
  },
  {
    "id": "alpine-18-22",
    "code": "A35",
    "expansion": "alpine",
    "kind": "topBottom",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/alpine/dk18-22-a35.webp",
    "top": {
      "name": "Golden Eagle",
      "symbol": "Silver Fir",
      "cost": 1,
      "tags": [
        "Alps",
        "Bird"
      ],
      "effect": null,
      "bonus": null,
      "scoreText": "1 pt per Paw and Amphibian."
    },
    "bottom": {
      "name": "Gentian",
      "symbol": "Stone Pine",
      "cost": 0,
      "tags": [
        "Alps",
        "Plant"
      ],
      "effect": null,
      "bonus": "Play 1 card with Butterfly for free.",
      "scoreText": "3 pts per Butterfly."
    }
  },
  {
    "id": "alpine-18-23",
    "code": "A36",
    "expansion": "alpine",
    "kind": "leftRight",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/alpine/dk18-23-a36.webp",
    "left": {
      "name": "Savi's Pipistrelle",
      "symbol": "European Larch",
      "cost": 1,
      "tags": [
        "Tree"
      ],
      "effect": null,
      "bonus": null,
      "scoreText": "5 pts if \u22653 different Bat species."
    },
    "right": {
      "name": "Mountain Hare",
      "symbol": "Stone Pine",
      "cost": 0,
      "tags": [
        "Alps",
        "Paw"
      ],
      "effect": "Counts as a European Hare (may share spot).",
      "bonus": null,
      "scoreText": "1 pt per Hare."
    }
  },
  {
    "id": "base-2-0",
    "code": "125",
    "expansion": "base",
    "kind": "topBottom",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/base/dk2-00-125.webp",
    "top": {
      "name": "Great Spotted Woodpecker",
      "symbol": "Linden",
      "cost": 1,
      "tags": [
        "Bird"
      ],
      "effect": "Draw 1 card.",
      "bonus": null,
      "scoreText": "10 pts if no other forest has more Trees."
    },
    "bottom": {
      "name": "Common Toad",
      "symbol": "Oak",
      "cost": 0,
      "tags": [
        "Amphibian"
      ],
      "effect": "Up to 2 Common Toads may share this spot.",
      "bonus": null,
      "scoreText": "5 pts if 2 Common Toads share this spot."
    }
  },
  {
    "id": "base-2-1",
    "code": "118",
    "expansion": "base",
    "kind": "topBottom",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/base/dk2-01-118.webp",
    "top": {
      "name": "Silver-Washed Fritillary",
      "symbol": "Oak",
      "cost": 0,
      "tags": [
        "Insect",
        "Butterfly"
      ],
      "effect": null,
      "bonus": null,
      "scoreText": "Butterfly set: 0/3/6/12/20/35/55 pts."
    },
    "bottom": {
      "name": "Fire Salamander",
      "symbol": "Horse Chestnut",
      "cost": 1,
      "tags": [
        "Amphibian"
      ],
      "effect": null,
      "bonus": "Play 1 card with Paw for free.",
      "scoreText": "5/15/25 pts for 1/2/3+ Fire Salamanders."
    }
  },
  {
    "id": "base-2-2",
    "code": "141",
    "expansion": "base",
    "kind": "topBottom",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/base/dk2-02-141.webp",
    "top": {
      "name": "Large Tortoiseshell",
      "symbol": "Sycamore",
      "cost": 0,
      "tags": [
        "Insect",
        "Butterfly"
      ],
      "effect": null,
      "bonus": null,
      "scoreText": "Butterfly set: 0/3/6/12/20/35/55 pts."
    },
    "bottom": {
      "name": "Mole",
      "symbol": "Oak",
      "cost": 2,
      "tags": [
        "Paw"
      ],
      "effect": "Immediately play any number of cards by paying their cost.",
      "bonus": null,
      "scoreText": "0 pts."
    }
  },
  {
    "id": "base-2-3",
    "code": "152",
    "expansion": "base",
    "kind": "topBottom",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/base/dk2-03-152.webp",
    "top": {
      "name": "Eurasian Jay",
      "symbol": "Horse Chestnut",
      "cost": 1,
      "tags": [
        "Bird"
      ],
      "effect": "Extra turn.",
      "bonus": null,
      "scoreText": "3 pts."
    },
    "bottom": {
      "name": "Tree Ferns",
      "symbol": "Silver Fir",
      "cost": 1,
      "tags": [
        "Plant"
      ],
      "effect": "Draw 1 card.",
      "bonus": null,
      "scoreText": "6 pts per Amphibian."
    }
  },
  {
    "id": "base-2-4",
    "code": "117",
    "expansion": "base",
    "kind": "topBottom",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/base/dk2-04-117.webp",
    "top": {
      "name": "Tawny Owl",
      "symbol": "Beech",
      "cost": 2,
      "tags": [
        "Bird"
      ],
      "effect": "Draw 1 card.",
      "bonus": "Draw 2 cards.",
      "scoreText": "5 pts."
    },
    "bottom": {
      "name": "Stag Beetle",
      "symbol": "Sycamore",
      "cost": 2,
      "tags": [
        "Insect"
      ],
      "effect": null,
      "bonus": "Play 1 card with Paw for free.",
      "scoreText": "1 pt per Paw."
    }
  },
  {
    "id": "base-2-5",
    "code": "158",
    "expansion": "base",
    "kind": "topBottom",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/base/dk2-05-158.webp",
    "top": {
      "name": "Camberwell Beauty",
      "symbol": "Horse Chestnut",
      "cost": 0,
      "tags": [
        "Insect",
        "Butterfly"
      ],
      "effect": null,
      "bonus": null,
      "scoreText": "Butterfly set: 0/3/6/12/20/35/55 pts."
    },
    "bottom": {
      "name": "Chanterelle",
      "symbol": "Birch",
      "cost": 2,
      "tags": [
        "Mushroom"
      ],
      "effect": "Whenever you play a Tree: draw 1 card.",
      "bonus": null,
      "scoreText": "0 pts."
    }
  },
  {
    "id": "base-2-6",
    "code": "151",
    "expansion": "base",
    "kind": "topBottom",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/base/dk2-06-151.webp",
    "top": {
      "name": "Goshawk",
      "symbol": "Oak",
      "cost": 2,
      "tags": [
        "Bird"
      ],
      "effect": null,
      "bonus": null,
      "scoreText": "3 pts per Bird."
    },
    "bottom": {
      "name": "Common Toad",
      "symbol": "Sycamore",
      "cost": 0,
      "tags": [
        "Amphibian"
      ],
      "effect": "Up to 2 Common Toads may share this spot.",
      "bonus": null,
      "scoreText": "5 pts if 2 Common Toads share this spot."
    }
  },
  {
    "id": "base-2-7",
    "code": "144",
    "expansion": "base",
    "kind": "topBottom",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/base/dk2-07-144.webp",
    "top": {
      "name": "Eurasian Jay",
      "symbol": "Sycamore",
      "cost": 1,
      "tags": [
        "Bird"
      ],
      "effect": "Extra turn.",
      "bonus": null,
      "scoreText": "3 pts."
    },
    "bottom": {
      "name": "Fly Agaric",
      "symbol": "Silver Fir",
      "cost": 2,
      "tags": [
        "Mushroom"
      ],
      "effect": "Whenever you play a Paw card: draw 1 card.",
      "bonus": null,
      "scoreText": "0 pts."
    }
  },
  {
    "id": "base-2-8",
    "code": "157",
    "expansion": "base",
    "kind": "topBottom",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/base/dk2-08-157.webp",
    "top": {
      "name": "Purple Emperor",
      "symbol": "Linden",
      "cost": 0,
      "tags": [
        "Insect",
        "Butterfly"
      ],
      "effect": null,
      "bonus": null,
      "scoreText": "Butterfly set: 0/3/6/12/20/35/55 pts."
    },
    "bottom": {
      "name": "Fly Agaric",
      "symbol": "Oak",
      "cost": 2,
      "tags": [
        "Mushroom"
      ],
      "effect": "Whenever you play a Paw card: draw 1 card.",
      "bonus": null,
      "scoreText": "0 pts."
    }
  },
  {
    "id": "base-2-9",
    "code": "150",
    "expansion": "base",
    "kind": "topBottom",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/base/dk2-09-150.webp",
    "top": {
      "name": "Bullfinch",
      "symbol": "Douglas Fir",
      "cost": 1,
      "tags": [
        "Bird"
      ],
      "effect": null,
      "bonus": null,
      "scoreText": "2 pts per Insect."
    },
    "bottom": {
      "name": "Parasol Mushroom",
      "symbol": "Horse Chestnut",
      "cost": 2,
      "tags": [
        "Mushroom"
      ],
      "effect": "Whenever you play a card below a tree: draw 1 card.",
      "bonus": null,
      "scoreText": "0 pts."
    }
  },
  {
    "id": "base-2-10",
    "code": "145",
    "expansion": "base",
    "kind": "topBottom",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/base/dk2-10-145.webp",
    "top": {
      "name": "Tawny Owl",
      "symbol": "Birch",
      "cost": 2,
      "tags": [
        "Bird"
      ],
      "effect": "Draw 1 card.",
      "bonus": "Draw 2 cards.",
      "scoreText": "5 pts."
    },
    "bottom": {
      "name": "Penny Bun",
      "symbol": "Douglas Fir",
      "cost": 2,
      "tags": [
        "Mushroom"
      ],
      "effect": "Whenever you play a card atop a tree: draw 1 card.",
      "bonus": null,
      "scoreText": "0 pts."
    }
  },
  {
    "id": "base-2-11",
    "code": "138",
    "expansion": "base",
    "kind": "topBottom",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/base/dk2-11-138.webp",
    "top": {
      "name": "Silver-Washed Fritillary",
      "symbol": "Beech",
      "cost": 0,
      "tags": [
        "Insect",
        "Butterfly"
      ],
      "effect": null,
      "bonus": null,
      "scoreText": "Butterfly set: 0/3/6/12/20/35/55 pts."
    },
    "bottom": {
      "name": "Moss",
      "symbol": "Linden",
      "cost": 0,
      "tags": [
        "Plant"
      ],
      "effect": null,
      "bonus": null,
      "scoreText": "10 pts if at least 10 Trees in your forest."
    }
  },
  {
    "id": "base-2-12",
    "code": "131",
    "expansion": "base",
    "kind": "topBottom",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/base/dk2-12-131.webp",
    "top": {
      "name": "Large Tortoiseshell",
      "symbol": "Silver Fir",
      "cost": 0,
      "tags": [
        "Insect",
        "Butterfly"
      ],
      "effect": null,
      "bonus": null,
      "scoreText": "Butterfly set: 0/3/6/12/20/35/55 pts."
    },
    "bottom": {
      "name": "Blackberries",
      "symbol": "Birch",
      "cost": 0,
      "tags": [
        "Plant"
      ],
      "effect": null,
      "bonus": null,
      "scoreText": "2 pts per Plant."
    }
  },
  {
    "id": "base-2-13",
    "code": "124",
    "expansion": "base",
    "kind": "topBottom",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/base/dk2-13-124.webp",
    "top": {
      "name": "Goshawk",
      "symbol": "Silver Fir",
      "cost": 2,
      "tags": [
        "Bird"
      ],
      "effect": null,
      "bonus": null,
      "scoreText": "3 pts per Bird."
    },
    "bottom": {
      "name": "Wood Ant",
      "symbol": "Beech",
      "cost": 1,
      "tags": [
        "Insect"
      ],
      "effect": null,
      "bonus": null,
      "scoreText": "2 pts per card below a tree."
    }
  },
  {
    "id": "base-2-14",
    "code": "137",
    "expansion": "base",
    "kind": "topBottom",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/base/dk2-14-137.webp",
    "top": {
      "name": "Eurasian Jay",
      "symbol": "Birch",
      "cost": 1,
      "tags": [
        "Bird"
      ],
      "effect": "Extra turn.",
      "bonus": null,
      "scoreText": "3 pts."
    },
    "bottom": {
      "name": "Fireflies",
      "symbol": "Douglas Fir",
      "cost": 0,
      "tags": [
        "Insect"
      ],
      "effect": null,
      "bonus": null,
      "scoreText": "0/10/15/20 pts for 1/2/3/4+ Fireflies."
    }
  },
  {
    "id": "base-2-15",
    "code": "130",
    "expansion": "base",
    "kind": "topBottom",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/base/dk2-15-130.webp",
    "top": {
      "name": "Camberwell Beauty",
      "symbol": "Sycamore",
      "cost": 0,
      "tags": [
        "Insect",
        "Butterfly"
      ],
      "effect": null,
      "bonus": null,
      "scoreText": "Butterfly set: 0/3/6/12/20/35/55 pts."
    },
    "bottom": {
      "name": "Fireflies",
      "symbol": "Linden",
      "cost": 0,
      "tags": [
        "Insect"
      ],
      "effect": null,
      "bonus": null,
      "scoreText": "0/10/15/20 pts for 1/2/3/4+ Fireflies."
    }
  },
  {
    "id": "base-2-16",
    "code": "123",
    "expansion": "base",
    "kind": "topBottom",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/base/dk2-16-123.webp",
    "top": {
      "name": "Chaffinch",
      "symbol": "Sycamore",
      "cost": 1,
      "tags": [
        "Bird"
      ],
      "effect": null,
      "bonus": null,
      "scoreText": "5 pts if on a Beech."
    },
    "bottom": {
      "name": "Stag Beetle",
      "symbol": "Birch",
      "cost": 2,
      "tags": [
        "Insect"
      ],
      "effect": null,
      "bonus": "Play 1 card with Paw for free.",
      "scoreText": "1 pt per Paw."
    }
  },
  {
    "id": "base-2-17",
    "code": "116",
    "expansion": "base",
    "kind": "topBottom",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/base/dk2-17-116.webp",
    "top": {
      "name": "Chaffinch",
      "symbol": "Birch",
      "cost": 1,
      "tags": [
        "Bird"
      ],
      "effect": null,
      "bonus": null,
      "scoreText": "5 pts if on a Beech."
    },
    "bottom": {
      "name": "Wood Ant",
      "symbol": "Beech",
      "cost": 1,
      "tags": [
        "Insect"
      ],
      "effect": null,
      "bonus": null,
      "scoreText": "2 pts per card below a tree."
    }
  },
  {
    "id": "base-2-18",
    "code": "129",
    "expansion": "base",
    "kind": "topBottom",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/base/dk2-18-129.webp",
    "top": {
      "name": "Purple Emperor",
      "symbol": "Horse Chestnut",
      "cost": 0,
      "tags": [
        "Insect",
        "Butterfly"
      ],
      "effect": null,
      "bonus": null,
      "scoreText": "Butterfly set: 0/3/6/12/20/35/55 pts."
    },
    "bottom": {
      "name": "Moss",
      "symbol": "Douglas Fir",
      "cost": 0,
      "tags": [
        "Plant"
      ],
      "effect": null,
      "bonus": null,
      "scoreText": "10 pts if at least 10 Trees in your forest."
    }
  },
  {
    "id": "base-2-19",
    "code": "122",
    "expansion": "base",
    "kind": "topBottom",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/base/dk2-19-122.webp",
    "top": {
      "name": "Bullfinch",
      "symbol": "Douglas Fir",
      "cost": 1,
      "tags": [
        "Bird"
      ],
      "effect": null,
      "bonus": null,
      "scoreText": "2 pts per Insect."
    },
    "bottom": {
      "name": "Tree Frog",
      "symbol": "Linden",
      "cost": 0,
      "tags": [
        "Amphibian"
      ],
      "effect": null,
      "bonus": null,
      "scoreText": "5 pts per Gnat."
    }
  },
  {
    "id": "base-2-20",
    "code": "143",
    "expansion": "base",
    "kind": "topBottom",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/base/dk2-20-143.webp",
    "top": {
      "name": "Great Spotted Woodpecker",
      "symbol": "Douglas Fir",
      "cost": 1,
      "tags": [
        "Bird"
      ],
      "effect": "Draw 1 card.",
      "bonus": null,
      "scoreText": "10 pts if no other forest has more Trees."
    },
    "bottom": {
      "name": "Wild Strawberries",
      "symbol": "Sycamore",
      "cost": 0,
      "tags": [
        "Plant"
      ],
      "effect": null,
      "bonus": null,
      "scoreText": "10 pts if all 8 Base tree species in your forest."
    }
  },
  {
    "id": "base-2-21",
    "code": "136",
    "expansion": "base",
    "kind": "topBottom",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/base/dk2-21-136.webp",
    "top": {
      "name": "Chaffinch",
      "symbol": "Beech",
      "cost": 1,
      "tags": [
        "Bird"
      ],
      "effect": null,
      "bonus": null,
      "scoreText": "5 pts if on a Beech."
    },
    "bottom": {
      "name": "Common Toad",
      "symbol": "Silver Fir",
      "cost": 0,
      "tags": [
        "Amphibian"
      ],
      "effect": "Up to 2 Common Toads may share this spot.",
      "bonus": null,
      "scoreText": "5 pts if 2 Common Toads share this spot."
    }
  },
  {
    "id": "base-2-22",
    "code": "149",
    "expansion": "base",
    "kind": "topBottom",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/base/dk2-22-149.webp",
    "top": {
      "name": "Camberwell Beauty",
      "symbol": "Birch",
      "cost": 0,
      "tags": [
        "Insect",
        "Butterfly"
      ],
      "effect": null,
      "bonus": null,
      "scoreText": "Butterfly set: 0/3/6/12/20/35/55 pts."
    },
    "bottom": {
      "name": "Tree Frog",
      "symbol": "Oak",
      "cost": 0,
      "tags": [
        "Amphibian"
      ],
      "effect": null,
      "bonus": null,
      "scoreText": "5 pts per Gnat."
    }
  },
  {
    "id": "base-2-23",
    "code": "142",
    "expansion": "base",
    "kind": "topBottom",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/base/dk2-23-142.webp",
    "top": {
      "name": "Goshawk",
      "symbol": "Silver Fir",
      "cost": 2,
      "tags": [
        "Bird"
      ],
      "effect": null,
      "bonus": null,
      "scoreText": "3 pts per Bird."
    },
    "bottom": {
      "name": "Hedgehog",
      "symbol": "Horse Chestnut",
      "cost": 1,
      "tags": [
        "Paw"
      ],
      "effect": null,
      "bonus": "Draw 1 card.",
      "scoreText": "2 pts per Butterfly."
    }
  },
  {
    "id": "base-2-24",
    "code": "135",
    "expansion": "base",
    "kind": "topBottom",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/base/dk2-24-135.webp",
    "top": {
      "name": "Red Squirrel",
      "symbol": "Horse Chestnut",
      "cost": 0,
      "tags": [
        "Paw"
      ],
      "effect": null,
      "bonus": null,
      "scoreText": "5 pts if on an Oak."
    },
    "bottom": {
      "name": "Fireflies",
      "symbol": "Sycamore",
      "cost": 0,
      "tags": [
        "Insect"
      ],
      "effect": null,
      "bonus": null,
      "scoreText": "0/10/15/20 pts for 1/2/3/4+ Fireflies."
    }
  },
  {
    "id": "base-2-25",
    "code": "128",
    "expansion": "base",
    "kind": "topBottom",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/base/dk2-25-128.webp",
    "top": {
      "name": "Silver-Washed Fritillary",
      "symbol": "Oak",
      "cost": 0,
      "tags": [
        "Insect",
        "Butterfly"
      ],
      "effect": null,
      "bonus": null,
      "scoreText": "Butterfly set: 0/3/6/12/20/35/55 pts."
    },
    "bottom": {
      "name": "Blackberries",
      "symbol": "Silver Fir",
      "cost": 0,
      "tags": [
        "Plant"
      ],
      "effect": null,
      "bonus": null,
      "scoreText": "2 pts per Plant."
    }
  },
  {
    "id": "base-2-26",
    "code": "141",
    "expansion": "base",
    "kind": "topBottom",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/base/dk2-26-141.webp",
    "top": {
      "name": "Large Tortoiseshell",
      "symbol": "Sycamore",
      "cost": 0,
      "tags": [
        "Insect",
        "Butterfly"
      ],
      "effect": null,
      "bonus": null,
      "scoreText": "Butterfly set: 0/3/6/12/20/35/55 pts."
    },
    "bottom": {
      "name": "Mole",
      "symbol": "Oak",
      "cost": 2,
      "tags": [
        "Paw"
      ],
      "effect": "Immediately play any number of cards by paying their cost.",
      "bonus": null,
      "scoreText": "0 pts."
    }
  },
  {
    "id": "base-2-27",
    "code": "134",
    "expansion": "base",
    "kind": "topBottom",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/base/dk2-27-134.webp",
    "top": {
      "name": "Red Squirrel",
      "symbol": "Douglas Fir",
      "cost": 0,
      "tags": [
        "Paw"
      ],
      "effect": null,
      "bonus": null,
      "scoreText": "5 pts if on an Oak."
    },
    "bottom": {
      "name": "Common Toad",
      "symbol": "Horse Chestnut",
      "cost": 0,
      "tags": [
        "Amphibian"
      ],
      "effect": "Up to 2 Common Toads may share this spot.",
      "bonus": null,
      "scoreText": "5 pts if 2 Common Toads share this spot."
    }
  },
  {
    "id": "base-2-28",
    "code": "127",
    "expansion": "base",
    "kind": "topBottom",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/base/dk2-28-127.webp",
    "top": {
      "name": "Tawny Owl",
      "symbol": "Beech",
      "cost": 2,
      "tags": [
        "Bird"
      ],
      "effect": "Draw 1 card.",
      "bonus": "Draw 2 cards.",
      "scoreText": "5 pts."
    },
    "bottom": {
      "name": "Wild Strawberries",
      "symbol": "Sycamore",
      "cost": 0,
      "tags": [
        "Plant"
      ],
      "effect": null,
      "bonus": null,
      "scoreText": "10 pts if all 8 Base tree species in your forest."
    }
  },
  {
    "id": "base-2-29",
    "code": "120",
    "expansion": "base",
    "kind": "topBottom",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/base/dk2-29-120.webp",
    "top": {
      "name": "Camberwell Beauty",
      "symbol": "Sycamore",
      "cost": 0,
      "tags": [
        "Insect",
        "Butterfly"
      ],
      "effect": null,
      "bonus": null,
      "scoreText": "Butterfly set: 0/3/6/12/20/35/55 pts."
    },
    "bottom": {
      "name": "Pond Turtle",
      "symbol": "Birch",
      "cost": 2,
      "tags": [
        "Amphibian"
      ],
      "effect": "Draw 1 card.",
      "bonus": null,
      "scoreText": "5 pts."
    }
  },
  {
    "id": "base-2-30",
    "code": "115",
    "expansion": "base",
    "kind": "topBottom",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/base/dk2-30-115.webp",
    "top": {
      "name": "Great Spotted Woodpecker",
      "symbol": "Linden",
      "cost": 1,
      "tags": [
        "Bird"
      ],
      "effect": "Draw 1 card.",
      "bonus": null,
      "scoreText": "10 pts if no other forest has more Trees."
    },
    "bottom": {
      "name": "Wood Ant",
      "symbol": "Birch",
      "cost": 1,
      "tags": [
        "Insect"
      ],
      "effect": null,
      "bonus": null,
      "scoreText": "2 pts per card below a tree."
    }
  },
  {
    "id": "base-2-31",
    "code": "156",
    "expansion": "base",
    "kind": "topBottom",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/base/dk2-31-156.webp",
    "top": {
      "name": "Silver-Washed Fritillary",
      "symbol": "Oak",
      "cost": 0,
      "tags": [
        "Insect",
        "Butterfly"
      ],
      "effect": null,
      "bonus": null,
      "scoreText": "Butterfly set: 0/3/6/12/20/35/55 pts."
    },
    "bottom": {
      "name": "Blackberries",
      "symbol": "Beech",
      "cost": 0,
      "tags": [
        "Plant"
      ],
      "effect": null,
      "bonus": null,
      "scoreText": "2 pts per Plant."
    }
  },
  {
    "id": "base-2-32",
    "code": "121",
    "expansion": "base",
    "kind": "topBottom",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/base/dk2-32-121.webp",
    "top": {
      "name": "Large Tortoiseshell",
      "symbol": "Silver Fir",
      "cost": 0,
      "tags": [
        "Insect",
        "Butterfly"
      ],
      "effect": null,
      "bonus": null,
      "scoreText": "Butterfly set: 0/3/6/12/20/35/55 pts."
    },
    "bottom": {
      "name": "Fire Salamander",
      "symbol": "Douglas Fir",
      "cost": 1,
      "tags": [
        "Amphibian"
      ],
      "effect": null,
      "bonus": "Play 1 card with Paw for free.",
      "scoreText": "5/15/25 pts for 1/2/3+ Fire Salamanders."
    }
  },
  {
    "id": "base-2-33",
    "code": "114",
    "expansion": "base",
    "kind": "topBottom",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/base/dk2-33-114.webp",
    "top": {
      "name": "Goshawk",
      "symbol": "Douglas Fir",
      "cost": 2,
      "tags": [
        "Bird"
      ],
      "effect": null,
      "bonus": null,
      "scoreText": "3 pts per Bird."
    },
    "bottom": {
      "name": "Moss",
      "symbol": "Linden",
      "cost": 0,
      "tags": [
        "Plant"
      ],
      "effect": null,
      "bonus": null,
      "scoreText": "10 pts if at least 10 Trees in your forest."
    }
  },
  {
    "id": "base-2-34",
    "code": "155",
    "expansion": "base",
    "kind": "topBottom",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/base/dk2-34-155.webp",
    "top": {
      "name": "Red Squirrel",
      "symbol": "Oak",
      "cost": 0,
      "tags": [
        "Paw"
      ],
      "effect": null,
      "bonus": null,
      "scoreText": "5 pts if on an Oak."
    },
    "bottom": {
      "name": "Wild Strawberries",
      "symbol": "Birch",
      "cost": 0,
      "tags": [
        "Plant"
      ],
      "effect": null,
      "bonus": null,
      "scoreText": "10 pts if all 8 Base tree species in your forest."
    }
  },
  {
    "id": "base-2-35",
    "code": "148",
    "expansion": "base",
    "kind": "topBottom",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/base/dk2-35-148.webp",
    "top": {
      "name": "Peacock Butterfly",
      "symbol": "Linden",
      "cost": 0,
      "tags": [
        "Insect",
        "Butterfly"
      ],
      "effect": null,
      "bonus": null,
      "scoreText": "Butterfly set: 0/3/6/12/20/35/55 pts."
    },
    "bottom": {
      "name": "Common Toad",
      "symbol": "Beech",
      "cost": 0,
      "tags": [
        "Amphibian"
      ],
      "effect": "Up to 2 Common Toads may share this spot.",
      "bonus": null,
      "scoreText": "5 pts if 2 Common Toads share this spot."
    }
  },
  {
    "id": "base-3-16",
    "code": "Sycamore",
    "expansion": "base",
    "kind": "tree",
    "count": 6,
    "image": "/assets/forest-shuffle/cards/base/dk3-16-sycamore.webp",
    "name": "Sycamore",
    "symbol": "Sycamore",
    "cost": 2,
    "tags": [
      "Tree"
    ],
    "effect": null,
    "bonus": null,
    "scoreText": "1 pt per Tree in your forest."
  },
  {
    "id": "base-3-31",
    "code": "Oak",
    "expansion": "base",
    "kind": "tree",
    "count": 7,
    "image": "/assets/forest-shuffle/cards/base/dk3-31-oak.webp",
    "name": "Oak",
    "symbol": "Oak",
    "cost": 2,
    "tags": [
      "Tree"
    ],
    "effect": null,
    "bonus": "Extra turn.",
    "scoreText": "10 pts if all 8 Base tree species are in your forest."
  },
  {
    "id": "base-3-32",
    "code": "Douglas Fir",
    "expansion": "base",
    "kind": "tree",
    "count": 7,
    "image": "/assets/forest-shuffle/cards/base/dk3-32-douglas-fir.webp",
    "name": "Douglas Fir",
    "symbol": "Douglas Fir",
    "cost": 2,
    "tags": [
      "Tree"
    ],
    "effect": "Draw 1 card.",
    "bonus": "Extra turn.",
    "scoreText": "5 pts."
  },
  {
    "id": "base-3-39",
    "code": "Birch",
    "expansion": "base",
    "kind": "tree",
    "count": 10,
    "image": "/assets/forest-shuffle/cards/base/dk3-39-birch.webp",
    "name": "Birch",
    "symbol": "Birch",
    "cost": 0,
    "tags": [
      "Tree"
    ],
    "effect": "Draw 1 card.",
    "bonus": null,
    "scoreText": "1 pt."
  },
  {
    "id": "base-3-43",
    "code": "Silver Fir",
    "expansion": "base",
    "kind": "tree",
    "count": 6,
    "image": "/assets/forest-shuffle/cards/base/dk3-43-silver-fir.webp",
    "name": "Silver Fir",
    "symbol": "Silver Fir",
    "cost": 2,
    "tags": [
      "Tree"
    ],
    "effect": null,
    "bonus": "Play 1 card with Paw for free.",
    "scoreText": "2 pts per card attached to this Silver Fir."
  },
  {
    "id": "base-3-55",
    "code": "Horse Chestnut",
    "expansion": "base",
    "kind": "tree",
    "count": 11,
    "image": "/assets/forest-shuffle/cards/base/dk3-55-horse-chestnut.webp",
    "name": "Horse Chestnut",
    "symbol": "Horse Chestnut",
    "cost": 1,
    "tags": [
      "Tree"
    ],
    "effect": null,
    "bonus": null,
    "scoreText": "1/4/9/16/25/36/49 pts for 1\u20137+ Horse Chestnuts."
  },
  {
    "id": "base-4-14",
    "code": "Beech",
    "expansion": "base",
    "kind": "tree",
    "count": 10,
    "image": "/assets/forest-shuffle/cards/base/dk4-14-beech.webp",
    "name": "Beech",
    "symbol": "Beech",
    "cost": 1,
    "tags": [
      "Tree"
    ],
    "effect": "Draw 1 card.",
    "bonus": null,
    "scoreText": "5 pts if \u22654 Beeches in your forest."
  },
  {
    "id": "base-2661-0",
    "code": "070",
    "expansion": "base",
    "kind": "leftRight",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/base/dk2661-00-070.webp",
    "left": {
      "name": "European Hare",
      "symbol": "Linden",
      "cost": 0,
      "tags": [
        "Paw"
      ],
      "effect": "Any number of European Hares may share this spot.",
      "bonus": null,
      "scoreText": "1 pt per Hare."
    },
    "right": {
      "name": "European Badger",
      "symbol": "Douglas Fir",
      "cost": 1,
      "tags": [
        "Paw"
      ],
      "effect": null,
      "bonus": "Play 1 card with Paw for free.",
      "scoreText": "2 pts."
    }
  },
  {
    "id": "base-2661-1",
    "code": "077",
    "expansion": "base",
    "kind": "leftRight",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/base/dk2661-01-077.webp",
    "left": {
      "name": "Brown Long-Eared Bat",
      "symbol": "Sycamore",
      "cost": 1,
      "tags": [
        "Bat"
      ],
      "effect": null,
      "bonus": null,
      "scoreText": "5 pts if \u22653 different Bat species."
    },
    "right": {
      "name": "European Badger",
      "symbol": "Douglas Fir",
      "cost": 1,
      "tags": [
        "Paw"
      ],
      "effect": null,
      "bonus": "Play 1 card with Paw for free.",
      "scoreText": "2 pts."
    }
  },
  {
    "id": "base-2661-3",
    "code": "091",
    "expansion": "base",
    "kind": "leftRight",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/base/dk2661-03-091.webp",
    "left": {
      "name": "Violet Carpenter Bee",
      "symbol": "Douglas Fir",
      "cost": 1,
      "tags": [
        "Insect"
      ],
      "effect": null,
      "bonus": null,
      "scoreText": "Counts as an extra tree of its attached species."
    },
    "right": {
      "name": "Lynx",
      "symbol": "Beech",
      "cost": 1,
      "tags": [
        "Paw"
      ],
      "effect": null,
      "bonus": null,
      "scoreText": "10 pts if at least 1 Roe Deer."
    }
  },
  {
    "id": "base-2661-5",
    "code": "085",
    "expansion": "base",
    "kind": "leftRight",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/base/dk2661-05-085.webp",
    "left": {
      "name": "European Badger",
      "symbol": "Horse Chestnut",
      "cost": 1,
      "tags": [
        "Paw"
      ],
      "effect": null,
      "bonus": "Play 1 card with Paw for free.",
      "scoreText": "2 pts."
    },
    "right": {
      "name": "Gnat",
      "symbol": "Oak",
      "cost": 0,
      "tags": [
        "Insect"
      ],
      "effect": "Play any number of Bats for free.",
      "bonus": null,
      "scoreText": "1 pt per Bat."
    }
  },
  {
    "id": "base-2661-6",
    "code": "092",
    "expansion": "base",
    "kind": "leftRight",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/base/dk2661-06-092.webp",
    "left": {
      "name": "European Fat Dormouse",
      "symbol": "Beech",
      "cost": 1,
      "tags": [
        "Paw"
      ],
      "effect": null,
      "bonus": null,
      "scoreText": "15 pts if a Bat occupies the other side of this tree."
    },
    "right": {
      "name": "Barbastelle Bat",
      "symbol": "Oak",
      "cost": 1,
      "tags": [
        "Bat"
      ],
      "effect": null,
      "bonus": null,
      "scoreText": "5 pts if \u22653 different Bat species."
    }
  },
  {
    "id": "base-2661-7",
    "code": "099",
    "expansion": "base",
    "kind": "leftRight",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/base/dk2661-07-099.webp",
    "left": {
      "name": "Roe Deer",
      "symbol": "Linden",
      "cost": 2,
      "tags": [
        "Hoof",
        "Deer"
      ],
      "effect": null,
      "bonus": "Draw 1 card.",
      "scoreText": "3 pts per matching tree symbol."
    },
    "right": {
      "name": "Squeaker",
      "symbol": "Sycamore",
      "cost": 0,
      "tags": [
        "Hoof"
      ],
      "effect": null,
      "bonus": null,
      "scoreText": "1 pt."
    }
  },
  {
    "id": "base-2661-8",
    "code": "086",
    "expansion": "base",
    "kind": "leftRight",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/base/dk2661-08-086.webp",
    "left": {
      "name": "Red Fox",
      "symbol": "Linden",
      "cost": 2,
      "tags": [
        "Paw"
      ],
      "effect": "Draw 1 card per European Hare.",
      "bonus": null,
      "scoreText": "2 pts per Hare."
    },
    "right": {
      "name": "Violet Carpenter Bee",
      "symbol": "Douglas Fir",
      "cost": 1,
      "tags": [
        "Insect"
      ],
      "effect": null,
      "bonus": null,
      "scoreText": "Counts as an extra tree of its attached species."
    }
  },
  {
    "id": "base-2661-9",
    "code": "093",
    "expansion": "base",
    "kind": "leftRight",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/base/dk2661-09-093.webp",
    "left": {
      "name": "Greater Horseshoe Bat",
      "symbol": "Beech",
      "cost": 1,
      "tags": [
        "Bat"
      ],
      "effect": null,
      "bonus": null,
      "scoreText": "5 pts if \u22653 different Bat species."
    },
    "right": {
      "name": "European Fat Dormouse",
      "symbol": "Douglas Fir",
      "cost": 1,
      "tags": [
        "Paw"
      ],
      "effect": null,
      "bonus": null,
      "scoreText": "15 pts if a Bat occupies the other side of this tree."
    }
  },
  {
    "id": "base-2661-11",
    "code": "105",
    "expansion": "base",
    "kind": "leftRight",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/base/dk2661-11-105.webp",
    "left": {
      "name": "Squeaker",
      "symbol": "Horse Chestnut",
      "cost": 0,
      "tags": [
        "Hoof"
      ],
      "effect": null,
      "bonus": null,
      "scoreText": "1 pt."
    },
    "right": {
      "name": "Red Deer",
      "symbol": "Oak",
      "cost": 2,
      "tags": [
        "Hoof",
        "Deer"
      ],
      "effect": null,
      "bonus": "Play 1 card with Deer for free.",
      "scoreText": "1 pt per Tree and Plant."
    }
  },
  {
    "id": "base-2661-12",
    "code": "112",
    "expansion": "base",
    "kind": "leftRight",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/base/dk2661-12-112.webp",
    "left": {
      "name": "Violet Carpenter Bee",
      "symbol": "Silver Fir",
      "cost": 1,
      "tags": [
        "Insect"
      ],
      "effect": null,
      "bonus": null,
      "scoreText": "Counts as an extra tree of its attached species."
    },
    "right": {
      "name": "European Hare",
      "symbol": "Sycamore",
      "cost": 0,
      "tags": [
        "Paw"
      ],
      "effect": "Any number of European Hares may share this spot.",
      "bonus": null,
      "scoreText": "1 pt per Hare."
    }
  },
  {
    "id": "base-2661-13",
    "code": "071",
    "expansion": "base",
    "kind": "leftRight",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/base/dk2661-13-071.webp",
    "left": {
      "name": "European Hare",
      "symbol": "Oak",
      "cost": 0,
      "tags": [
        "Paw"
      ],
      "effect": "Any number of European Hares may share this spot.",
      "bonus": null,
      "scoreText": "1 pt per Hare."
    },
    "right": {
      "name": "Greater Horseshoe Bat",
      "symbol": "Linden",
      "cost": 1,
      "tags": [
        "Bat"
      ],
      "effect": null,
      "bonus": null,
      "scoreText": "5 pts if \u22653 different Bat species."
    }
  },
  {
    "id": "base-2661-14",
    "code": "106",
    "expansion": "base",
    "kind": "leftRight",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/base/dk2661-14-106.webp",
    "left": {
      "name": "Red Fox",
      "symbol": "Beech",
      "cost": 2,
      "tags": [
        "Paw"
      ],
      "effect": "Draw 1 card per European Hare.",
      "bonus": null,
      "scoreText": "2 pts per Hare."
    },
    "right": {
      "name": "Squeaker",
      "symbol": "Oak",
      "cost": 0,
      "tags": [
        "Hoof"
      ],
      "effect": null,
      "bonus": null,
      "scoreText": "1 pt."
    }
  },
  {
    "id": "base-2661-15",
    "code": "113",
    "expansion": "base",
    "kind": "leftRight",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/base/dk2661-15-113.webp",
    "left": {
      "name": "European Badger",
      "symbol": "Horse Chestnut",
      "cost": 1,
      "tags": [
        "Paw"
      ],
      "effect": null,
      "bonus": "Play 1 card with Paw for free.",
      "scoreText": "2 pts."
    },
    "right": {
      "name": "Fallow Deer",
      "symbol": "Birch",
      "cost": 2,
      "tags": [
        "Hoof",
        "Deer"
      ],
      "effect": null,
      "bonus": "Draw 2 cards.",
      "scoreText": "3 pts per Hoofed."
    }
  },
  {
    "id": "base-2661-16",
    "code": "072",
    "expansion": "base",
    "kind": "leftRight",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/base/dk2661-16-072.webp",
    "left": {
      "name": "European Hare",
      "symbol": "Silver Fir",
      "cost": 0,
      "tags": [
        "Paw"
      ],
      "effect": "Any number of European Hares may share this spot.",
      "bonus": null,
      "scoreText": "1 pt per Hare."
    },
    "right": {
      "name": "Red Fox",
      "symbol": "Oak",
      "cost": 2,
      "tags": [
        "Paw"
      ],
      "effect": "Draw 1 card per European Hare.",
      "bonus": null,
      "scoreText": "2 pts per Hare."
    }
  },
  {
    "id": "base-2661-17",
    "code": "079",
    "expansion": "base",
    "kind": "leftRight",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/base/dk2661-17-079.webp",
    "left": {
      "name": "Brown Bear",
      "symbol": "Linden",
      "cost": 3,
      "tags": [
        "Paw"
      ],
      "effect": "Place all cards from the Clearing into your cave.",
      "bonus": "Draw 1 card & extra turn.",
      "scoreText": "0 pts."
    },
    "right": {
      "name": "Raccoon",
      "symbol": "Silver Fir",
      "cost": 1,
      "tags": [
        "Paw"
      ],
      "effect": "Place any number of hand cards in your cave; draw that many.",
      "bonus": null,
      "scoreText": "0 pts."
    }
  },
  {
    "id": "base-2661-18",
    "code": "073",
    "expansion": "base",
    "kind": "leftRight",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/base/dk2661-18-073.webp",
    "left": {
      "name": "Raccoon",
      "symbol": "Douglas Fir",
      "cost": 1,
      "tags": [
        "Paw"
      ],
      "effect": "Place any number of hand cards in your cave; draw that many.",
      "bonus": null,
      "scoreText": "0 pts."
    },
    "right": {
      "name": "European Hare",
      "symbol": "Sycamore",
      "cost": 0,
      "tags": [
        "Paw"
      ],
      "effect": "Any number of European Hares may share this spot.",
      "bonus": null,
      "scoreText": "1 pt per Hare."
    }
  },
  {
    "id": "base-2661-19",
    "code": "080",
    "expansion": "base",
    "kind": "leftRight",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/base/dk2661-19-080.webp",
    "left": {
      "name": "Beech Marten",
      "symbol": "Sycamore",
      "cost": 1,
      "tags": [
        "Paw"
      ],
      "effect": "Draw 1 card.",
      "bonus": null,
      "scoreText": "5 pts per fully occupied tree/shrub."
    },
    "right": {
      "name": "Brown Bear",
      "symbol": "Horse Chestnut",
      "cost": 3,
      "tags": [
        "Paw"
      ],
      "effect": "Place all cards from the Clearing into your cave.",
      "bonus": "Draw 1 card & extra turn.",
      "scoreText": "0 pts."
    }
  },
  {
    "id": "base-2661-21",
    "code": "107",
    "expansion": "base",
    "kind": "leftRight",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/base/dk2661-21-107.webp",
    "left": {
      "name": "Lynx",
      "symbol": "Douglas Fir",
      "cost": 1,
      "tags": [
        "Paw"
      ],
      "effect": null,
      "bonus": null,
      "scoreText": "10 pts if at least 1 Roe Deer."
    },
    "right": {
      "name": "Raccoon",
      "symbol": "Birch",
      "cost": 1,
      "tags": [
        "Paw"
      ],
      "effect": "Place any number of hand cards in your cave; draw that many.",
      "bonus": null,
      "scoreText": "0 pts."
    }
  },
  {
    "id": "base-2661-22",
    "code": "101",
    "expansion": "base",
    "kind": "leftRight",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/base/dk2661-22-101.webp",
    "left": {
      "name": "Roe Deer",
      "symbol": "Silver Fir",
      "cost": 2,
      "tags": [
        "Hoof",
        "Deer"
      ],
      "effect": null,
      "bonus": "Draw 1 card.",
      "scoreText": "3 pts per matching tree symbol."
    },
    "right": {
      "name": "Lynx",
      "symbol": "Linden",
      "cost": 1,
      "tags": [
        "Paw"
      ],
      "effect": null,
      "bonus": null,
      "scoreText": "10 pts if at least 1 Roe Deer."
    }
  },
  {
    "id": "base-2661-23",
    "code": "108",
    "expansion": "base",
    "kind": "leftRight",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/base/dk2661-23-108.webp",
    "left": {
      "name": "Squeaker",
      "symbol": "Oak",
      "cost": 0,
      "tags": [
        "Hoof"
      ],
      "effect": null,
      "bonus": null,
      "scoreText": "1 pt."
    },
    "right": {
      "name": "Lynx",
      "symbol": "Silver Fir",
      "cost": 1,
      "tags": [
        "Paw"
      ],
      "effect": null,
      "bonus": null,
      "scoreText": "10 pts if at least 1 Roe Deer."
    }
  },
  {
    "id": "base-2661-25",
    "code": "081",
    "expansion": "base",
    "kind": "leftRight",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/base/dk2661-25-081.webp",
    "left": {
      "name": "Red Deer",
      "symbol": "Linden",
      "cost": 2,
      "tags": [
        "Hoof",
        "Deer"
      ],
      "effect": null,
      "bonus": "Play 1 card with Deer for free.",
      "scoreText": "1 pt per Tree and Plant."
    },
    "right": {
      "name": "Brown Bear",
      "symbol": "Beech",
      "cost": 3,
      "tags": [
        "Paw"
      ],
      "effect": "Place all cards from the Clearing into your cave.",
      "bonus": "Draw 1 card & extra turn.",
      "scoreText": "0 pts."
    }
  },
  {
    "id": "base-2661-26",
    "code": "075",
    "expansion": "base",
    "kind": "leftRight",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/base/dk2661-26-075.webp",
    "left": {
      "name": "Brown Long-Eared Bat",
      "symbol": "Sycamore",
      "cost": 1,
      "tags": [
        "Bat"
      ],
      "effect": null,
      "bonus": null,
      "scoreText": "5 pts if \u22653 different Bat species."
    },
    "right": {
      "name": "European Hare",
      "symbol": "Linden",
      "cost": 0,
      "tags": [
        "Paw"
      ],
      "effect": "Any number of European Hares may share this spot.",
      "bonus": null,
      "scoreText": "1 pt per Hare."
    }
  },
  {
    "id": "base-2661-27",
    "code": "082",
    "expansion": "base",
    "kind": "leftRight",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/base/dk2661-27-082.webp",
    "left": {
      "name": "Barbastelle Bat",
      "symbol": "Silver Fir",
      "cost": 1,
      "tags": [
        "Bat"
      ],
      "effect": null,
      "bonus": null,
      "scoreText": "5 pts if \u22653 different Bat species."
    },
    "right": {
      "name": "Beech Marten",
      "symbol": "Horse Chestnut",
      "cost": 1,
      "tags": [
        "Paw"
      ],
      "effect": "Draw 1 card.",
      "bonus": null,
      "scoreText": "5 pts per fully occupied tree/shrub."
    }
  },
  {
    "id": "base-2661-28",
    "code": "089",
    "expansion": "base",
    "kind": "leftRight",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/base/dk2661-28-089.webp",
    "left": {
      "name": "Fallow Deer",
      "symbol": "Linden",
      "cost": 2,
      "tags": [
        "Hoof",
        "Deer"
      ],
      "effect": null,
      "bonus": "Draw 2 cards.",
      "scoreText": "3 pts per Hoofed."
    },
    "right": {
      "name": "Roe Deer",
      "symbol": "Birch",
      "cost": 2,
      "tags": [
        "Hoof",
        "Deer"
      ],
      "effect": null,
      "bonus": "Draw 1 card.",
      "scoreText": "3 pts per matching tree symbol."
    }
  },
  {
    "id": "base-2661-29",
    "code": "096",
    "expansion": "base",
    "kind": "leftRight",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/base/dk2661-29-096.webp",
    "left": {
      "name": "Bechstein's Bat",
      "symbol": "Beech",
      "cost": 1,
      "tags": [
        "Tree"
      ],
      "effect": null,
      "bonus": null,
      "scoreText": "5 pts if \u22653 different Bat species."
    },
    "right": {
      "name": "European Fat Dormouse",
      "symbol": "Oak",
      "cost": 1,
      "tags": [
        "Paw"
      ],
      "effect": null,
      "bonus": null,
      "scoreText": "15 pts if a Bat occupies the other side of this tree."
    }
  },
  {
    "id": "base-2661-33",
    "code": "095",
    "expansion": "base",
    "kind": "leftRight",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/base/dk2661-33-095.webp",
    "left": {
      "name": "European Fat Dormouse",
      "symbol": "Silver Fir",
      "cost": 1,
      "tags": [
        "Paw"
      ],
      "effect": null,
      "bonus": null,
      "scoreText": "15 pts if a Bat occupies the other side of this tree."
    },
    "right": {
      "name": "Brown Long-Eared Bat",
      "symbol": "Beech",
      "cost": 1,
      "tags": [
        "Bat"
      ],
      "effect": null,
      "bonus": null,
      "scoreText": "5 pts if \u22653 different Bat species."
    }
  },
  {
    "id": "base-2661-34",
    "code": "102",
    "expansion": "base",
    "kind": "leftRight",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/base/dk2661-34-102.webp",
    "left": {
      "name": "Beech Marten",
      "symbol": "Beech",
      "cost": 1,
      "tags": [
        "Paw"
      ],
      "effect": "Draw 1 card.",
      "bonus": null,
      "scoreText": "5 pts per fully occupied tree/shrub."
    },
    "right": {
      "name": "Bechstein's Bat",
      "symbol": "Birch",
      "cost": 1,
      "tags": [
        "Tree"
      ],
      "effect": null,
      "bonus": null,
      "scoreText": "5 pts if \u22653 different Bat species."
    }
  },
  {
    "id": "base-2661-35",
    "code": "109",
    "expansion": "base",
    "kind": "leftRight",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/base/dk2661-35-109.webp",
    "left": {
      "name": "European Hare",
      "symbol": "Birch",
      "cost": 0,
      "tags": [
        "Paw"
      ],
      "effect": "Any number of European Hares may share this spot.",
      "bonus": null,
      "scoreText": "1 pt per Hare."
    },
    "right": {
      "name": "Beech Marten",
      "symbol": "Horse Chestnut",
      "cost": 1,
      "tags": [
        "Paw"
      ],
      "effect": "Draw 1 card.",
      "bonus": null,
      "scoreText": "5 pts per fully occupied tree/shrub."
    }
  },
  {
    "id": "base-2661-36",
    "code": "103",
    "expansion": "base",
    "kind": "leftRight",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/base/dk2661-36-103.webp",
    "left": {
      "name": "European Hare",
      "symbol": "Birch",
      "cost": 0,
      "tags": [
        "Paw"
      ],
      "effect": "Any number of European Hares may share this spot.",
      "bonus": null,
      "scoreText": "1 pt per Hare."
    },
    "right": {
      "name": "Red Deer",
      "symbol": "Horse Chestnut",
      "cost": 2,
      "tags": [
        "Hoof",
        "Deer"
      ],
      "effect": null,
      "bonus": "Play 1 card with Deer for free.",
      "scoreText": "1 pt per Tree and Plant."
    }
  },
  {
    "id": "base-2661-37",
    "code": "110",
    "expansion": "base",
    "kind": "leftRight",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/base/dk2661-37-110.webp",
    "left": {
      "name": "Lynx",
      "symbol": "Horse Chestnut",
      "cost": 1,
      "tags": [
        "Paw"
      ],
      "effect": null,
      "bonus": null,
      "scoreText": "10 pts if at least 1 Roe Deer."
    },
    "right": {
      "name": "Red Fox",
      "symbol": "Douglas Fir",
      "cost": 2,
      "tags": [
        "Paw"
      ],
      "effect": "Draw 1 card per European Hare.",
      "bonus": null,
      "scoreText": "2 pts per Hare."
    }
  },
  {
    "id": "base-2661-38",
    "code": "076",
    "expansion": "base",
    "kind": "leftRight",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/base/dk2661-38-076.webp",
    "left": {
      "name": "Raccoon",
      "symbol": "Silver Fir",
      "cost": 1,
      "tags": [
        "Paw"
      ],
      "effect": "Place any number of hand cards in your cave; draw that many.",
      "bonus": null,
      "scoreText": "0 pts."
    },
    "right": {
      "name": "Roe Deer",
      "symbol": "Beech",
      "cost": 2,
      "tags": [
        "Hoof",
        "Deer"
      ],
      "effect": null,
      "bonus": "Draw 1 card.",
      "scoreText": "3 pts per matching tree symbol."
    }
  },
  {
    "id": "base-2661-39",
    "code": "083",
    "expansion": "base",
    "kind": "leftRight",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/base/dk2661-39-083.webp",
    "left": {
      "name": "Lynx",
      "symbol": "Douglas Fir",
      "cost": 1,
      "tags": [
        "Paw"
      ],
      "effect": null,
      "bonus": null,
      "scoreText": "10 pts if at least 1 Roe Deer."
    },
    "right": {
      "name": "European Hare",
      "symbol": "Birch",
      "cost": 0,
      "tags": [
        "Paw"
      ],
      "effect": "Any number of European Hares may share this spot.",
      "bonus": null,
      "scoreText": "1 pt per Hare."
    }
  },
  {
    "id": "base-2661-40",
    "code": "090",
    "expansion": "base",
    "kind": "leftRight",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/base/dk2661-40-090.webp",
    "left": {
      "name": "Red Deer",
      "symbol": "Silver Fir",
      "cost": 2,
      "tags": [
        "Hoof",
        "Deer"
      ],
      "effect": null,
      "bonus": "Play 1 card with Deer for free.",
      "scoreText": "1 pt per Tree and Plant."
    },
    "right": {
      "name": "Fallow Deer",
      "symbol": "Sycamore",
      "cost": 2,
      "tags": [
        "Hoof",
        "Deer"
      ],
      "effect": null,
      "bonus": "Draw 2 cards.",
      "scoreText": "3 pts per Hoofed."
    }
  },
  {
    "id": "base-2661-41",
    "code": "097",
    "expansion": "base",
    "kind": "leftRight",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/base/dk2661-41-097.webp",
    "left": {
      "name": "Gnat",
      "symbol": "Birch",
      "cost": 0,
      "tags": [
        "Insect"
      ],
      "effect": "Play any number of Bats for free.",
      "bonus": null,
      "scoreText": "1 pt per Bat."
    },
    "right": {
      "name": "Violet Carpenter Bee",
      "symbol": "Douglas Fir",
      "cost": 1,
      "tags": [
        "Insect"
      ],
      "effect": null,
      "bonus": null,
      "scoreText": "Counts as an extra tree of its attached species."
    }
  },
  {
    "id": "base-2661-43",
    "code": "103",
    "expansion": "base",
    "kind": "leftRight",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/base/dk2661-43-103.webp",
    "left": {
      "name": "European Hare",
      "symbol": "Birch",
      "cost": 0,
      "tags": [
        "Paw"
      ],
      "effect": "Any number of European Hares may share this spot.",
      "bonus": null,
      "scoreText": "1 pt per Hare."
    },
    "right": {
      "name": "Red Deer",
      "symbol": "Horse Chestnut",
      "cost": 2,
      "tags": [
        "Hoof",
        "Deer"
      ],
      "effect": null,
      "bonus": "Play 1 card with Deer for free.",
      "scoreText": "1 pt per Tree and Plant."
    }
  },
  {
    "id": "base-2661-44",
    "code": "133",
    "expansion": "base",
    "kind": "topBottom",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/base/dk2661-44-133.webp",
    "top": {
      "name": "Peacock Butterfly",
      "symbol": "Silver Fir",
      "cost": 0,
      "tags": [
        "Insect",
        "Butterfly"
      ],
      "effect": null,
      "bonus": null,
      "scoreText": "Butterfly set: 0/3/6/12/20/35/55 pts."
    },
    "bottom": {
      "name": "Hedgehog",
      "symbol": "Oak",
      "cost": 1,
      "tags": [
        "Paw"
      ],
      "effect": null,
      "bonus": "Draw 1 card.",
      "scoreText": "2 pts per Butterfly."
    }
  },
  {
    "id": "base-2661-45",
    "code": "126",
    "expansion": "base",
    "kind": "topBottom",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/base/dk2661-45-126.webp",
    "top": {
      "name": "Eurasian Jay",
      "symbol": "Birch",
      "cost": 1,
      "tags": [
        "Bird"
      ],
      "effect": "Extra turn.",
      "bonus": null,
      "scoreText": "3 pts."
    },
    "bottom": {
      "name": "Tree Ferns",
      "symbol": "Horse Chestnut",
      "cost": 1,
      "tags": [
        "Plant"
      ],
      "effect": "Draw 1 card.",
      "bonus": null,
      "scoreText": "6 pts per Amphibian."
    }
  },
  {
    "id": "base-2661-46",
    "code": "119",
    "expansion": "base",
    "kind": "topBottom",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/base/dk2661-46-119.webp",
    "top": {
      "name": "Purple Emperor",
      "symbol": "Horse Chestnut",
      "cost": 0,
      "tags": [
        "Insect",
        "Butterfly"
      ],
      "effect": null,
      "bonus": null,
      "scoreText": "Butterfly set: 0/3/6/12/20/35/55 pts."
    },
    "bottom": {
      "name": "Pond Turtle",
      "symbol": "Sycamore",
      "cost": 2,
      "tags": [
        "Amphibian"
      ],
      "effect": "Draw 1 card.",
      "bonus": null,
      "scoreText": "5 pts."
    }
  },
  {
    "id": "base-2661-47",
    "code": "160",
    "expansion": "base",
    "kind": "topBottom",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/base/dk2661-47-160.webp",
    "top": {
      "name": "Chaffinch",
      "symbol": "Sycamore",
      "cost": 1,
      "tags": [
        "Bird"
      ],
      "effect": null,
      "bonus": null,
      "scoreText": "5 pts if on a Beech."
    },
    "bottom": {
      "name": "Parasol Mushroom",
      "symbol": "Silver Fir",
      "cost": 2,
      "tags": [
        "Mushroom"
      ],
      "effect": "Whenever you play a card below a tree: draw 1 card.",
      "bonus": null,
      "scoreText": "0 pts."
    }
  },
  {
    "id": "base-2661-50",
    "code": "161",
    "expansion": "base",
    "kind": "topBottom",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/base/dk2661-50-161.webp",
    "top": {
      "name": "Great Spotted Woodpecker",
      "symbol": "Linden",
      "cost": 1,
      "tags": [
        "Bird"
      ],
      "effect": "Draw 1 card.",
      "bonus": null,
      "scoreText": "10 pts if no other forest has more Trees."
    },
    "bottom": {
      "name": "Penny Bun",
      "symbol": "Douglas Fir",
      "cost": 2,
      "tags": [
        "Mushroom"
      ],
      "effect": "Whenever you play a card atop a tree: draw 1 card.",
      "bonus": null,
      "scoreText": "0 pts."
    }
  },
  {
    "id": "base-2661-51",
    "code": "154",
    "expansion": "base",
    "kind": "topBottom",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/base/dk2661-51-154.webp",
    "top": {
      "name": "Bullfinch",
      "symbol": "Silver Fir",
      "cost": 1,
      "tags": [
        "Bird"
      ],
      "effect": null,
      "bonus": null,
      "scoreText": "2 pts per Insect."
    },
    "bottom": {
      "name": "Tree Ferns",
      "symbol": "Linden",
      "cost": 1,
      "tags": [
        "Plant"
      ],
      "effect": "Draw 1 card.",
      "bonus": null,
      "scoreText": "6 pts per Amphibian."
    }
  },
  {
    "id": "base-2661-52",
    "code": "147",
    "expansion": "base",
    "kind": "topBottom",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/base/dk2661-52-147.webp",
    "top": {
      "name": "Purple Emperor",
      "symbol": "Birch",
      "cost": 0,
      "tags": [
        "Insect",
        "Butterfly"
      ],
      "effect": null,
      "bonus": null,
      "scoreText": "Butterfly set: 0/3/6/12/20/35/55 pts."
    },
    "bottom": {
      "name": "Tree Frog",
      "symbol": "Oak",
      "cost": 0,
      "tags": [
        "Amphibian"
      ],
      "effect": null,
      "bonus": null,
      "scoreText": "5 pts per Gnat."
    }
  },
  {
    "id": "base-2661-53",
    "code": "140",
    "expansion": "base",
    "kind": "topBottom",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/base/dk2661-53-140.webp",
    "top": {
      "name": "Peacock Butterfly",
      "symbol": "Horse Chestnut",
      "cost": 0,
      "tags": [
        "Insect",
        "Butterfly"
      ],
      "effect": null,
      "bonus": null,
      "scoreText": "Butterfly set: 0/3/6/12/20/35/55 pts."
    },
    "bottom": {
      "name": "Fireflies",
      "symbol": "Beech",
      "cost": 0,
      "tags": [
        "Insect"
      ],
      "effect": null,
      "bonus": null,
      "scoreText": "0/10/15/20 pts for 1/2/3/4+ Fireflies."
    }
  },
  {
    "id": "base-2661-54",
    "code": "153",
    "expansion": "base",
    "kind": "topBottom",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/base/dk2661-54-153.webp",
    "top": {
      "name": "Tawny Owl",
      "symbol": "Sycamore",
      "cost": 2,
      "tags": [
        "Bird"
      ],
      "effect": "Draw 1 card.",
      "bonus": "Draw 2 cards.",
      "scoreText": "5 pts."
    },
    "bottom": {
      "name": "Common Toad",
      "symbol": "Douglas Fir",
      "cost": 0,
      "tags": [
        "Amphibian"
      ],
      "effect": "Up to 2 Common Toads may share this spot.",
      "bonus": null,
      "scoreText": "5 pts if 2 Common Toads share this spot."
    }
  },
  {
    "id": "base-2661-55",
    "code": "146",
    "expansion": "base",
    "kind": "topBottom",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/base/dk2661-55-146.webp",
    "top": {
      "name": "Red Squirrel",
      "symbol": "Beech",
      "cost": 0,
      "tags": [
        "Paw"
      ],
      "effect": null,
      "bonus": null,
      "scoreText": "5 pts if on an Oak."
    },
    "bottom": {
      "name": "Fire Salamander",
      "symbol": "Linden",
      "cost": 1,
      "tags": [
        "Amphibian"
      ],
      "effect": null,
      "bonus": "Play 1 card with Paw for free.",
      "scoreText": "5/15/25 pts for 1/2/3+ Fire Salamanders."
    }
  },
  {
    "id": "base-2661-56",
    "code": "139",
    "expansion": "base",
    "kind": "topBottom",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/base/dk2661-56-139.webp",
    "top": {
      "name": "Peacock Butterfly",
      "symbol": "Oak",
      "cost": 0,
      "tags": [
        "Insect",
        "Butterfly"
      ],
      "effect": null,
      "bonus": null,
      "scoreText": "Butterfly set: 0/3/6/12/20/35/55 pts."
    },
    "bottom": {
      "name": "Chanterelle",
      "symbol": "Silver Fir",
      "cost": 2,
      "tags": [
        "Mushroom"
      ],
      "effect": "Whenever you play a Tree: draw 1 card.",
      "bonus": null,
      "scoreText": "0 pts."
    }
  },
  {
    "id": "base-2661-57",
    "code": "132",
    "expansion": "base",
    "kind": "topBottom",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/base/dk2661-57-132.webp",
    "top": {
      "name": "Bullfinch",
      "symbol": "Douglas Fir",
      "cost": 1,
      "tags": [
        "Bird"
      ],
      "effect": null,
      "bonus": null,
      "scoreText": "2 pts per Insect."
    },
    "bottom": {
      "name": "Hedgehog",
      "symbol": "Beech",
      "cost": 1,
      "tags": [
        "Paw"
      ],
      "effect": null,
      "bonus": "Draw 1 card.",
      "scoreText": "2 pts per Butterfly."
    }
  },
  {
    "id": "base_boar-20-2",
    "code": "084",
    "expansion": "base",
    "kind": "leftRight",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/base/dk20-02-084.webp",
    "left": {
      "name": "Wild Boar",
      "symbol": "Birch",
      "cost": 2,
      "tags": [
        "Hoof"
      ],
      "effect": null,
      "bonus": null,
      "scoreText": "10 pts if at least 1 Squeaker."
    },
    "right": {
      "name": "Beech Marten",
      "symbol": "Oak",
      "cost": 1,
      "tags": [
        "Paw"
      ],
      "effect": "Draw 1 card.",
      "bonus": null,
      "scoreText": "5 pts per fully occupied tree/shrub."
    }
  },
  {
    "id": "base_boar-20-4",
    "code": "078",
    "expansion": "base",
    "kind": "leftRight",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/base/dk20-04-078.webp",
    "left": {
      "name": "Barbastelle Bat",
      "symbol": "Horse Chestnut",
      "cost": 1,
      "tags": [
        "Bat"
      ],
      "effect": null,
      "bonus": null,
      "scoreText": "5 pts if \u22653 different Bat species."
    },
    "right": {
      "name": "Wild Boar",
      "symbol": "Oak",
      "cost": 2,
      "tags": [
        "Hoof"
      ],
      "effect": null,
      "bonus": null,
      "scoreText": "10 pts if at least 1 Squeaker."
    }
  },
  {
    "id": "base_boar-20-24",
    "code": "074",
    "expansion": "base",
    "kind": "leftRight",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/base/dk20-24-074.webp",
    "left": {
      "name": "Wild Boar",
      "symbol": "Sycamore",
      "cost": 2,
      "tags": [
        "Hoof"
      ],
      "effect": null,
      "bonus": null,
      "scoreText": "10 pts if at least 1 Squeaker."
    },
    "right": {
      "name": "European Hare",
      "symbol": "Silver Fir",
      "cost": 0,
      "tags": [
        "Paw"
      ],
      "effect": "Any number of European Hares may share this spot.",
      "bonus": null,
      "scoreText": "1 pt per Hare."
    }
  },
  {
    "id": "base_boar-20-30",
    "code": "087",
    "expansion": "base",
    "kind": "leftRight",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/base/dk20-30-087.webp",
    "left": {
      "name": "Wild Boar",
      "symbol": "Sycamore",
      "cost": 2,
      "tags": [
        "Hoof"
      ],
      "effect": null,
      "bonus": null,
      "scoreText": "10 pts if at least 1 Squeaker."
    },
    "right": {
      "name": "Roe Deer",
      "symbol": "Horse Chestnut",
      "cost": 2,
      "tags": [
        "Hoof",
        "Deer"
      ],
      "effect": null,
      "bonus": "Draw 1 card.",
      "scoreText": "3 pts per matching tree symbol."
    }
  },
  {
    "id": "base_boar-20-32",
    "code": "088",
    "expansion": "base",
    "kind": "leftRight",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/base/dk20-32-088.webp",
    "left": {
      "name": "Fallow Deer",
      "symbol": "Linden",
      "cost": 2,
      "tags": [
        "Hoof",
        "Deer"
      ],
      "effect": null,
      "bonus": "Draw 2 cards.",
      "scoreText": "3 pts per Hoofed."
    },
    "right": {
      "name": "Wild Boar",
      "symbol": "Douglas Fir",
      "cost": 2,
      "tags": [
        "Hoof"
      ],
      "effect": null,
      "bonus": null,
      "scoreText": "10 pts if at least 1 Squeaker."
    }
  },
  {
    "id": "base_linden-12-4",
    "code": "Linden",
    "expansion": "base",
    "kind": "tree",
    "count": 9,
    "image": "/assets/forest-shuffle/cards/base/dk12-04-linden.webp",
    "name": "Linden",
    "symbol": "Linden",
    "cost": 1,
    "tags": [
      "Tree"
    ],
    "effect": null,
    "bonus": null,
    "scoreText": "1 pt, or 3 pts if no other forest has more Lindens."
  },
  {
    "id": "base_wolf-20-10",
    "code": "098",
    "expansion": "base",
    "kind": "leftRight",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/base/dk20-10-098.webp",
    "left": {
      "name": "Wolf",
      "symbol": "Douglas Fir",
      "cost": 3,
      "tags": [
        "Paw"
      ],
      "effect": "Draw 1 card per Deer.",
      "bonus": "Extra turn.",
      "scoreText": "5 pts per Deer."
    },
    "right": {
      "name": "Gnat",
      "symbol": "Horse Chestnut",
      "cost": 0,
      "tags": [
        "Insect"
      ],
      "effect": "Play any number of Bats for free.",
      "bonus": null,
      "scoreText": "1 pt per Bat."
    }
  },
  {
    "id": "base_wolf-20-20",
    "code": "100",
    "expansion": "base",
    "kind": "leftRight",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/base/dk20-20-100.webp",
    "left": {
      "name": "Bechstein's Bat",
      "symbol": "Oak",
      "cost": 1,
      "tags": [
        "Tree"
      ],
      "effect": null,
      "bonus": null,
      "scoreText": "5 pts if \u22653 different Bat species."
    },
    "right": {
      "name": "Wolf",
      "symbol": "Silver Fir",
      "cost": 3,
      "tags": [
        "Paw"
      ],
      "effect": "Draw 1 card per Deer.",
      "bonus": "Extra turn.",
      "scoreText": "5 pts per Deer."
    }
  },
  {
    "id": "base_wolf-20-31",
    "code": "094",
    "expansion": "base",
    "kind": "leftRight",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/base/dk20-31-094.webp",
    "left": {
      "name": "Red Fox",
      "symbol": "Linden",
      "cost": 2,
      "tags": [
        "Paw"
      ],
      "effect": "Draw 1 card per European Hare.",
      "bonus": null,
      "scoreText": "2 pts per Hare."
    },
    "right": {
      "name": "Wolf",
      "symbol": "Silver Fir",
      "cost": 3,
      "tags": [
        "Paw"
      ],
      "effect": "Draw 1 card per Deer.",
      "bonus": "Extra turn.",
      "scoreText": "5 pts per Deer."
    }
  },
  {
    "id": "base_wolf-20-42",
    "code": "104",
    "expansion": "base",
    "kind": "leftRight",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/base/dk20-42-104.webp",
    "left": {
      "name": "Wolf",
      "symbol": "Sycamore",
      "cost": 3,
      "tags": [
        "Paw"
      ],
      "effect": "Draw 1 card per Deer.",
      "bonus": "Extra turn.",
      "scoreText": "5 pts per Deer."
    },
    "right": {
      "name": "Greater Horseshoe Bat",
      "symbol": "Linden",
      "cost": 1,
      "tags": [
        "Bat"
      ],
      "effect": null,
      "bonus": null,
      "scoreText": "5 pts if \u22653 different Bat species."
    }
  },
  {
    "id": "woodland-19-0",
    "code": "B01",
    "expansion": "woodland",
    "kind": "shrub",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/woodland/dk19-00-b01.webp",
    "name": "Elderberry",
    "symbol": "Linden",
    "cost": 2,
    "tags": [
      "Woodland",
      "Shrub"
    ],
    "effect": "Whenever you play a Woodland card: draw 1 card.",
    "bonus": null,
    "scoreText": "0 pts (hosts 1 top, 1 bottom, 1 left, 1 right)."
  },
  {
    "id": "woodland-19-1",
    "code": "B02",
    "expansion": "woodland",
    "kind": "shrub",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/woodland/dk19-01-b02.webp",
    "name": "Elderberry",
    "symbol": "Sycamore",
    "cost": 2,
    "tags": [
      "Woodland",
      "Shrub"
    ],
    "effect": "Whenever you play a Woodland card: draw 1 card.",
    "bonus": null,
    "scoreText": "0 pts (hosts 1 top, 1 bottom, 1 left, 1 right)."
  },
  {
    "id": "woodland-19-2",
    "code": "B03",
    "expansion": "woodland",
    "kind": "shrub",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/woodland/dk19-02-b03.webp",
    "name": "Elderberry",
    "symbol": "Birch",
    "cost": 2,
    "tags": [
      "Woodland",
      "Shrub"
    ],
    "effect": "Whenever you play a Woodland card: draw 1 card.",
    "bonus": null,
    "scoreText": "0 pts (hosts 1 top, 1 bottom, 1 left, 1 right)."
  },
  {
    "id": "woodland-19-3",
    "code": "B04",
    "expansion": "woodland",
    "kind": "shrub",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/woodland/dk19-03-b04.webp",
    "name": "Elderberry",
    "symbol": "Oak",
    "cost": 2,
    "tags": [
      "Woodland",
      "Shrub"
    ],
    "effect": "Whenever you play a Woodland card: draw 1 card.",
    "bonus": null,
    "scoreText": "0 pts (hosts 1 top, 1 bottom, 1 left, 1 right)."
  },
  {
    "id": "woodland-19-4",
    "code": "B05",
    "expansion": "woodland",
    "kind": "shrub",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/woodland/dk19-04-b05.webp",
    "name": "Common Hazel",
    "symbol": "Horse Chestnut",
    "cost": 2,
    "tags": [
      "Woodland",
      "Shrub"
    ],
    "effect": "Whenever you play a Bat card: draw 1 card.",
    "bonus": null,
    "scoreText": "0 pts (hosts 1 top, 1 bottom, 1 left, 1 right)."
  },
  {
    "id": "woodland-19-5",
    "code": "B06",
    "expansion": "woodland",
    "kind": "shrub",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/woodland/dk19-05-b06.webp",
    "name": "Common Hazel",
    "symbol": "Oak",
    "cost": 2,
    "tags": [
      "Woodland",
      "Shrub"
    ],
    "effect": "Whenever you play a Bat card: draw 1 card.",
    "bonus": null,
    "scoreText": "0 pts (hosts 1 top, 1 bottom, 1 left, 1 right)."
  },
  {
    "id": "woodland-19-6",
    "code": "B07",
    "expansion": "woodland",
    "kind": "shrub",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/woodland/dk19-06-b07.webp",
    "name": "Common Hazel",
    "symbol": "Beech",
    "cost": 2,
    "tags": [
      "Woodland",
      "Shrub"
    ],
    "effect": "Whenever you play a Bat card: draw 1 card.",
    "bonus": null,
    "scoreText": "0 pts (hosts 1 top, 1 bottom, 1 left, 1 right)."
  },
  {
    "id": "woodland-19-7",
    "code": "B08",
    "expansion": "woodland",
    "kind": "shrub",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/woodland/dk19-07-b08.webp",
    "name": "Common Hazel",
    "symbol": "Birch",
    "cost": 2,
    "tags": [
      "Woodland",
      "Shrub"
    ],
    "effect": "Whenever you play a Bat card: draw 1 card.",
    "bonus": null,
    "scoreText": "0 pts (hosts 1 top, 1 bottom, 1 left, 1 right)."
  },
  {
    "id": "woodland-19-8",
    "code": "B09",
    "expansion": "woodland",
    "kind": "shrub",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/woodland/dk19-08-b09.webp",
    "name": "Blackthorn",
    "symbol": "Douglas Fir",
    "cost": 2,
    "tags": [
      "Woodland",
      "Shrub"
    ],
    "effect": "Whenever you play a Butterfly card: draw 1 card.",
    "bonus": null,
    "scoreText": "0 pts (hosts 1 top, 1 bottom, 1 left, 1 right)."
  },
  {
    "id": "woodland-19-9",
    "code": "B10",
    "expansion": "woodland",
    "kind": "shrub",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/woodland/dk19-09-b10.webp",
    "name": "Blackthorn",
    "symbol": "Birch",
    "cost": 2,
    "tags": [
      "Woodland",
      "Shrub"
    ],
    "effect": "Whenever you play a Butterfly card: draw 1 card.",
    "bonus": null,
    "scoreText": "0 pts (hosts 1 top, 1 bottom, 1 left, 1 right)."
  },
  {
    "id": "woodland-19-10",
    "code": "B11",
    "expansion": "woodland",
    "kind": "shrub",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/woodland/dk19-10-b11.webp",
    "name": "Blackthorn",
    "symbol": "Silver Fir",
    "cost": 2,
    "tags": [
      "Woodland",
      "Shrub"
    ],
    "effect": "Whenever you play a Butterfly card: draw 1 card.",
    "bonus": null,
    "scoreText": "0 pts (hosts 1 top, 1 bottom, 1 left, 1 right)."
  },
  {
    "id": "woodland-19-11",
    "code": "B12",
    "expansion": "woodland",
    "kind": "shrub",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/woodland/dk19-11-b12.webp",
    "name": "Blackthorn",
    "symbol": "Sycamore",
    "cost": 2,
    "tags": [
      "Woodland",
      "Shrub"
    ],
    "effect": "Whenever you play a Butterfly card: draw 1 card.",
    "bonus": null,
    "scoreText": "0 pts (hosts 1 top, 1 bottom, 1 left, 1 right)."
  },
  {
    "id": "woodland-19-12",
    "code": "B13",
    "expansion": "woodland",
    "kind": "topBottom",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/woodland/dk19-12-b13.webp",
    "top": {
      "name": "Map Butterfly",
      "symbol": "Linden",
      "cost": 0,
      "tags": [
        "Woodland",
        "Insect",
        "Butterfly"
      ],
      "effect": null,
      "bonus": null,
      "scoreText": "Butterfly set: 0/3/6/12/20/35/55 pts."
    },
    "bottom": {
      "name": "Digitalis",
      "symbol": "Douglas Fir",
      "cost": 0,
      "tags": [
        "Woodland",
        "Plant"
      ],
      "effect": null,
      "bonus": null,
      "scoreText": "1/3/6/10/15 pts for 1\u20135+ different Plants."
    }
  },
  {
    "id": "woodland-19-13",
    "code": "B14",
    "expansion": "woodland",
    "kind": "topBottom",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/woodland/dk19-13-b14.webp",
    "top": {
      "name": "Map Butterfly",
      "symbol": "Sycamore",
      "cost": 0,
      "tags": [
        "Woodland",
        "Insect",
        "Butterfly"
      ],
      "effect": null,
      "bonus": null,
      "scoreText": "Butterfly set: 0/3/6/12/20/35/55 pts."
    },
    "bottom": {
      "name": "Stinging Nettle",
      "symbol": "Birch",
      "cost": 0,
      "tags": [
        "Woodland",
        "Plant"
      ],
      "effect": "Any number of Butterflies may share this tree.",
      "bonus": null,
      "scoreText": "2 pts per Butterfly."
    }
  },
  {
    "id": "woodland-19-14",
    "code": "B15",
    "expansion": "woodland",
    "kind": "topBottom",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/woodland/dk19-14-b15.webp",
    "top": {
      "name": "Map Butterfly",
      "symbol": "Oak",
      "cost": 0,
      "tags": [
        "Woodland",
        "Insect",
        "Butterfly"
      ],
      "effect": null,
      "bonus": null,
      "scoreText": "Butterfly set: 0/3/6/12/20/35/55 pts."
    },
    "bottom": {
      "name": "Great Green Bush-Cricket",
      "symbol": "Silver Fir",
      "cost": 1,
      "tags": [
        "Woodland",
        "Insect"
      ],
      "effect": null,
      "bonus": null,
      "scoreText": "1 pt per Insect."
    }
  },
  {
    "id": "woodland-19-15",
    "code": "B16",
    "expansion": "woodland",
    "kind": "topBottom",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/woodland/dk19-15-b16.webp",
    "top": {
      "name": "Map Butterfly",
      "symbol": "Silver Fir",
      "cost": 0,
      "tags": [
        "Woodland",
        "Insect",
        "Butterfly"
      ],
      "effect": null,
      "bonus": null,
      "scoreText": "Butterfly set: 0/3/6/12/20/35/55 pts."
    },
    "bottom": {
      "name": "Water Vole",
      "symbol": "Sycamore",
      "cost": 2,
      "tags": [
        "Woodland",
        "Paw"
      ],
      "effect": "Play any number of hand cards as saplings.",
      "bonus": "Extra turn.",
      "scoreText": "0 pts."
    }
  },
  {
    "id": "woodland-19-16",
    "code": "B17",
    "expansion": "woodland",
    "kind": "topBottom",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/woodland/dk19-16-b17.webp",
    "top": {
      "name": "Eurasian Magpie",
      "symbol": "Beech",
      "cost": 1,
      "tags": [
        "Woodland",
        "Bird"
      ],
      "effect": "Take 1 from Clearing; put 2 from Clearing in cave.",
      "bonus": null,
      "scoreText": "3 pts."
    },
    "bottom": {
      "name": "Digitalis",
      "symbol": "Birch",
      "cost": 0,
      "tags": [
        "Woodland",
        "Plant"
      ],
      "effect": null,
      "bonus": null,
      "scoreText": "1/3/6/10/15 pts for 1\u20135+ different Plants."
    }
  },
  {
    "id": "woodland-19-17",
    "code": "B18",
    "expansion": "woodland",
    "kind": "topBottom",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/woodland/dk19-17-b18.webp",
    "top": {
      "name": "Eurasian Magpie",
      "symbol": "Silver Fir",
      "cost": 1,
      "tags": [
        "Woodland",
        "Bird"
      ],
      "effect": "Take 1 from Clearing; put 2 from Clearing in cave.",
      "bonus": null,
      "scoreText": "3 pts."
    },
    "bottom": {
      "name": "Stinging Nettle",
      "symbol": "Horse Chestnut",
      "cost": 0,
      "tags": [
        "Woodland",
        "Plant"
      ],
      "effect": "Any number of Butterflies may share this tree.",
      "bonus": null,
      "scoreText": "2 pts per Butterfly."
    }
  },
  {
    "id": "woodland-19-18",
    "code": "B19",
    "expansion": "woodland",
    "kind": "topBottom",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/woodland/dk19-18-b19.webp",
    "top": {
      "name": "Eurasian Magpie",
      "symbol": "Birch",
      "cost": 1,
      "tags": [
        "Woodland",
        "Bird"
      ],
      "effect": "Take 1 from Clearing; put 2 from Clearing in cave.",
      "bonus": null,
      "scoreText": "3 pts."
    },
    "bottom": {
      "name": "Great Green Bush-Cricket",
      "symbol": "Beech",
      "cost": 1,
      "tags": [
        "Woodland",
        "Insect"
      ],
      "effect": null,
      "bonus": null,
      "scoreText": "1 pt per Insect."
    }
  },
  {
    "id": "woodland-19-19",
    "code": "B20",
    "expansion": "woodland",
    "kind": "topBottom",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/woodland/dk19-19-b20.webp",
    "top": {
      "name": "Nightingale",
      "symbol": "Beech",
      "cost": 1,
      "tags": [
        "Woodland",
        "Bird"
      ],
      "effect": null,
      "bonus": "Extra turn.",
      "scoreText": "5 pts if on a Shrub."
    },
    "bottom": {
      "name": "Digitalis",
      "symbol": "Sycamore",
      "cost": 0,
      "tags": [
        "Woodland",
        "Plant"
      ],
      "effect": null,
      "bonus": null,
      "scoreText": "1/3/6/10/15 pts for 1\u20135+ different Plants."
    }
  },
  {
    "id": "woodland-19-20",
    "code": "B21",
    "expansion": "woodland",
    "kind": "topBottom",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/woodland/dk19-20-b21.webp",
    "top": {
      "name": "Nightingale",
      "symbol": "Oak",
      "cost": 1,
      "tags": [
        "Woodland",
        "Bird"
      ],
      "effect": null,
      "bonus": "Extra turn.",
      "scoreText": "5 pts if on a Shrub."
    },
    "bottom": {
      "name": "Stinging Nettle",
      "symbol": "Sycamore",
      "cost": 0,
      "tags": [
        "Woodland",
        "Plant"
      ],
      "effect": "Any number of Butterflies may share this tree.",
      "bonus": null,
      "scoreText": "2 pts per Butterfly."
    }
  },
  {
    "id": "woodland-19-21",
    "code": "B22",
    "expansion": "woodland",
    "kind": "topBottom",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/woodland/dk19-21-b22.webp",
    "top": {
      "name": "Nightingale",
      "symbol": "Horse Chestnut",
      "cost": 1,
      "tags": [
        "Woodland",
        "Bird"
      ],
      "effect": null,
      "bonus": "Extra turn.",
      "scoreText": "5 pts if on a Shrub."
    },
    "bottom": {
      "name": "Water Vole",
      "symbol": "Beech",
      "cost": 2,
      "tags": [
        "Woodland",
        "Paw"
      ],
      "effect": "Play any number of hand cards as saplings.",
      "bonus": "Extra turn.",
      "scoreText": "0 pts."
    }
  },
  {
    "id": "woodland-19-22",
    "code": "B23",
    "expansion": "woodland",
    "kind": "topBottom",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/woodland/dk19-22-b23.webp",
    "top": {
      "name": "Barn Owl",
      "symbol": "Birch",
      "cost": 2,
      "tags": [
        "Woodland",
        "Bird"
      ],
      "effect": null,
      "bonus": "Extra turn.",
      "scoreText": "3 pts per Bat."
    },
    "bottom": {
      "name": "Digitalis",
      "symbol": "Oak",
      "cost": 0,
      "tags": [
        "Woodland",
        "Plant"
      ],
      "effect": null,
      "bonus": null,
      "scoreText": "1/3/6/10/15 pts for 1\u20135+ different Plants."
    }
  },
  {
    "id": "woodland-19-23",
    "code": "B24",
    "expansion": "woodland",
    "kind": "topBottom",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/woodland/dk19-23-b24.webp",
    "top": {
      "name": "Barn Owl",
      "symbol": "Sycamore",
      "cost": 2,
      "tags": [
        "Woodland",
        "Bird"
      ],
      "effect": null,
      "bonus": "Extra turn.",
      "scoreText": "3 pts per Bat."
    },
    "bottom": {
      "name": "Great Green Bush-Cricket",
      "symbol": "Oak",
      "cost": 1,
      "tags": [
        "Woodland",
        "Insect"
      ],
      "effect": null,
      "bonus": null,
      "scoreText": "1 pt per Insect."
    }
  },
  {
    "id": "woodland-19-24",
    "code": "B25",
    "expansion": "woodland",
    "kind": "leftRight",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/woodland/dk19-24-b25.webp",
    "left": {
      "name": "Wild Boar (\u2640)",
      "symbol": "Birch",
      "cost": 2,
      "tags": [
        "Woodland",
        "Hoof"
      ],
      "effect": "Remove all cards in Clearing from game.",
      "bonus": null,
      "scoreText": "10 pts per Squeaker."
    },
    "right": {
      "name": "Bee Swarm",
      "symbol": "Sycamore",
      "cost": 1,
      "tags": [
        "Woodland",
        "Insect"
      ],
      "effect": "Put all Shrub/Plant/Tree cards from Clearing in cave.",
      "bonus": null,
      "scoreText": "1 pt per Plant."
    }
  },
  {
    "id": "woodland-19-25",
    "code": "B26",
    "expansion": "woodland",
    "kind": "leftRight",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/woodland/dk19-25-b26.webp",
    "left": {
      "name": "European Bison",
      "symbol": "Oak",
      "cost": 3,
      "tags": [
        "Woodland",
        "Hoof"
      ],
      "effect": "Extra turn.",
      "bonus": null,
      "scoreText": "2 pts per Beech & Oak symbol."
    },
    "right": {
      "name": "Wild Boar (\u2640)",
      "symbol": "Sycamore",
      "cost": 2,
      "tags": [
        "Woodland",
        "Hoof"
      ],
      "effect": "Remove all cards in Clearing from game.",
      "bonus": null,
      "scoreText": "10 pts per Squeaker."
    }
  },
  {
    "id": "woodland-19-26",
    "code": "B27",
    "expansion": "woodland",
    "kind": "leftRight",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/woodland/dk19-26-b27.webp",
    "left": {
      "name": "Wild Boar (\u2640)",
      "symbol": "Silver Fir",
      "cost": 2,
      "tags": [
        "Woodland",
        "Hoof"
      ],
      "effect": "Remove all cards in Clearing from game.",
      "bonus": null,
      "scoreText": "10 pts per Squeaker."
    },
    "right": {
      "name": "European Wildcat",
      "symbol": "Horse Chestnut",
      "cost": 1,
      "tags": [
        "Woodland",
        "Paw"
      ],
      "effect": "Take 1 card from Clearing into hand.",
      "bonus": null,
      "scoreText": "1 pt per Woodland card."
    }
  },
  {
    "id": "woodland-19-27",
    "code": "B28",
    "expansion": "woodland",
    "kind": "leftRight",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/woodland/dk19-27-b28.webp",
    "left": {
      "name": "Common Pipistrelle",
      "symbol": "Linden",
      "cost": 1,
      "tags": [
        "Woodland",
        "Bat"
      ],
      "effect": null,
      "bonus": null,
      "scoreText": "5 pts if \u22653 different Bat species."
    },
    "right": {
      "name": "Squeaker (WL)",
      "symbol": "Silver Fir",
      "cost": 0,
      "tags": [
        "Woodland",
        "Hoof"
      ],
      "effect": null,
      "bonus": null,
      "scoreText": "1 pt."
    }
  },
  {
    "id": "woodland-19-28",
    "code": "B29",
    "expansion": "woodland",
    "kind": "leftRight",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/woodland/dk19-28-b29.webp",
    "left": {
      "name": "Squeaker (WL)",
      "symbol": "Horse Chestnut",
      "cost": 0,
      "tags": [
        "Woodland",
        "Hoof"
      ],
      "effect": null,
      "bonus": null,
      "scoreText": "1 pt."
    },
    "right": {
      "name": "Crane Fly",
      "symbol": "Beech",
      "cost": 1,
      "tags": [
        "Woodland",
        "Insect"
      ],
      "effect": "Take all Bats from Clearing into hand.",
      "bonus": null,
      "scoreText": "1 pt per Bat."
    }
  },
  {
    "id": "woodland-19-29",
    "code": "B30",
    "expansion": "woodland",
    "kind": "leftRight",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/woodland/dk19-29-b30.webp",
    "left": {
      "name": "European Polecat",
      "symbol": "Silver Fir",
      "cost": 2,
      "tags": [
        "Woodland",
        "Paw"
      ],
      "effect": null,
      "bonus": "Extra turn.",
      "scoreText": "10 pts if alone on a tree/shrub."
    },
    "right": {
      "name": "Squeaker (WL)",
      "symbol": "Douglas Fir",
      "cost": 0,
      "tags": [
        "Woodland",
        "Hoof"
      ],
      "effect": null,
      "bonus": null,
      "scoreText": "1 pt."
    }
  },
  {
    "id": "woodland-19-30",
    "code": "B31",
    "expansion": "woodland",
    "kind": "leftRight",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/woodland/dk19-30-b31.webp",
    "left": {
      "name": "Bee Swarm",
      "symbol": "Beech",
      "cost": 1,
      "tags": [
        "Woodland",
        "Insect"
      ],
      "effect": "Put all Shrub/Plant/Tree cards from Clearing in cave.",
      "bonus": null,
      "scoreText": "1 pt per Plant."
    },
    "right": {
      "name": "Common Pipistrelle",
      "symbol": "Sycamore",
      "cost": 1,
      "tags": [
        "Woodland",
        "Bat"
      ],
      "effect": null,
      "bonus": null,
      "scoreText": "5 pts if \u22653 different Bat species."
    }
  },
  {
    "id": "woodland-19-31",
    "code": "B32",
    "expansion": "woodland",
    "kind": "leftRight",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/woodland/dk19-31-b32.webp",
    "left": {
      "name": "European Wildcat",
      "symbol": "Oak",
      "cost": 1,
      "tags": [
        "Woodland",
        "Paw"
      ],
      "effect": "Take 1 card from Clearing into hand.",
      "bonus": null,
      "scoreText": "1 pt per Woodland card."
    },
    "right": {
      "name": "Bee Swarm",
      "symbol": "Birch",
      "cost": 1,
      "tags": [
        "Woodland",
        "Insect"
      ],
      "effect": "Put all Shrub/Plant/Tree cards from Clearing in cave.",
      "bonus": null,
      "scoreText": "1 pt per Plant."
    }
  },
  {
    "id": "woodland-19-32",
    "code": "B33",
    "expansion": "woodland",
    "kind": "leftRight",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/woodland/dk19-32-b33.webp",
    "left": {
      "name": "Common Pipistrelle",
      "symbol": "Birch",
      "cost": 1,
      "tags": [
        "Woodland",
        "Bat"
      ],
      "effect": null,
      "bonus": null,
      "scoreText": "5 pts if \u22653 different Bat species."
    },
    "right": {
      "name": "European Bison",
      "symbol": "Beech",
      "cost": 3,
      "tags": [
        "Woodland",
        "Hoof"
      ],
      "effect": "Extra turn.",
      "bonus": null,
      "scoreText": "2 pts per Beech & Oak symbol."
    }
  },
  {
    "id": "woodland-19-33",
    "code": "B34",
    "expansion": "woodland",
    "kind": "leftRight",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/woodland/dk19-33-b34.webp",
    "left": {
      "name": "European Bison",
      "symbol": "Beech",
      "cost": 3,
      "tags": [
        "Woodland",
        "Hoof"
      ],
      "effect": "Extra turn.",
      "bonus": null,
      "scoreText": "2 pts per Beech & Oak symbol."
    },
    "right": {
      "name": "European Polecat",
      "symbol": "Sycamore",
      "cost": 2,
      "tags": [
        "Woodland",
        "Paw"
      ],
      "effect": null,
      "bonus": "Extra turn.",
      "scoreText": "10 pts if alone on a tree/shrub."
    }
  },
  {
    "id": "woodland-19-34",
    "code": "B35",
    "expansion": "woodland",
    "kind": "leftRight",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/woodland/dk19-34-b35.webp",
    "left": {
      "name": "Crane Fly",
      "symbol": "Birch",
      "cost": 1,
      "tags": [
        "Woodland",
        "Insect"
      ],
      "effect": "Take all Bats from Clearing into hand.",
      "bonus": null,
      "scoreText": "1 pt per Bat."
    },
    "right": {
      "name": "European Polecat",
      "symbol": "Oak",
      "cost": 2,
      "tags": [
        "Woodland",
        "Paw"
      ],
      "effect": null,
      "bonus": "Extra turn.",
      "scoreText": "10 pts if alone on a tree/shrub."
    }
  },
  {
    "id": "woodland-19-35",
    "code": "B36",
    "expansion": "woodland",
    "kind": "leftRight",
    "count": 1,
    "image": "/assets/forest-shuffle/cards/woodland/dk19-35-b36.webp",
    "left": {
      "name": "European Wildcat",
      "symbol": "Sycamore",
      "cost": 1,
      "tags": [
        "Woodland",
        "Paw"
      ],
      "effect": "Take 1 card from Clearing into hand.",
      "bonus": null,
      "scoreText": "1 pt per Woodland card."
    },
    "right": {
      "name": "Crane Fly",
      "symbol": "Oak",
      "cost": 1,
      "tags": [
        "Woodland",
        "Insect"
      ],
      "effect": "Take all Bats from Clearing into hand.",
      "bonus": null,
      "scoreText": "1 pt per Bat."
    }
  }
];

export const FOREST_CARD_MAP: Record<string, ForestCardDef> = Object.fromEntries(
  FOREST_CARDS.map((c) => [c.id, c])
);
