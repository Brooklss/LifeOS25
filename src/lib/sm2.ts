import { addDays } from 'date-fns';
import { dstr } from './utils';
import type { Card } from './types';

export type Grade = 0 | 3 | 4 | 5; // again, hard, good, easy

/** SuperMemo-2 spaced repetition. */
export function review(card: Card, grade: Grade): Partial<Card> {
  let { ease, interval, reps, lapses } = card;
  if (grade < 3) {
    reps = 0;
    interval = 1;
    lapses += 1;
  } else {
    reps += 1;
    if (reps === 1) interval = 1;
    else if (reps === 2) interval = grade === 5 ? 4 : 3;
    else interval = Math.round(interval * ease * (grade === 3 ? 0.8 : grade === 5 ? 1.3 : 1));
  }
  ease = Math.max(1.3, ease + (0.1 - (5 - grade) * (0.08 + (5 - grade) * 0.02)));
  return { ease, interval, reps, lapses, due: dstr(addDays(new Date(), grade < 3 ? 0 : interval)) };
}

export const previewInterval = (card: Card, grade: Grade) => {
  const r = review(card, grade);
  const i = grade < 3 ? 0 : r.interval!;
  return i === 0 ? '<10m' : i < 30 ? `${i}d` : i < 365 ? `${Math.round(i / 30)}mo` : `${(i / 365).toFixed(1)}y`;
};
