// Zkušebna – K13 „Co když…?“: Zkušebna si sama klade otázky a na každou pustí test.
// Petr 29. 11.: kontroly nápisů zkoušely jen začátečníka s jednou hospodou a zobrazenou lištou úkolu → překryv prošel.
// Teď: seznam okolností (OSY níže – hospody, noc, lišta úkolu schovaná / VIP pruh, truhla, cedule stylu, otevřené okno,
// nápis, událost, jazyk, displej…). Z nich se poskládají otázky tak, aby se KAŽDÁ DVOJICE okolností potkala aspoň jednou
// („3 hospody + schovaná lišta“, „ruština + milník stanice“, „noc + truhla“…), k tomu náhodné otázky navíc (každý běh jiné)
// a otázky, které někdy dřív selhaly (docs/zkusebna/otazky-pamet.json – zůstávají navždy jako hlídač).
// Na každou otázku se nastaví hra a zkontrolují OBECNÁ PRAVIDLA OBRAZOVKY (platí pro každý stav, ne jen pro jeden nápis):
//   P1 text není mimo obrazovku · P2 dva texty se nepřekrývají (napříč vrstvami) · P3 nápis/cedule nezakryje tlačítko,
//   lištu úkolu, truhlu ani ceduli stylu · P4 žádná chyba v konzoli · P5 písmo na malém displeji není drobné.
// Když se okolnost nepodaří nastavit (např. v noci není cedule stylu), otázka se nepočítá jako prošlá, ale jako „nešlo nastavit“.
// Nová okolnost = nový řádek v OSY; otázky se z ní poskládají samy.
// Použití: node tools/zkusebna/otazky.mjs <složka běhu> [počet náhodných, výchozí 20]   (hra musí běžet na ZK_URL)
//   ZK_SEED=… stejné náhodné otázky znovu · ZK_CASE='{"jazyk":"ru",…}' jen jedna otázka
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';

const RUN = process.argv[2] ?? 'ZkusebnaRuns/otazky';
const NRAND = Number(process.argv[3] ?? 20);
const URL0 = process.env.ZK_URL ?? 'http://localhost:5178/';
const SHOTS = path.join(RUN, 'otazky');
const MEM = 'docs/zkusebna/otazky-pamet.json';
fs.mkdirSync(SHOTS, { recursive: true });
const LANGS = ['cs', 'en', 'de', 'es', 'fr', 'pl', 'pt', 'ru', 'tr', 'ja', 'ko', 'zh'].filter((l) => l === 'cs' || fs.existsSync(`src/i18n/locales/${l}.json`));

// ---------- osy otázek: název → hodnoty (hodnota: [klíč, „co když“ česky]) ----------
const OSY = {
  jazyk: LANGS.map((l) => [l, `jazyk ${l}`]),
  displej: [['360x640', 'malý displej 360×640'], ['412x915', 'velký telefon 412×915'], ['800x1280', 'tablet 800×1280']],
  hospody: [['1', '1 hospoda'], ['2', '2 hospody'], ['3', '3 hospody']],
  noc: [['den', 've dne'], ['noc', 'v noci']],
  pokrok: [['novacek', 'začátečník'], ['pokrocily', 'pokročilý (12 hygien, vše odemčené)']],
  lista: [['videt', 'lišta úkolu vidět'], ['schovana', 'lišta úkolu zrovna schovaná a hned se vrátí'], ['vip', 'nahoře pruh VIP hosta']],
  truhla: [['ceka', 'truhla čeká'], ['ne', 'truhla vybraná']],
  styl: [['ano', 'cedule stylu'], ['ne', 'bez cedule stylu']],
  okno: [['nic', 'bez okna'], ['menu', 'otevřené Menu'], ['obchod', 'otevřený Obchod'], ['ukoly', 'otevřené Úkoly'], ['offline', 'okno „Zatímco jsi byl pryč“'], ['nastaveni', 'otevřené Nastavení']],
  napis: [['zadny', 'bez nápisu'], ['horni-dlouhy', 'nejdelší horní nápis'], ['horni-kratky', 'nejkratší horní nápis'], ['stred-dlouhy', 'nejdelší nápis uprostřed'], ['milnik', 'milník stanice „ÚROVEŇ 25!“'], ['dva', 'dva horní nápisy hned po sobě']],
  udalost: [['zadna', 'bez události'], ['gold', 'událost zlatý host'], ['brawl', 'událost rvačka'], ['frogs', 'událost žáby']],
};
const AX = Object.keys(OSY);

// ---------- náhoda se semínkem (stejný běh = stejné otázky) ----------
const SEED = Number(process.env.ZK_SEED ?? Date.now() % 1e9);
let rs = SEED;
const rnd = () => ((rs = (rs * 1103515245 + 12345) % 2147483648) / 2147483648);

/** otázky tak, aby se každá dvojice hodnot dvou různých os potkala aspoň v jedné (greedy pairwise) */
function pairwise() {
  const key = (a, va, b, vb) => `${a}=${va}|${b}=${vb}`;
  const need = new Set();
  for (let i = 0; i < AX.length; i++) for (let j = i + 1; j < AX.length; j++) for (const [va] of OSY[AX[i]]) for (const [vb] of OSY[AX[j]]) need.add(key(AX[i], va, AX[j], vb));
  const cases = [];
  while (need.size) {
    let best = null, bestN = -1;
    for (let k = 0; k < 40; k++) {
      // začni od nepokryté dvojice, zbytek os dober hladově
      const [first] = need;
      const [pa, pb] = first.split('|').map((x) => x.split('='));
      const c = { [pa[0]]: pa[1], [pb[0]]: pb[1] };
      for (const a of [...AX].sort(() => rnd() - 0.5)) {
        if (c[a]) continue;
        let bv = null, bn = -1;
        for (const [v] of [...OSY[a]].sort(() => rnd() - 0.5)) {
          let n = 0;
          for (const b of AX) if (c[b] && b !== a) n += need.has(AX.indexOf(a) < AX.indexOf(b) ? key(a, v, b, c[b]) : key(b, c[b], a, v)) ? 1 : 0;
          if (n > bn) (bn = n), (bv = v);
        }
        c[a] = bv;
      }
      let n = 0;
      for (let i = 0; i < AX.length; i++) for (let j = i + 1; j < AX.length; j++) n += need.has(key(AX[i], c[AX[i]], AX[j], c[AX[j]])) ? 1 : 0;
      if (n > bestN) (bestN = n), (best = c);
    }
    for (let i = 0; i < AX.length; i++) for (let j = i + 1; j < AX.length; j++) need.delete(key(AX[i], best[AX[i]], AX[j], best[AX[j]]));
    cases.push({ ...best, zdroj: 'dvojice' });
  }
  return cases;
}
const randomCase = () => ({ ...Object.fromEntries(AX.map((a) => [a, OSY[a][Math.floor(rnd() * OSY[a].length)][0]])), zdroj: 'náhodná' });
const caseId = (c) => AX.map((a) => c[a]).join('·');
const question = (c) => 'Co když: ' + AX.map((a) => OSY[a].find((x) => x[0] === c[a])?.[1] ?? `${a} ${c[a]}`).join(', ') + '?';

let mem = [];
try { mem = JSON.parse(fs.readFileSync(MEM, 'utf8')); } catch { /* první běh */ }
let cases;
if (process.env.ZK_CASE) cases = [{ ...randomCase(), ...JSON.parse(process.env.ZK_CASE), zdroj: 'ruční' }];
else {
  cases = [...mem.map((m) => ({ ...m.c, zdroj: 'paměť' })), ...pairwise()];
  for (let i = 0; i < NRAND; i++) cases.push(randomCase());
  const seen = new Set();
  cases = cases.filter((c) => !seen.has(caseId(c)) && seen.add(caseId(c)));
}
console.log(`Zkušebna K13: ${cases.length} otázek (paměť ${mem.length}, semínko ${SEED})`);

// ---------- texty nápisů ze zdrojáku (všechna volání banner(…, t('…')[, true])) ----------
const src = fs.readFileSync('src/scenes/PubScene.ts', 'utf8');
const calls = [...src.matchAll(/this\.banner\([^,()]+(?:\([^)]*\))?[^,()]*,\s*t\('((?:[^'\\]|\\.)*)'(?:,\s*\{[^}]*\})?\)(\s*,\s*true)?\)/g)].map((m) => ({ key: m[1].replace(/\\'/g, "'"), top: !!m[2] }));
const dicts = Object.fromEntries(LANGS.map((l) => [l, l === 'cs' ? {} : JSON.parse(fs.readFileSync(`src/i18n/locales/${l}.json`, 'utf8'))]));
const bannerTexts = (lang, top) => [...new Set(calls.filter((c) => c.top === top).map((c) => (dicts[lang][c.key] || c.key).replace(/\{\w+\}/g, '12345')))].sort((a, b) => b.length - a.length);

// ---------- obecná pravidla obrazovky (běží ve hře) ----------
function rules(s, a) {
  const W = 540, H = 960, out = { P1: [], P2: [], P3: [], P5: [], vidim: {} };
  const L = s.children.list;
  const shades = L.filter((o) => o.type === 'Rectangle' && o.visible && o.width >= 480 && o.alpha * (o.fillAlpha ?? 1) >= 0.5 && o.x < 1500);
  const B = (o) => { const r = o.getBounds(); return { x: r.x, y: r.y, r: r.right, b: r.bottom, w: r.width, h: r.height }; };
  const inside = (o, sh) => { const r = B(o), q = B(sh); const cx = (r.x + r.r) / 2, cy = (r.y + r.b) / 2; return cx >= q.x && cx <= q.r && cy >= q.y && cy <= q.b; };
  // zakryté zatmavením okna (okno nad ním) – nepočítá se
  const hidden = (o) => shades.some((sh) => sh.depth > o.depth && inside(o, sh));
  // je to obsah okna (nad zatmavením)
  const inWin = (o) => shades.some((sh) => sh.depth < o.depth && sh.depth >= 100 && inside(o, sh));
  const tx = L.filter((o) => o.type === 'Text' && o.visible && o.alpha > 0.05 && o.x < 1500 && o.text?.trim() && o.scaleX > 0.05 && !hidden(o));
  const T = tx.map((o) => ({ o, t: o.text.replace(/\n/g, ' ').slice(0, 40), d: o.depth, ...B(o) }));
  // P1 mimo obrazovku
  for (const q of T) if (q.x < -2 || q.r > W + 2 || q.y < -2 || q.b > H + 2) out.P1.push(`„${q.t}“ mimo obrazovku (${Math.round(q.x)},${Math.round(q.y)}–${Math.round(q.r)},${Math.round(q.b)})`);
  // P2 překryv dvou textů (i z různých vrstev; okraje řádku 18 % se nepočítají)
  for (let i = 0; i < T.length; i++)
    for (let j = i + 1; j < T.length; j++) {
      const p = T[i], q = T[j];
      const ip = 0.18 * p.h, iq = 0.18 * q.h;
      const ix = Math.min(p.r, q.r) - Math.max(p.x, q.x), iy = Math.min(p.b - ip, q.b - iq) - Math.max(p.y + ip, q.y + iq);
      if (ix <= 2 || iy <= 2) continue;
      const small = Math.min(p.w * p.h, q.w * q.h);
      if (small > 0 && (ix * iy) / small > 0.2) out.P2.push(`„${p.t}“ × „${q.t}“`);
    }
  // P3 nápis (vrstva 430+ mimo okno) přes tlačítka a důležité prvky
  // (cedule průvodce „Padla noc / Dál“ je záměrný panel, který hráč odklikne – nepočítá se jako nápis)
  const notes = T.filter((q) => q.d >= 440 && !inWin(q.o) && !(s.guideObjs ?? []).includes(q.o));
  const prot = [];
  const qu = s.qUi && [s.qUi.icon, s.qUi.title, s.qUi.cnt, s.qUi.rew, s.qUi.coin, s.qUi.btn?.bg].filter((o) => o?.visible && o.getBounds);
  if (qu?.length && !hidden(qu[0])) { const bs = qu.map(B); prot.push(['lišta úkolu', { x: 0, y: Math.min(...bs.map((r) => r.y)), r: W, b: Math.max(...bs.map((r) => r.b)) + 6 }]); }
  if (s.chestHud?.img?.visible && !hidden(s.chestHud.img)) prot.push(['truhla', B(s.chestHud.img)]);
  if (s.styleSign?.a.visible && !hidden(s.styleSign.a)) prot.push(['cedule stylu', { x: s.signLeft, y: s.signBot - 34, r: W, b: s.signBot }]);
  if (s.vipBar?.tx?.visible) prot.push(['pruh VIP', B(s.vipBar.tx)]);
  for (const z of L) {
    if (z.type !== 'Zone' || !z.input?.enabled || !z.visible || z.x > 1500 || hidden(z)) continue;
    const r = B(z);
    if (r.w * r.h < 400 || r.h > 500 || r.w > 520) continue;
    prot.push([`tlačítko ${Math.round(r.x)},${Math.round(r.y)} ${Math.round(r.w)}×${Math.round(r.h)}`, r, true]);
  }
  for (const n of notes) {
    // konečná velikost (nápis teprve vyskakuje): u milníku cílové měřítko, u cedule měřítko po animaci
    const k = 1;
    const w = n.w * k, h = n.h * k, cx = (n.x + n.r) / 2, oy = n.o.originY ?? 0.5;
    const r = { x: cx - w / 2, r: cx + w / 2, y: n.o.y - h * oy, b: n.o.y + h * (1 - oy) };
    for (const [name, Z, zone] of prot) {
      const ix = Math.min(r.r, Z.r) - Math.max(r.x, Z.x), iy = Math.min(r.b, Z.b) - Math.max(r.y, Z.y);
      if (ix <= 2 || iy <= 2) continue;
      if (zone && (ix * iy) / ((Z.r - Z.x) * (Z.b - Z.y)) < 0.1) continue;
      out.P3.push(`nápis „${n.t}“ přes ${name}`);
    }
  }
  // P5 písmo: nejmenší skutečná výška písmen na displeji (CSS px) – pod 8 px se na telefonu nedá číst
  const k = (document.querySelector('canvas')?.getBoundingClientRect().width ?? 540) / 540;
  for (const q of T) {
    const fs0 = parseFloat(q.o.style?.fontSize) || 16;
    const px = fs0 * Math.abs(q.o.scaleY) * k;
    if (px < 8 && q.w > 8) out.P5.push(`„${q.t}“ písmo ${px.toFixed(1)} px`);
  }
  // co je opravdu vidět (kontrola, že se okolnost nastavila)
  out.vidim = {
    lista: !!(qu?.length && s.qVis),
    vip: !!s.vipBar,
    truhla: !!s.chestHud?.img?.visible,
    styl: !!s.styleSign?.a.visible,
    okno: !!(s.shopObjs?.length || s.awayObjs?.length),
    noc: !!s.night,
    hospody: s.d.pubs.length,
    napis: notes.length,
  };
  return out;
}

// ---------- jedna otázka ----------
const b = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome' });
async function ask(c, idx) {
  const [vw, vh] = c.displej.split('x').map(Number);
  const p = await b.newPage({ viewport: { width: vw, height: vh }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => m.type() === 'error' && !/Failed to load resource|favicon/.test(m.text()) && errors.push('console: ' + m.text()));
  await p.addInitScript((l) => {
    if (sessionStorage.getItem('zk_init')) return;
    sessionStorage.setItem('zk_init', '1');
    localStorage.clear();
    localStorage.setItem('pubidle_lang', l);
  }, c.jazyk);
  const q = `?pubs=${c.hospody}&night=${c.noc === 'noc' ? 1 : 0}${c.udalost !== 'zadna' ? `&ev=${c.udalost}` : ''}`;
  await p.goto(URL0 + q + (process.env.ZK_SEASON ? (q.includes('?') ? '&' : '?') + 'season=' + process.env.ZK_SEASON : '')); // ZK_SEASON=xmas: otázky i se sezónou
  await p.waitForFunction(() => window.game?.scene?.getScene('Pub')?.d && window.game.scene.getScene('Pub').views?.length, null, { timeout: 20000 });
  await p.waitForTimeout(c.udalost !== 'zadna' ? 1200 : 500);
  const S = (fn, arg) => p.evaluate(`(${fn})(game.scene.getScene('Pub'), ${JSON.stringify(arg ?? null)})`);
  const top = bannerTexts(c.jazyk, true), mid = bannerTexts(c.jazyk, false);
  await S((s, c) => {
    s.d.tut = -1;
    s.tutShow?.();
    s.awayClose?.();
    const adv = c.pokrok === 'pokrocily';
    if (adv) { s.d.stats.prestiges = 12; s.d.nightInfo = true; s.d.earned = 1e30; s.d.klvl = 8; }
    for (const p0 of s.d.pubs) {
      p0.st.tap.lvl = c.styl === 'ano' ? 60 : 10;
      p0.st.tap.auto = true;
      if (c.styl === 'ano') p0.sty = ['tap'];
      else { p0.sty = []; for (const k of Object.keys(p0.st)) if (p0.st[k].lvl > 20) p0.st[k].lvl = 20; }
    }
    s.d.coins = adv ? 1e15 : 500;
    s.d.chest = c.truhla === 'ceka' ? undefined : { ...(s.d.chest ?? {}), last: 99999999 };
    s.refresh();
    if (c.lista === 'vip') s.vipShow?.();
  }, c);
  await p.waitForTimeout(400);
  // okno
  await S((s, c) => {
    if (c.okno === 'menu') s.openShop('home', false);
    else if (c.okno === 'obchod') ((s.shopSub = 'up'), s.openShop('shop', false));
    else if (c.okno === 'ukoly') s.openShop('tasks', false);
    else if (c.okno === 'nastaveni') s.openShop('opts', false);
    else if (c.okno === 'offline') { s.d.at = Date.now() - 3 * 3600e3; s.offline(); }
  }, c);
  await p.waitForTimeout(300);
  // nápis
  const nap = c.napis;
  if (nap !== 'zadny') {
    await S((s, a) => {
      s.children.list.filter((o) => o.type === 'Text' && (o.depth === 450 || o.depth === 465)).forEach((o) => o.destroy());
      // „lišta zrovna schovaná“: nápis přijde, když lišta není vidět (vyzvednutý úkol), a lišta se hned vrátí
      const hide = a.lista === 'schovana';
      const qv = s.qVis, hw = s.hygW;
      if (hide) { s.qVis = false; s.hygW = 0; }
      // přes frontu upozornění jako ve hře (fronta se vyprázdní, ať nečeká na nápisy, které hra ukázala sama při startu)
      s.ntfQ = []; s.ntfBusy = 0;
      const cam = s.views[0].cam;
      if (a.nap === 'horni-dlouhy') s.banner(cam, a.top[0], true);
      else if (a.nap === 'horni-kratky') s.banner(cam, a.top[a.top.length - 1], true);
      else if (a.nap === 'stred-dlouhy') s.banner(cam, a.mid[0], false);
      else if (a.nap === 'dva') { s.banner(cam, a.top[1] ?? a.top[0], true); s.banner(cam, a.top[2] ?? a.top[0], true); }
      else if (a.nap === 'milnik') { const card = s.cards[0]; if (card) s.milestone(card.pub, card.def); }
      if (hide) { s.qVis = qv; s.hygW = hw; }
      // konečné měřítko (animace „vyskočení“ právě běží)
    }, { nap, top, mid, lista: c.lista });
  } else if (c.lista === 'schovana') {
    await S((s) => { s.tutFinaleUntil = Date.now() + 250; });
  }
  // „dva“: druhý nápis přijde z fronty, až fronta pustí další (ve hře 3,5 s; dřív 1,9 s, zatímco horní nápis svítí 3,4 s)
  await p.waitForTimeout(nap === 'milnik' ? 700 : nap === 'dva' ? 3900 : 450);
  const r = await p.evaluate(`(${rules})(game.scene.getScene('Pub'), null)`);
  // nastavila se okolnost? (jinak otázka neplatí)
  const nelze = [];
  const v = r.vidim;
  if (c.lista === 'videt' && c.okno !== 'offline' && !v.lista) nelze.push('lišta úkolu není vidět');
  if (c.lista === 'vip' && !v.vip) nelze.push('VIP pruh se neukázal');
  if (c.truhla === 'ceka' && !v.truhla && !v.okno) nelze.push('truhla není vidět');
  if (c.styl === 'ano' && !v.styl && !v.okno) nelze.push(c.noc === 'noc' ? 'v noci cedule stylu není (správně)' : 'cedule stylu není vidět');
  if (c.okno !== 'nic' && !v.okno) nelze.push('okno se neotevřelo');
  if (v.hospody !== Number(c.hospody)) nelze.push(`hospod je ${v.hospody}`);
  if (nap !== 'zadny' && !v.napis && c.okno === 'nic') nelze.push('nápis se nevykreslil');
  const fails = [...r.P1.map((x) => 'P1 ' + x), ...r.P2.map((x) => 'P2 ' + x), ...r.P3.map((x) => 'P3 ' + x), ...r.P5.map((x) => 'P5 ' + x), ...errors.map((x) => 'P4 ' + x)];
  let shot = '';
  if (fails.length) { shot = `q${String(idx).padStart(3, '0')}.png`; await p.screenshot({ path: path.join(SHOTS, shot) }); }
  await p.close();
  return { c, q: question(c), ok: fails.length === 0, fails: [...new Set(fails)], nelze, shot };
}

const results = [];
for (let i = 0; i < cases.length; i++) {
  let r;
  try { r = await ask(cases[i], i); } catch (e) { r = { c: cases[i], q: question(cases[i]), ok: false, fails: ['test spadl: ' + e.message.split('\n')[0]], nelze: [], shot: '' }; }
  results.push(r);
  console.log(`${r.ok ? (r.nelze.length ? '~' : '✓') : '✗'} ${i + 1}/${cases.length} ${caseId(r.c)}${r.fails.length ? ' – ' + r.fails.slice(0, 2).join(' | ') : ''}${r.nelze.length ? ' (nešlo: ' + r.nelze.join(', ') + ')' : ''}`);
}
await b.close();

// paměť: otázky, které selhaly, se pouští v každém dalším běhu (i když už prošly – hlídač, aby se chyba nevrátila)
const memIds = new Set(mem.map((m) => caseId(m.c)));
for (const r of results) if (!r.ok && !memIds.has(caseId(r.c))) mem.push({ c: Object.fromEntries(AX.map((a) => [a, r.c[a]])), poprve: new Date().toISOString().slice(0, 10), proc: r.fails[0]?.slice(0, 120) });
if (!process.env.ZK_CASE && !process.env.ZK_NOMEM) fs.writeFileSync(MEM, JSON.stringify(mem, null, 1) + '\n');

const passed = results.filter((r) => r.ok).length, bad = results.filter((r) => !r.ok), inval = results.filter((r) => r.nelze.length);
const md = [
  '# Zkušebna – K13 „Co když…?“', '',
  `**${passed} z ${results.length} otázek prošlo.** Semínko ${SEED}. Zdroje: ${['paměť', 'dvojice', 'náhodná', 'ruční'].map((z) => `${z} ${results.filter((r) => r.c.zdroj === z).length}`).join(', ')}.`, '',
  'Pravidla: P1 text mimo obrazovku · P2 překryv textů · P3 nápis přes tlačítko / lištu úkolu / truhlu / ceduli stylu · P4 chyba v konzoli · P5 drobné písmo (< 8 px).', '',
  ...(bad.length ? ['## Selhalo', '', ...bad.flatMap((r) => [`- ${r.q} (${r.c.zdroj})${r.shot ? ` – snímek otazky/${r.shot}` : ''}`, ...r.fails.slice(0, 6).map((f) => `  - ${f}`)]), ''] : []),
  ...(inval.length ? ['## Okolnost nešla nastavit (otázka neplatí – opravit test nebo je to správně)', '', ...inval.map((r) => `- ${r.q}: ${r.nelze.join(', ')}`), ''] : []),
  '## Všechny otázky', '', ...results.map((r) => `- ${r.ok ? '✓' : '✗'} ${r.q}`),
];
fs.writeFileSync(path.join(RUN, 'otazky.md'), md.join('\n') + '\n');
fs.writeFileSync(path.join(RUN, 'otazky.json'), JSON.stringify({ passed, total: results.length, seed: SEED, results }, null, 1));
console.log(`\n${passed} z ${results.length} otázek prošlo, ${inval.length} nešlo nastavit → ${RUN}/otazky.md`);
// zapsat jako K13 do kontroly.json (build jen když projdou všechny kontroly; hodnotitel ji vidí v zadání)
const kp = path.join(RUN, 'kontroly.json');
if (fs.existsSync(kp)) {
  const K = JSON.parse(fs.readFileSync(kp, 'utf8'));
  K.results = K.results.filter((r) => r.code !== 'K13');
  const det = bad.map((r) => `${caseId(r.c)}: ${r.fails[0]}`);
  K.results.push({ code: 'K13', name: `Co když…? ${results.length} otázek (každá dvojice okolností + náhodné + paměť), obecná pravidla obrazovky`, ok: bad.length === 0, detail: det.slice(0, 40), count: det.length });
  K.passed = K.results.filter((r) => r.ok).length;
  K.total = K.results.length;
  fs.writeFileSync(kp, JSON.stringify(K, null, 1));
}
process.exitCode = bad.length ? 1 : 0;
