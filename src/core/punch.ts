// Vánoční event „Vánoční punč“ (Petr 29. 11. 2026): místo plošných +25 % sbírá hráč body ve VLASTNÍM výdělku.
// 1 bod = 1 sekunda jeho aktuálního výdělku (coins ÷ výdělek za sekundu), takže slabý i silný hráč jdou stejně rychle.
// Milníky po hodinách vlastního výdělku, za každý odměna. Koupené časoskoky se nepočítají (nejdou přes gain()).
// Čistá logika bez Phaseru.

export interface PunchState {
  /** klíč ročníku (offers.xmasKey: 'xmas2026') – nový ročník začíná od nuly */
  y: string;
  /** nasbírané sekundy vlastního výdělku */
  s: number;
  /** vyzvednuté milníky (index 0–9) */
  got: number[];
  /** chycení koledníci a Krampusové (jen pro přehled) */
  car?: number;
  kr?: number;
  /** už viděl úvodní nápis */
  seen?: boolean;
}

/** odměna milníku: 💎, hodiny výdělku, kosti (hodiny nočního výdělku; bez Kostnice coins) a trvalá výzdoba */
export type PunchRew = { gems?: number; coinsH?: number; bonesH?: number; decor?: true };
// 10 milníků (dřív 7: po prvních dvou dnech se týden nic nedělo) – odměna zhruba každé 2–4 dny, celkem 100 💎
export const PUNCH: { h: number; rew: PunchRew }[] = [
  { h: 1, rew: { gems: 5 } },
  { h: 3, rew: { coinsH: 2 } },
  { h: 8, rew: { gems: 5 } },
  { h: 16, rew: { bonesH: 2, coinsH: 2 } },
  { h: 28, rew: { gems: 10 } },
  { h: 45, rew: { coinsH: 4 } },
  { h: 65, rew: { gems: 15 } },
  { h: 90, rew: { bonesH: 4, coinsH: 4 } },
  { h: 120, rew: { gems: 25 } },
  { h: 150, rew: { gems: 40, decor: true } },
];
/** návštěvy (jen při hraní): koledník u výčepu přidá do kotlíku minuty, vzácný Krampus u stromku víc.
 *  Čísla: pasivně 1 h punče za hodinu; koledník 5 min zhruba každé 4 min (+1,25 h/h), Krampus 15 min zhruba jednou za 25 min
 *  (+0,6 h/h) → aktivní hraní jde asi 3× rychleji než čekání, ale 150 h se nedá „proťukat“ za večer. */
export const PUNCH_CAROL_S = 5 * 60, PUNCH_KRAMPUS_S = 15 * 60;
export const PUNCH_CAROL_STAY = 25, PUNCH_KRAMPUS_STAY = 8, PUNCH_KRAMPUS_P = 0.16;
/** za jak dlouho přijde další návštěva (s hraní) */
export const punchVisitIn = (rnd = Math.random()) => 150 + rnd * 120;
/** bonus z návštěvy: rovnou sekundy do kotlíku */
export function punchBonus(st: PunchState, secs: number) {
  if (secs > 0) st.s = Math.min(PUNCH_MAX_H * 3600, st.s + secs);
}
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
