import type { GameGuide } from '../../hub/tableCoach';
import { PR_ASSETS, ROLES } from './data';

/** The game in a minute, for whoever plays it for the first time. */
export const PUERTO_RICO_GUIDE: GameGuide = {
  name: 'Puerto Rico',
  cards: [
    { title: 'The most points win', text: 'You run an island. You get points for the barrels you ship and for the buildings you put up.', image: PR_ASSETS.cityHeader },
    { title: 'One picks, everybody acts', text: 'On your turn you pick one role card. Then everybody does what it says, one after another. You go first and get a small bonus.', image: ROLES.settler.imageUrl },
    { title: 'Nothing works without workers', text: 'A field or a building only works with a worker on it. The Mayor brings new workers, and you put yours where you want.', image: ROLES.mayor.imageUrl },
    { title: 'The harvest fills your barrels', text: 'The Craftsman brings the harvest. Corn needs only a field with a worker. Indigo, sugar, tobacco and coffee also need their own building with a worker in it.', image: ROLES.craftsman.imageUrl },
    { title: 'Sell barrels, or ship them', text: 'The Trader lets you sell one barrel for coins. The Captain lets you load ships: 1 point for each barrel. After that you keep one barrel, and the rest spoils.', image: PR_ASSETS.ships[6] },
    { title: 'Coins buy buildings', text: 'With the Builder everybody may buy one building. Buildings help you, and each one counts points at the end. The game ends when the workers, the points or the places in a city run out.', image: ROLES.builder.imageUrl },
  ],
};
