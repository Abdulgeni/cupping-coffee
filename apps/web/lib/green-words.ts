import {
  COLORS,
  type Green,
  MOST_CATEGORY_2,
  moistureProblem,
  type Reason,
  SCREENS,
  type Screen,
  type Verdict,
} from '@addis/contracts';
import { plural } from './words';

export const verdictTitle = ({ reasons }: Verdict) =>
  reasons.length === 0 ? 'Within the SCA limits' : 'Over the SCA limits';

export function sayReason(reason: Reason, verdict: Verdict, green: Pick<Green, 'color'>): string {
  switch (reason) {
    case 'category1':
      return `${plural(verdict.category1, 'full defect')} of category 1. Not one is allowed.`;
    case 'category2':
      return `${plural(verdict.category2, 'full defect')} of category 2. At most ${MOST_CATEGORY_2} are allowed.`;
    case 'color':
      return `The color is ${colorName(green.color).toLowerCase()}. It has to be blue-green, bluish-green or green.`;
    case 'odor':
      return 'The beans smell of something other than coffee.';
    case 'waterActivity':
      return 'The water activity has to be below 0.70.';
  }
}

export const colorName = (color: Green['color']) =>
  COLORS.find(({ id }) => id === color)?.name ?? '';

export const sayMoisture = (moisture: number | null) =>
  ({
    wet: 'Above 12.5% the beans are too wet for export, and mold can grow.',
    dry: 'Below 8% the beans are too dry for export.',
    none: '',
  })[moistureProblem(moisture) ?? 'none'];

export const screenName = (screen: Screen) =>
  screen === 'below' ? `Through ${SCREENS.at(-2)}` : `Screen ${screen}`;

export const saySize = (screen: Screen | null) =>
  screen === null ? 'Mixed sizes' : `Screen ${screen} and larger`;
