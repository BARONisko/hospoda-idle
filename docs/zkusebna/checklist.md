# Checklist Zkušebny (co se kontroluje před každým buildem)

Přidáno 27. 11. 2026 na přání Petra (kosti z truhly před Kostnicí, číšníci větší než hosté).
Pravidlo: **build do testu nebo produkce jen tehdy, když všechny automatické kontroly (K) prošly** a hodnotitel (Fable)
nedal v nové části 0. Spouští se samo v `run.sh`. Ručně: `node tools/zkusebna/kontroly.mjs <běh>` (`ZK_ONLY=K1,K6` vybere jen některé).

Legenda: **auto** = Zkušebna kontroluje sama (ano/ne), **boti** = čísla z botů (kriteria.json), **Fable** = hodnotitel,
**člověk** = jen živý tester nebo Petr.

## 1. Logika a pravidla hry
| | Kontrola | Kdo |
|---|---|---|
| K1 | Odměny (truhla všech 7 dní ×1 i ×2, pass obě řady, Chrám, offline) dávají jen kosti/šipky/krígly/talismany, které jsou odemčené (talisman až s Kostnicí); texty odměn je nezmiňují | auto |
| K1b | Každé místo v kódu, které přidává kosti/krígly/šipky, hlídá odemčení (kontrola zdrojáku – nový zdroj odměn bez hlídání ji shodí) | auto |
| K2 | Začátečník na 9 hlavních obrazovkách nevidí zmínky o zamčených věcech (kosti, talismany, šipky, Chrám, Liga, pivovar, krígly) | auto |
| K3 | Cena na kartě = cena, kterou nákup strhne; nákup ×1 přidá právě 1 úroveň | auto |
| K4 | Uložení a načtení (i po zavření do pozadí uprostřed hry) nic neztratí; poškozené uložení hru neshodí | auto |
| K5 | Offline výdělek odpovídá času a stropu kasy (½ h, 2 h, 30 h) | auto |
| – | Tempo odemykání, přírůstek za úroveň < 1 %, hráč zdarma vs. platící (strop ×3) | boti + `npm run sim` |

## 2. Vzhled
| | Kontrola | Kdo |
|---|---|---|
| K6 | Texty se nepřekrývají a nejsou mimo obrazovku: 12 jazyků × 9 obrazovek | auto |
| K6b | V cizím jazyce není na obrazovce český text | auto |
| K7 | Každý text v t() má překlad ve všech jazycích | auto |
| K8 | Obsluha, hostinský a hosté mají stejnou velikost (i číšník poslaný s pivem hned po najmutí) | auto |
| K12 | Cedule (nápisy) nezakryjí lištu úkolu, truhlu ani tlačítka – 12 jazyků, 1 i 3 hospody, schovaná lišta, milník | auto |
| K13 | **Co když…?** Zkušebna si sama klade otázky (viz níže) a na každou pustí obecná pravidla obrazovky | auto |
| K14 | **Výzdoba na 5 místech**: nejvýš 5 ozdob, každá ozdoba na každém svém místě ve všech hospodách – celá vidět, ne ve stole, židli, postavě, vybavení ani v průchodu; místa se nepřekrývají | auto |
| K11 | Hra vyplní šířku na 3 displejích (360×640, 390×844, 412×915); snímky pro hodnotitele | auto + Fable |
| – | Čitelnost, ostrý pixel art, šipky a cedule nepřekrývají lištu, krígl ani truhlu | Fable (snímky) |

## 3. Peníze a obchod
| | Kontrola | Kdo |
|---|---|---|
| K9 | Každý z 12 produktů po nákupu něco dodá, bez chyb | auto |
| – | Texty říkají cenu, dobu a obnovování (M1–M6) | Fable |
| – | Skutečná platba přes Google Play, obnovení nákupu na novém telefonu | člověk (Petr, interní test) |

## 4. Technika
| | Kontrola | Kdo |
|---|---|---|
| K10 | Slabý telefon (procesor 6× pomalejší): aspoň 24 snímků/s, záškub pod 0,5 s | auto |
| – | Žádné chyby v konzoli během 4 botů (novacek, bezny, slaby, dlouhy) | boti |
| – | `npx tsc --noEmit`, `npm test` | auto (před buildem) |
| – | Zvuk, vibrace, notifikace, cloud, žebříček na skutečném telefonu | člověk |

## 5. Dojem nového hráče
| | Kontrola | Kdo |
|---|---|---|
| – | Je jasné, co dělat; je to zábava; chce se vrátit; je chuť zaplatit (S, T, L, O, N, H, U…) | Fable + test na lidech |

## K13 „Co když…?“ – jak si Zkušebna klade otázky
Přidáno 29. 11. 2026 (Petr: „ať Zkušebna zkouší všechny možné případy“). Dřív každá kontrola nápisů zkoušela jen jeden stav
(začátečník, 1 hospoda, lišta vidět) a překryv v jiném stavu prošel. Teď `tools/zkusebna/otazky.mjs`:

1. **Okolnosti (OSY):** jazyk (12), displej (360×640, 412×915, tablet 800×1280), hospody (1–3), den/noc, začátečník/pokročilý,
   lišta úkolu (vidět / zrovna schovaná / VIP pruh), truhla čeká/ne, cedule stylu ano/ne, okno (žádné, Menu, Obchod, Úkoly,
   offline, Nastavení), nápis (žádný, nejdelší/nejkratší horní, nejdelší uprostřed, milník stanice, dva po sobě), událost.
2. **Otázky:** z os se poskládají tak, aby se **každá dvojice** okolností potkala aspoň jednou (~80 otázek), k tomu 20
   **náhodných** (každý běh jiné, semínko v otazky.md) a všechny, které **někdy selhaly** (`docs/zkusebna/otazky-pamet.json`,
   hlídají navždy, aby se chyba nevrátila).
3. **Obecná pravidla obrazovky** platí v každém stavu: P1 text mimo obrazovku, P2 překryv dvou textů (i z různých vrstev),
   P3 nápis přes tlačítko / lištu úkolu / truhlu / ceduli stylu / VIP pruh, P4 chyba v konzoli, P5 písmo pod 8 px na displeji.
4. Když se okolnost nepodaří nastavit (např. v noci není cedule stylu), otázka je „nešlo nastavit“, ne „prošlo“.
5. **Nové otázky:** hodnotitel (Fable) po každém běhu navrhne aspoň 5 nových okolností (`review/otazky-navrh.md`), přidají se do OSY.

Ručně: `node tools/zkusebna/otazky.mjs <běh> [počet náhodných]`, jedna otázka: `ZK_CASE='{"jazyk":"ru","hospody":"3",…}'`.

## Co Zkušebna nepozná (zůstává na lidech)
Skutečné platby, skutečný slabý telefon (jen napodobený), jestli hra baví dlouhodobě, výřezy displeje (notch) na konkrétních telefonech.
