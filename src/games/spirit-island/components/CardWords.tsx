import { cardWords } from '../cardWords';

/** Explains the words in a text that a first-time player cannot know. */
export function CardWords({ text, most }: { text: string; most?: number }) {
  const words = cardWords(text, most);
  return words.length > 0 && <dl className="si-card-words">{words.map(({ word, meaning }) => <div key={word}><dt>{word}:</dt> <dd>{meaning}</dd></div>)}</dl>;
}
