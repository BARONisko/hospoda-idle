// Tituly hostinského (Petr 29. 11. 2026): malý profil – titul si hráč vybere z těch, které získal za věci, co ve hře už jsou
// (hygieny, Liga, Sbírka, Vánoční punč, Santa). Je vidět v profilu (okno Hostinský) a v Lize; soupeři v Lize mají tituly taky.
// Čistá logika bez Phaseru.
import { t } from '../i18n';

/** čísla, podle kterých se tituly získávají */
export interface TitleCtx {
  hyg: number;
  /** vyhraný týden v Lize (kdykoli) */
  leagueWin: boolean;
  /** hosté ve Sbírce / všech */
  seen: number;
  guests: number;
  /** dopitý Vánoční punč 2026 */
  punch: boolean;
  /** chycení Krampusové */
  krampus: number;
  /** ťuknutý Santa 2026 */
  santa: boolean;
}
export interface TitleDef {
  id: string;
  icon: string;
  name: () => string;
  /** jak se získá */
  how: () => string;
  /** postup [mám, potřebuju] */
  prog: (c: TitleCtx) => [number, number];
  /** jen v daném čase (sezónní) – po něm už nejde získat */
  limited?: boolean;
}
export const KRAMPUS_GOAL = 5;
export const TITLES: TitleDef[] = [
  { id: 'hyg10', icon: '🧼', name: () => t('Čistotný hostinský'), how: () => t('{n}. hygiena', { n: 10 }), prog: (c) => [c.hyg, 10] },
  { id: 'league', icon: '🏆', name: () => t('Vítěz ligy'), how: () => t('vyhraj týden v Lize'), prog: (c) => [c.leagueWin ? 1 : 0, 1] },
  { id: 'hyg50', icon: '🍺', name: () => t('Zasloužilý hostinský'), how: () => t('{n}. hygiena', { n: 50 }), prog: (c) => [c.hyg, 50] },
  { id: 'coll', icon: '📖', name: () => t('Sběratel hostů'), how: () => t('všichni hosté ve Sbírce'), prog: (c) => [c.seen, c.guests] },
  { id: 'hyg100', icon: '👑', name: () => t('Legenda pajzlu'), how: () => t('{n}. hygiena', { n: 100 }), prog: (c) => [c.hyg, 100] },
  { id: 'krampus', icon: '😈', name: () => t('Lovec Krampusů'), how: () => t('chyť {n} Krampusů', { n: KRAMPUS_GOAL }), prog: (c) => [c.krampus, KRAMPUS_GOAL], limited: true },
  { id: 'punch2026', icon: '🍷', name: () => t('Mistr punče 2026'), how: () => t('dopij Vánoční punč'), prog: (c) => [c.punch ? 1 : 0, 1], limited: true },
  { id: 'santa2026', icon: '🎅', name: () => t('Santův hostinský 2026'), how: () => t('potkej Santu 24. až 26. 12.'), prog: (c) => [c.santa ? 1 : 0, 1], limited: true },
];
export const titleDef = (id?: string) => TITLES.find((x) => x.id === id);
/** celý nápis titulu („🏆 Vítěz ligy“), prázdný = žádný */
export const titleText = (id?: string) => {
  const d = titleDef(id);
  return d ? `${d.icon} ${d.name()}` : '';
};
/** doplní nově získané tituly do seznamu (získaný titul už nezmizí); vrátí nově přidané */
export function titlesSync(own: string[], c: TitleCtx): string[] {
  const add = TITLES.filter((d) => !own.includes(d.id) && d.prog(c)[0] >= d.prog(c)[1] && d.prog(c)[1] > 0).map((d) => d.id);
  own.push(...add);
  return add;
}
/** titul soupeře v Lize (stejný celý týden; vyšší liga = častěji a lepší titul; sezónní nemá) */
export function rivalTitle(week: number | string, tier: number): string {
  let h = 2166136261;
  for (const ch of `${week}|${tier}|titul`) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  const pool = ['', 'hyg10', 'hyg10', 'league', ...(tier >= 2 ? ['league', 'hyg50'] : ['']), ...(tier >= 4 ? ['coll', 'hyg100'] : [])];
  return pool[h % pool.length];
}
/** je dnes den, kdy chodí Santa? 24. 12. (Štědrý den u nás), 25. 12. (USA, Británie) a 26. 12. jako rezerva, podle data v telefonu */
export function santaDay(now = new Date()): boolean {
  return now.getMonth() === 11 && now.getDate() >= 24 && now.getDate() <= 26;
}
export const SANTA_GEMS = 25;
