// Výzdoba na 5 pevných místech (Petr 29. 11. 2026): v hospodě je vidět nejvýš 5 ozdob, kdo chce jinou, musí některou sundat.
// Místa jsou u zdí a v rozích, nikdy mezi stoly. Bonusy koupených ozdob platí dál, i když vystavené nejsou.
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

/** srovná uložená místa s tím, co hráč má: bez uložení (starší verze) rozestaví ozdoby v pořadí, jak je získal */
export function slotsSync(sl: string[] | undefined, owned: string[]): string[] {
  const out = DSLOTS.map(() => '');
  if (!sl) {
    for (const id of owned) slotPut(out, id);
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
