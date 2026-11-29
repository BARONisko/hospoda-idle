// Vánoční event „Vánoční punč“ (Petr 29. 11. 2026): místo plošných +25 % sbírá hráč body ve VLASTNÍM výdělku.
// 1 bod = 1 sekunda jeho aktuálního výdělku (coins ÷ výdělek za sekundu), takže slabý i silný hráč jdou stejně rychle.
// Milníky po hodinách vlastního výdělku, za každý odměna. Koupené časoskoky se nepočítají (nejdou přes gain()).
// Čistá logika bez Phaseru.

export interface PunchState {
  /** klíč ročníku (offers.xmasKey: 'xmas2026') – nový ročník začíná od nuly */
  y: string;
  /** nasbírané sekundy vlastního výdělku */
  s: number;
  /** vyzvednuté milníky (index 0–6) */
  got: number[];
  /** už viděl úvodní nápis */
  seen?: boolean;
}

/** odměna milníku: 💎, hodiny výdělku, kosti (hodiny nočního výdělku; bez Kostnice coins) a trvalá výzdoba */
export type PunchRew = { gems?: number; coinsH?: number; bonesH?: number; decor?: true };
export const PUNCH: { h: number; rew: PunchRew }[] = [
  { h: 1, rew: { gems: 5 } },
  { h: 4, rew: { coinsH: 2 } },
  { h: 12, rew: { gems: 10 } },
  { h: 30, rew: { bonesH: 2, coinsH: 2 } },
  { h: 60, rew: { gems: 15, coinsH: 4 } },
  { h: 100, rew: { gems: 30 } },
  { h: 150, rew: { gems: 20, decor: true } },
];
export const PUNCH_MAX_H = PUNCH[PUNCH.length - 1].h;
/** jedno připsání nedá víc než tolik sekund (pojistka: výdělek za sekundu blízko nuly by dal nesmyslné body) */
export const PUNCH_GAIN_CAP_S = 12 * 3600;

/** stav pro tento ročník (jiný ročník = od nuly) */
export function punchSync(st: PunchState | undefined, year: string): PunchState {
  return st && st.y === year ? st : { y: year, s: 0, got: [] };
}
/** přičte výdělek: coins ÷ výdělek za sekundu = sekundy vlastního výdělku */
export function punchAdd(st: PunchState, coins: number, rate: number) {
  if (!(coins > 0) || !(rate > 0)) return;
  st.s = Math.min(PUNCH_MAX_H * 3600, st.s + Math.min(PUNCH_GAIN_CAP_S, coins / rate));
}
export const punchHours = (st: PunchState) => st.s / 3600;
/** kolik milníků je dosažených */
export const punchReached = (st: PunchState) => PUNCH.filter((m) => st.s >= m.h * 3600).length;
/** jde milník i vyzvednout? */
export const punchCan = (st: PunchState, i: number) => i >= 0 && i < PUNCH.length && st.s >= PUNCH[i].h * 3600 && !st.got.includes(i);
export const punchAny = (st: PunchState) => PUNCH.some((_, i) => punchCan(st, i));
/** vyzvednutí: vrátí odměnu (připsání dělá hra) nebo null */
export function punchClaim(st: PunchState, i: number): PunchRew | null {
  if (!punchCan(st, i)) return null;
  st.got.push(i);
  return PUNCH[i].rew;
}
/** další nedosažený milník (null = vše hotovo) a postup k němu 0–1 od předchozího */
export function punchNext(st: PunchState): { i: number; h: number; f: number } | null {
  const i = PUNCH.findIndex((m) => st.s < m.h * 3600);
  if (i < 0) return null;
  const a = i ? PUNCH[i - 1].h * 3600 : 0, b = PUNCH[i].h * 3600;
  return { i, h: PUNCH[i].h, f: Math.max(0, Math.min(1, (st.s - a) / (b - a))) };
}
