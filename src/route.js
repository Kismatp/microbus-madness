// The shape of the road. Everything lives at (s, d): s metres along the route,
// d metres right of the centre line. Nepal drives on the left, so d < 0 is our side.
export const LENGTH = 1300;
export const HALF = 7; // road half width
export const PATH = 2.8; // footpath width
export const STOP_HALF = 11; // a stop's painted box reaches this far each way

export const STOPS = [
  { s: 130, name: 'कलंकी', crowd: 7 },
  { s: 400, name: 'कालीमाटी', crowd: 12 },
  { s: 690, name: 'टेकु', crowd: 12 },
  { s: 980, name: 'त्रिपुरेश्वर', crowd: 10 },
];

export const centre = (s) => 14 * Math.sin(s / 100) + 5 * Math.sin(s / 43 + 1);
const slope = (s) => 0.14 * Math.cos(s / 100) + (5 / 43) * Math.cos(s / 43 + 1);
export const height = (s) => 3 * Math.sin(s / 130) + 1.2 * Math.sin(s / 51 + 2);
/** Rotation about Y that faces along the road. */
export const heading = (s) => -Math.atan(slope(s));
/** Rotation about X that follows the hill. */
export const pitch = (s) => Math.atan((3 / 130) * Math.cos(s / 130) + (1.2 / 51) * Math.cos(s / 51 + 2));

export function rng(seed) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return { next, range: (lo, hi) => lo + (hi - lo) * next(), pick: (list) => list[Math.floor(next() * list.length)] };
}
