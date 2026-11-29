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
  /** kam až je čas eventu „vyčerpaný“ (ms): do kotlíku jde nejvýš tolik sekund, kolik od té chvíle skutečně uběhlo */
  t?: number;
  /** už viděl úvodní nápis */
  seen?: boolean;
}

/** odměna milníku: 💎, hodiny výdělku, kosti (hodiny nočního výdělku; bez Kostnice coins) a trvalá výzdoba */
export type PunchRew = { gems?: number; coinsH?: number; bonesH?: number; decor?: true };
// 10 milníků do 240 h. Posudek 29. 11.: se 150 h a počítáním všech coins to slabý hráč dopil za týden z 37 dní (offline 8 h,
// reklama ×2, VIP, truhla). Teď se počítá nejvýš skutečně uplynulý čas (viz punchAdd) → nejvýš 24 h punče za den:
// kdo přijde jednou denně (offline strop 8 h), dopije za ~30 dní, dvakrát denně za ~15, nejrychleji to jde za 10 dní.
export const PUNCH: { h: number; rew: PunchRew }[] = [
  { h: 1, rew: { gems: 5 } },
  { h: 4, rew: { coinsH: 4 } },
  { h: 10, rew: { gems: 10 } },
  { h: 20, rew: { bonesH: 2, coinsH: 4 } },
  { h: 40, rew: { gems: 10 } },
  { h: 70, rew: { coinsH: 8 } },
  { h: 105, rew: { gems: 15 } },
  { h: 145, rew: { bonesH: 4, coinsH: 8 } },
  { h: 190, rew: { gems: 30 } },
  { h: 240, rew: { gems: 50, decor: true } },
];
/** návštěvy (jen při hraní): koledník u výčepu přidá do kotlíku minuty, vzácný Krampus u stromku víc.
 *  Čísla: pasivně 1 h punče za hodinu; koledník 5 min zhruba každé 4 min (+1,25 h/h), Krampus 15 min zhruba jednou za 25 min
 *  (+0,6 h/h) → aktivní hraní jde asi 3× rychleji než čekání, ale 150 h se nedá „proťukat“ za večer. */
export const PUNCH_CAROL_S = 5 * 60, PUNCH_KRAMPUS_S = 15 * 60;
export const PUNCH_CAROL_STAY = 25, PUNCH_KRAMPUS_STAY = 12, PUNCH_KRAMPUS_P = 0.16;
/** po dopití punče návštěvy chodí dál a dávají minuty výdělku v coins */
export const PUNCH_CAROL_COIN_MIN = 10, PUNCH_KRAMPUS_COIN_MIN = 30;
/** za jak dlouho přijde další návštěva (s hraní) */
export const punchVisitIn = (rnd = Math.random()) => 150 + rnd * 120;
/** bonus z návštěvy: rovnou sekundy do kotlíku */
export function punchBonus(st: PunchState, secs: number) {
  if (secs > 0) st.s = Math.min(PUNCH_MAX_H * 3600, st.s + secs);
}
/** každý vyzvednutý milník přidá tolik k výdělku do konce Vánoc (10 milníků = +25 %, tolik dávaly Vánoce dřív všem hned).
 *  Petr 29. 11.: slabší hráč nemá proti dřívějším +25 % tratit – bonus si teď postupně „vypije“. Kotlík to neurychlí
 *  (body = coins ÷ výdělek za sekundu). */
export const PUNCH_STEP = 0.025;
export const punchPct = (st?: PunchState) => PUNCH_STEP * (st?.got.length ?? 0);
export const PUNCH_MAX_H = PUNCH[PUNCH.length - 1].h;
/** nejvýš tolik sekund nevyčerpaného času se drží v zásobě (dlouhá nepřítomnost, přetočené hodiny) */
export const PUNCH_GAIN_CAP_S = 24 * 3600;

/** stav pro tento ročník (jiný ročník = od nuly) */
export function punchSync(st: PunchState | undefined, year: string): PunchState {
  return st && st.y === year ? st : { y: year, s: 0, got: [] };
}
/** přičte výdělek: coins ÷ výdělek za sekundu = sekundy vlastního výdělku, nejvýš ale tolik, kolik skutečně uběhlo času
 *  od posledního připsání (offline výdělek se tak počítá, jednorázové „hodiny výdělku“ z VIP, truhly nebo reklamy ×2 jen
 *  do výše času, který hráč opravdu strávil nebo byl pryč; násobky ani ruční stanice vyšších hospod event neurychlí) */
export function punchAdd(st: PunchState, coins: number, rate: number, now = Date.now()) {
  if (!(coins > 0) || !(rate > 0)) return;
  if (st.t === undefined || st.t > now) st.t = now - 60_000;
  st.t = Math.max(st.t, now - PUNCH_GAIN_CAP_S * 1000);
  const add = Math.min(coins / rate, (now - st.t) / 1000);
  if (!(add > 0)) return;
  st.t += add * 1000;
  st.s = Math.min(PUNCH_MAX_H * 3600, st.s + add);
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
