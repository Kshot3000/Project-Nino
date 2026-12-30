import type { Building, Listing } from './types';
import { distance, pick, rng, twoStory } from './util';

/** Invented details for a sample listing. The same home always gets the same story. */
export interface Story { headline: string; text: string; features: string[]; openHouse: string }

const LIVING = ['A wide living room with a brick fireplace', 'Sun from two sides fills the living room', 'Oak floors run through the main level'];
const KITCHEN = ['The kitchen has an island with room for three stools, stone counters and a gas range', 'Cook at the range while friends sit at the island', 'Stone counters, a large island and cabinets to the ceiling make the kitchen the place to be'];
const OUTSIDE = ['The back yard has room for a table and a garden', 'Mature trees shade the yard in the afternoon', 'A level back yard sits off the kitchen'];
const EXTRA = ['Hardwood floors', 'Finished basement', 'Main-floor laundry', 'New windows', 'Walk-in closet', 'Patio', 'Updated baths', 'New furnace and AC', 'Mudroom', 'Fenced yard'];
const DAYS = ['Saturday, 11 am to 1 pm', 'Sunday, 12 to 2 pm', 'Sunday, 1 to 3 pm', 'Saturday, 1 to 3 pm'];

export function story(l: Listing, b: Building): Story {
  const r = rng(l.b * 97 + l.price), floors = twoStory(b) ? 'Two-story' : 'One-story', near = [...l.near].sort((x, y) => x[2] - y[2])[0];
  const pool = [...EXTRA], extras = Array.from({ length: 4 }, () => pool.splice(Math.floor(r() * pool.length), 1)[0]!);
  return {
    headline: `${floors} home with ${l.beds} bedrooms${b.g ? ' and an attached garage' : ''}`,
    text: `${pick(r, LIVING)}. ${pick(r, KITCHEN)}. ${pick(r, OUTSIDE)}${near ? `, and ${near[1]} is ${distance(near[2])} away` : ''}.`,
    features: ['Fireplace', 'Kitchen island', ...(b.g ? ['Attached garage'] : []), ...extras],
    openHouse: pick(r, DAYS),
  };
}

/** Monthly principal and interest on a fixed-rate loan. */
export function monthly(price: number, downPercent: number, rate: number, years: number): number {
  const loan = price * (1 - downPercent / 100), m = rate / 1200, n = years * 12;
  return m === 0 ? loan / n : (loan * m) / (1 - (1 + m) ** -n);
}
