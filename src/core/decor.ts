// Výzdoba na 5 pevných místech (Petr 29. 11. 2026): v hospodě je vidět nejvýš 5 ozdob, kdo chce jinou, musí některou sundat.
// Místa jsou u zdí a v rozích, nikdy mezi stoly. Bonus dává jen vystavená ozdoba (Petr 29. 11.).
// Čistá logika bez Phaseru.

export type SlotKind = 'w' | 'f';
/** místa: 3 na zadní zdi, levý dolní roh a pravá stěna nad stoly (tam nikdo nesedí ani nechodí) (dlaždice, kotva dole uprostřed) */
export const DSLOTS: { k: SlotKind; x: number; y: number }[] = [
  { k: 'w', x: 5.5, y: 1.9 },
  { k: 'w', x: 7.5, y: 1.9 },
  { k: 'w', x: 9.5, y: 1.9 },
  { k: 'f', x: 2.1, y: 12.9 },
  { k: 'f', x: 16.9, y: 6.3 },
];
/** kam ozdoba patří: na zeď / na podlahu (světýlka zabírají místo na zdi, visí na výčepu) */
export const DKIND: Record<string, SlotKind> = {
  portrait: 'w', boar: 'w', cuckoo: 'w', sabre: 'w', xwreath: 'w', xlights: 'w',
  piano: 'f', aquarium: 'f', fireplace: 'f', idol: 'f', xgifts: 'f', xsnowman: 'f', xtree: 'f',
};
/** místo, kde během eventu stojí stromek všem (levý dolní roh) */
export const TREE_SLOT = 3;

/** pořadí hodnoty ozdob (nejcennější první): při převodu starého uložení se vystaví nejdřív ty (kontrola 29. 11.: dřív
 *  dostal hráč s 8 ozdobami vystavené Kukačky a Akvárium místo Krbu a Modly a bez vysvětlení přišel o ~25 % výdělku) */
export const DPRIO = ['xtree', 'fireplace', 'portrait', 'idol', 'xgifts', 'xwreath', 'xlights', 'xsnowman', 'piano', 'boar', 'cuckoo', 'aquarium', 'sabre'];
const prio = (id: string) => (DPRIO.indexOf(id) < 0 ? 99 : DPRIO.indexOf(id));
/** vánoční dekorace (z eventu) */
export const isXdeco = (id: string) => id.startsWith('x');
/** srovná uložená místa s tím, co hráč má: bez uložení (starší verze) rozestaví nejcennější ozdoby */
export function slotsSync(sl: string[] | undefined, owned: string[]): string[] {
  const out = DSLOTS.map(() => '');
  if (!sl) {
    for (const id of [...owned].sort((a, b) => prio(a) - prio(b))) slotPut(out, id);
    return out;
  }
  DSLOTS.forEach((s, i) => {
    const id = sl[i] ?? '';
    if (id && owned.includes(id) && DKIND[id] === s.k && !out.includes(id)) out[i] = id;
  });
  return out;
}
/** dá ozdobu na první volné místo svého druhu; vrátí index, nebo -1 (plno / už vystavená / neznámá) */
export function slotPut(sl: string[], id: string): number {
  if (!DKIND[id] || sl.includes(id)) return -1;
  const i = DSLOTS.findIndex((s, j) => s.k === DKIND[id] && !sl[j]);
  if (i >= 0) sl[i] = id;
  return i;
}
/** kam dát novou vánoční dekoraci, když je její druh plný: místo s nejslabší ozdobou za coins (vánoční se nenahrazují);
 *  free = místa, která jdou použít (ne zabraná stromkem). Vrátí index, nebo -1. */
export function slotWeakest(sl: string[], id: string, free: boolean[]): number {
  let best = -1;
  DSLOTS.forEach((s, j) => {
    const cur = sl[j];
    if (s.k !== DKIND[id] || !free[j] || !cur || isXdeco(cur)) return;
    if (best < 0 || prio(cur) > prio(sl[best])) best = j;
  });
  return best;
}
