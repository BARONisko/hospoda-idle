// Headless test celé hry (Playwright + Chromium): spustí vite, projde hlavní funkce, hlídá chyby.
// Spuštění: npm test   (Chromium: CHROME_PATH nebo /opt/pw-browsers/chromium-1243/chrome-linux64/chrome)
import { createServer } from 'vite';
import { chromium } from 'playwright-core';

const server = await createServer({ server: { port: 5199 }, logLevel: 'error' });
await server.listen();
// skutečný port (když 5199 drží jiný běh testů, vite vezme další volný – dřív se test připojil k cizímu serveru)
const url = `http://localhost:${server.httpServer.address().port}/`;
const b = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome' });
let fails = 0;
const ok = (name, cond) => {
  console.log(`${cond ? '✓' : '✗'} ${name}`);
  if (!cond) fails++;
};
const page = async (q = '') => {
  const p = await b.newPage({ viewport: { width: 405, height: 720 }, isMobile: true, hasTouch: true });
  p.errors = [];
  p.on('pageerror', (e) => p.errors.push(e.message));
  // jazyk zvolený (jinak by nového hráče přivítal výběr jazyka); výběr jazyka testuje ?langask
  if (!q.includes('langask')) await p.addInitScript(() => { if (!localStorage.getItem('pubidle_lang')) localStorage.setItem('pubidle_lang', 'cs'); });
  await p.goto(url + (q.includes('night') ? q : q ? q + '&night=0' : '?night=0'));
  await p.waitForFunction(() => window.game?.scene?.getScene('Pub')?.d, null, { timeout: 15000 });
  await p.waitForTimeout(300);
  return p;
};
const S = (p, fn, arg) => p.evaluate(`(${fn})(game.scene.getScene('Pub'), ${JSON.stringify(arg ?? null)})`);

// 0) první spuštění: výběr jazyka (mřížka, předvybraný jazyk telefonu, Hrát uloží volbu)
{
  const p = await page('?langask=1');
  await p.waitForTimeout(600);
  ok('jazyk: nový hráč vidí výběr jazyka', await S(p, (s) => s.awayObjs.length > 20 && !localStorage.getItem('pubidle_lang')));
  await S(p, (s) => s.awayObjs.filter((o) => o.type === 'Zone').pop().emit('pointerdown'));
  ok('jazyk: Hrát uloží jazyk a okno zavře', await S(p, (s) => s.awayObjs.length === 0 && !!localStorage.getItem('pubidle_lang')));
  ok('bez chyb v konzoli (výběr jazyka)', p.errors.length === 0);
  await p.close();
}

// 1) start, ruční cyklus, nákup úrovně
{
  const p = await page();
  ok('nová hra: 1 hospoda, pípa úroveň 1', await S(p, (s) => s.d.pubs.length === 1 && s.d.pubs[0].st.tap.lvl === 1));
  await S(p, (s) => s.manual(0, s.cards[0].def));
  await p.waitForFunction(() => game.scene.getScene("Pub").d.coins > 0, null, { timeout: 8000 }).catch(() => undefined);
  ok('ruční cyklus pípy vydělá', await S(p, (s) => s.d.coins > 0));
  await S(p, (s) => { s.d.coins = 1e6; s.buy(0, s.cards[1].def); s.hire(0, s.cards[0].def); });
  ok('otevření kuchyně a najmutí kostlivce', await S(p, (s) => s.d.pubs[0].st.kitchen.lvl === 1 && s.d.pubs[0].st.tap.auto));
  ok('číšníci: najmutím na pípě nastoupili 2', await S(p, (s) => s.d.pubs[0].w?.length === 2));
  await S(p, (s) => { s.waiterChip(2); s.d.pubs[0].w[0].xp = 40000; s.openWaiter(0, 0); s.wPanelBtns[1].b.zone.emit('pointerdown'); s.closeWaiter(); });
  ok('číšníci: najmutí 3. a vylepšení podnosu za bod', await S(p, (s) => s.d.pubs[0].w.length === 3 && s.d.pubs[0].w[0].t === 1));
  await p.waitForTimeout(4000);
  ok('číšníci: roznášejí pivo z baru', await S(p, (s) => s.wrun[0].some((r) => r.t > 0 || r.paid)));
  await S(p, (s) => { s.mode = 0; s.buy(0, s.cards[0].def); });
  ok('nákup MAX úrovní + milník', await S(p, (s) => s.d.pubs[0].st.tap.lvl >= 25));
  // 2) menu a záložky
  for (const tab of ['shop', 'tasks', 'book', 'opts']) {
    await S(p, (s, tb) => s.openShop(tb, false), tab);
    ok(`Menu: záložka ${tab}`, await S(p, (s) => s.shopObjs.length > 5));
  }
  await S(p, (s) => s.closeShop());
  // 2b) tlačítko Zpět / Escape: zavře menu, podsekce jde zpět do mřížky, okno návštěvníka se zavře, na hlavní obrazovce nic
  {
    await S(p, (s) => s.openShop('tasks', false));
    await p.keyboard.press('Escape');
    ok('Escape zavře otevřené menu (Úkoly)', await S(p, (s) => s.shopObjs.length === 0));
    await S(p, (s) => { window.tut0 = s.d.tut; s.d.tut = -1; s.openShop('book', false); });
    await p.keyboard.press('Escape');
    ok('Escape: podsekce menu → zpět do mřížky Menu', await S(p, (s) => s.shopObjs.length > 0 && s.tab === 'home'));
    await p.keyboard.press('Escape');
    ok('Escape: mřížka Menu se zavře', await S(p, (s) => s.shopObjs.length === 0));
    await S(p, (s) => s.openShop('talis', false));
    await p.keyboard.press('Escape');
    ok('Escape: Talismany → zpět do Kostnice', await S(p, (s) => s.shopObjs.length > 0 && s.tab === 'shop' && s.shopSub === 'bones'));
    await p.keyboard.press('Escape');
    await p.keyboard.press('Escape');
    ok('Escape: Kostnice → Menu → zavřeno', await S(p, (s) => { const r = s.shopObjs.length === 0; s.shopSub = 'up'; return r; }));
    // nápověda „Jak to funguje“ (Nastavení): ťuk na téma → Escape zpět na seznam → Escape do Nastavení
    await S(p, (s) => { s.openShop('opts', false); s.openHelp(); const z = s.shopObjs.find((o) => o.type === 'Zone' && o.width === 540); z.emit('pointerdown', { y: z.y + 20 }); z.emit('pointerup', { y: z.y + 20 }); });
    ok('Nápověda: ťuk na 1. téma otevře vysvětlení', await S(p, (s) => s.tab === 'help' && s.shopObjs.some((o) => o.type === 'Text' && /^1 \/ \d+$/.test(o.text))));
    await p.keyboard.press('Escape');
    ok('Nápověda: Escape → zpět na seznam témat', await S(p, (s) => s.tab === 'help' && s.shopObjs.some((o) => o.type === 'Container')));
    await p.keyboard.press('Escape');
    ok('Nápověda: Escape → zpět do Nastavení', await S(p, (s) => { const r = s.tab === 'opts' && s.shopObjs.length > 0; s.closeShop(); return r; }));
    await S(p, (s) => { s.d.coins = 1e9; s.visit(s.visitList()[0]); });
    await p.keyboard.press('Escape');
    ok('Escape zavře okno návštěvníka', await S(p, (s) => s.awayObjs.length === 0 && !s.visitLive));
    ok('Escape na hlavní obrazovce nic neotevře', await S(p, (s) => { s.hideHint(); const r = s.back(); return !r && !s.awayObjs.length; }));
    ok('Zpět na hlavní obrazovce (aplikace): dotaz „Ukončit hru?“, Ne zavře', await S(p, (s) => {
      let quit = false;
      s.back(() => (quit = true));
      const asked = s.awayObjs.length > 0;
      s.back(() => (quit = true));
      return asked && !s.awayObjs.length && !quit;
    }));
    await S(p, (s) => { s.d.tut = window.tut0; });
  }
  ok('upozornění: plná hospoda naplánovaná za strop offline', await S(p, (s) => s.notes().some((n) => n.id === 1 && Math.abs(n.at - Date.now() - s.offCap() * 1000) < 5000)));
  // 3) obchod: vylepšení a manažer
  await S(p, (s) => { s.d.coins = 1e9; s.openShop('shop', false); s.shopRows[0].o.buy(); });
  ok('koupě v obchodě', await S(p, (s) => s.d.up.length + (s.d.pubs[0].mgr ? 1 : 0) >= 1));
  await S(p, (s) => { s.d.pubs[0].mgr = true; s.useSkill(0); });
  ok('schopnost manažera běží', await S(p, (s) => s.boosted(s.d.pubs[0])));
  // 4) události
  for (const ev of ['gold', 'frogs', 'bat', 'banshee']) {
    await S(p, (s, e) => s.ev.start(e, 0), ev);
    for (let i = 0; i < 12; i++) await S(p, (s) => { const a = s.ev.active; const tg = a?.targets.find((x) => x.spr.active); tg?.hit(); });
    ok(`událost ${ev} jde splnit`, await S(p, (s) => !s.ev.active));
  }
  // 5) úkoly a úspěch
  await S(p, (s) => { s.d.daily.tasks.forEach((k) => (k.prog = k.goal)); s.openShop('tasks', false); });
  ok('úkoly a úspěchy k vyzvednutí', await S(p, (s) => s.claimable()));
  // 5b) obchod s krígly
  await S(p, (s) => { s.d.krigle = 400; s.openShop('krigl', false); s.shopObjs.filter((o) => o.type === 'Zone').at(-1); });
  await S(p, (s) => { s.d.kup = { start: 1, keepMgr: 1, speed: 2 }; s.applyKup(); });
  ok('krígly: rychlejší cyklus', await S(p, (s) => (s.tsCache = undefined, Math.abs(s.cyc(s.cards[0].def) - 1.5 * 0.991 ** 2) < 1e-9)));
  // 5c) návštěvník s rozhodnutím
  for (let k = 0; k < 5; k++) {
    const r = await S(p, (s, k) => {
      s.d.coins = 1e9;
      const before = s.d.coins;
      s.visit(s.visitList()[k]);
      const zones = s.awayObjs.filter((o) => o.type === 'Zone');
      zones[0].emit('pointerdown');
      return s.awayObjs.length === 0 && before > 0;
    }, k);
    ok(`návštěvník ${k + 1}: volba proběhne`, r);
  }
  // 5c2) 💎 od návštěvníků (hospoda 66): Hygienik „Podplatit“ = +1 💎, od 15 přijetí +2 💎, strop 10 💎 denně; Sbírka
  {
    const r = await S(p, (s) => {
      s.d.coins = 1e12; s.d.vis = {}; s.d.visG = undefined;
      const g0 = s.d.gems ?? 0, out = [];
      for (let k = 0; k < 16; k++) {
        const before = s.d.gems ?? 0;
        s.visit(s.visitList()[0]);
        s.awayObjs.filter((o) => o.type === 'Zone')[0].emit('pointerdown');
        out.push((s.d.gems ?? 0) - before);
      }
      s.bookGrp = 4; s.openShop('book', false);
      const cards = s.shopObjs.filter((o) => o.type === 'Text' && o.text === '2 💎').length;
      s.closeShop(); s.bookGrp = 0;
      return { first: out[0], total: s.d.visG.n, vis: s.d.vis.inspector, cards, gained: (s.d.gems ?? 0) - g0 };
    });
    ok('návštěvník: Podplatit = +1 💎', r.first >= 1);
    ok('návštěvník: strop 10 💎 denně', r.total === 10);
    ok('návštěvník: Sbírka počítá přijetí a zlatá karta po 15', r.vis === 16 && r.cards === 1);
  }
  // 5d) výzdoba
  await S(p, (s) => { s.d.coins = 1e16; s.shopSub = 'decor'; s.openShop('shop', false); s.decorRows[0].b.zone.emit('pointerdown'); });
  ok('výzdoba: koupě portrétu', await S(p, (s) => s.has('portrait')));
  // 5e) pivovar: uvaří se i offline, prodej a vylepšení
  await S(p, (s) => { const b = s.brew(); b.stock = 0; b.at = Date.now() - 3 * 15 * 60_000 - 1000; b.kind = 'lager'; s.openShop('brew', false); });
  ok('pivovar: offline uvařil 3 piva', await S(p, (s) => s.brew().stock === 3));
  for (let k = 0; k < 2; k++) await S(p, (s) => s.shopObjs.filter((o) => o.type === 'Zone' && o.x === 275).at(-1).emit('pointerdown'));
  ok('pivovar: 2 piva vložena → úroveň 2', await S(p, (s) => s.brew().lvl === 2));
  // 5f) talismany
  await S(p, (s) => { const r = Math.random; Math.random = () => 0; s.d.nightInfo = false; s.d.talis = {}; s.tryDrop(0.5); Math.random = r; });
  ok('talisman: před Kostnicí nepadá (Zkušebna K1)', await S(p, (s) => !Object.keys(s.d.talis ?? {}).length));
  await S(p, (s) => { const r = Math.random; Math.random = () => 0; s.d.nightInfo = true; s.tryDrop(0.5); Math.random = r; });
  ok('talisman: nález', await S(p, (s) => Object.values(s.d.talis ?? {}).some((x) => x >= 1)));
  await S(p, (s) => { s.d.bones = 1e9; s.openShop('talis', false); s.shopObjs.filter((o) => o.type === 'Zone').at(-1).emit('pointerdown'); });
  ok('talisman: vylepšení za kosti', await S(p, (s) => Object.values(s.d.talis).some((x) => x >= 2)));
  // 5g) hostinský: XP → úroveň → dovednost
  await S(p, (s) => { s.d.klvl = 1; s.d.xp = 0; s.d.skills = []; s.ktab = 0; s.ktSel = ''; s.d.stars = {}; s.d.mast = {}; s.d.loy = {}; s.xp(15); s.openShop('keeper', false); });
  ok('hostinský: úroveň 3 a 2 body', await S(p, (s) => s.d.klvl === 3 && s.skillPoints() === 2));
  await S(p, (s) => { s.d.klvl = 3; s.openShop('keeper', false); s.shopObjs.filter((o) => o.type === 'Zone').at(-1).emit('pointerdown'); });
  ok('strom: koupena 1. úroveň řemesla Výčepu (KOUPIT)', await S(p, (s) => s.d.skills.join() === 'vr0_1' && s.skillPoints() === 0 && s.ts().income >= 0.005));
  ok('strom: další uzel bez bodů nejde', await S(p, (s) => { s.shopObjs.filter((o) => o.type === 'Zone').at(-1).emit('pointerdown'); return s.d.skills.length === 1; }));
  // 5g2) hvězdný uzel a hygiena: Dobrá pověst nechá 5 % úrovní
  await S(p, (s) => { s.d.klvl = 300; s.d.skills = ['sr0_1', 'sc0b']; });
  ok('strom: volba Dobrá pověst', await S(p, (s) => s.star('keep5') && !s.star('rush') && !s.star('tray') && s.skillPoints() > 0));
  ok('strom Tři cechy: volby, brány a koruna', await S(p, (s) => {
    const own = ['sr0_1', 'sc0b'];
    const can = (id) => s.treeOk(id, own);
    const a = !can('sc0a') && !can('sr1_1') && can('sr0_2');
    own.push('sr0_2', 'sr0_3', 'sr0_4');
    const b = can('sr1_1');
    // koruna: se všemi třemi vrcholy jde v jednom patře mít obě volby (jen jednou v cestě)
    const all = ['vcap', 'scap', 'ncap', 'crown', 'sc0b', 'sc1a', 'sr0_1', 'sr1_1', 'sr2_1', 'sr3_1'];
    const c = s.treeOk('sc0a', all) && !s.treeOk('sc1b', [...all, 'sc0a']);
    return a && b && c;
  }));
  // 5g3) mistrovství: roste s časem obsluhy, zvedá výdělek a rychlost; štít na kartě
  ok('mistrovství, hvězdy a hosté dávají jen body do stromu', await S(p, (s) => {
    // statistiky se kešují na snímek – test mění uložení mezi snímky, takže keš zahodit (jinak výsledek závisí na načasování)
    s.tsCache = undefined; s.d.mast = {}; s.d.stars = {}; s.d.loy = {}; const pub = s.d.pubs[0], def = s.cards[0].def; pub.st.tap.auto = true;
    // jen pípa s obsluhou (kuchyně má od 26. 11. kuchaře už z návodu – její mistrovství by přidalo další body)
    s.d.pubs.forEach((q) => Object.entries(q.st).forEach(([k, v]) => k !== 'tap' && v && (v.auto = false)));
    const p0 = s.pay(pub, def), c0 = s.cyc(def), b0 = s.skillPoints();
    s.mastAdd(2e6); s.d.stars = { '1_tap': 2 }; s.d.loy = { guest0: 1750 }; s.tsCache = undefined;
    return s.mast("tap") >= 10 && s.pay(pub, def) === p0 && s.cyc(def) === c0 && s.skillPoints() === b0 + s.mast("tap") + 2 + 2;
  }));
  ok('mistrovství: hodnost a tečky na kartě', await S(p, (s) => { s.refresh(); return s.cards[0].bnum.text === 'Tovaryš' || s.cards[0].bnum.text.length > 2; }));
  // 5g4) věrnost hostů: obsloužení druhu = bod, úroveň 1 po 10, spropitné od něj +1 %
  ok('věrnost hostů: 300 obsloužení = úroveň 1, Sbírka s tečkami', await S(p, (s) => {
    const v = s.views[0]; s.d.loy = { guest3: 290 }; v.lastKey = 'guest3';
    for (let i = 0; i < 10; i++) s.tipReward(v);
    s.bookGrp = 0; s.bookSel = 'guest3'; s.d.seen.includes('guest3') || s.d.seen.push('guest3'); s.openShop('book', false);
    return s.d.loy.guest3 === 300 && s.loyText('guest3').l === 1;
  }));
  ok('sběrač: najmutí 500 kostí, bubliny nejvýš 5', await S(p, (s) => {
    s.d.coll = { 1: { spd: 0, amt: 5 } }; s.d.bones = 1e9; s.d.tabTut = [...(s.d.tabTut ?? []), 'coll']; s.openShop('coll', false);
    s.shopObjs.filter((o) => o.type === 'Zone').at(-1).emit('pointerdown');
    return s.collBase(0) === 500 && s.d.coll[1].amt === 5;
  }));
  // 5h) týdenní výzva
  await S(p, (s) => { const w = s.weekly(); w.prog = w.goal; s.openShop('tasks', false); s.shopObjs.filter((o) => o.type === 'Zone').find((z) => z.y > 250).emit('pointerdown'); });
  ok('týdenní výzva: vyzvednuta', await S(p, (s) => s.weekly().claimed));
  // 5i) liga: výhra → postup a krígly, prohra → sestup
  const lg = await S(p, (s) => {
    s.d.krigle = 5000; s.d.gems = 0;
    (s.d.menuOpen ??= []).push('league');
    const k0 = s.d.krigle;
    let L = s.league(); L.tier = 2; L.start -= 7 * 86400000; L.me = 1e30; s.leagueCheck();
    // odměny za výhru ve 2. lize: 60 💎, 2 % krígel (≥ 20), pohár +20 % výdělku na další týden
    const def = s.d.pubs[0], r0 = s.totalRate();
    const won = s.d.league.tier === 3 && s.d.krigle === k0 + 100 && s.d.gems === 60 && s.d.league.cup === 2;
    s.d.league.cup = 0; const r1 = s.totalRate(); s.d.league.cup = 2;
    const cupOk = !def || r1 <= 0 || Math.abs(r0 / r1 - 1.2) < 0.01;
    s.awayObjs.forEach((o) => o.destroy()); s.awayObjs = [];
    L = s.league(); L.start -= 7 * 86400000; L.me = 0; L.rate = 100; s.leagueCheck();
    const lost = s.d.league.tier === 2 && !s.d.league.cup && s.d.gems === 60 && cupOk;
    s.awayObjs.forEach((o) => o.destroy()); s.awayObjs = [];
    return won && lost;
  });
  ok('liga: výhra = postup, 💎, krígly a pohár; prohra = sestup bez poháru', lg);
  // 5i-zámek) zamčená liga se nevyhodnocuje: žádné okno, odměny ani postup (nový hráč první pondělí po instalaci)
  ok('liga: zamčená se na konci týdne nevyhodnotí', await S(p, (s) => {
    const open = s.d.menuOpen, hyg = s.d.stats.prestiges, g0 = s.d.gems, k0 = s.d.krigle;
    s.d.menuOpen = []; s.d.stats.prestiges = 0;
    const L = s.league(); L.tier = 3; L.start -= 7 * 86400000; L.me = 1e30; s.leagueCheck();
    const r = !s.leagueResult && s.awayObjs.length === 0 && s.d.gems === g0 && s.d.krigle === k0 && s.d.league.tier === 1 && !s.d.league.cup && s.d.league.me === 0;
    s.d.menuOpen = open; s.d.stats.prestiges = hyg;
    return r;
  }));
  // časoskok: krígly z koupeného výdělku se při hygieně zapíšou do kSkip (nejdou do žebříčku)
  ok('časoskok: coins jdou do skipRun a do ligy ne', await S(p, (s) => {
    const g0 = s.d.gems, me0 = s.d.league?.me ?? 0, run0 = s.d.run, sk0 = s.d.skipRun ?? 0;
    s.d.gems = 500; const done = s.gemBuy('skip24');
    const r = done && s.d.skipRun - sk0 === s.d.run - run0 && s.d.skipRun > sk0 && (s.d.league?.me ?? 0) === me0;
    s.d.run = run0; s.d.skipRun = sk0; s.d.gems = g0;
    return r;
  }));
  // Vánoční punč: body = sekundy vlastního výdělku, milníky, vyzvednutí, okno
  const pu = await p.evaluate(async () => {
    const P = await import('/src/core/punch.ts'), s = game.scene.getScene('Pub'), bad = [];
    const H = 3600e3, now = 1e12;
    const mk = (ago) => ({ ...P.punchSync(undefined, 'xmas2026'), t: now - ago });
    const st = mk(H); P.punchAdd(st, 3600 * 50, 50, now); // hodina výdělku slabého hráče
    const st2 = mk(H); P.punchAdd(st2, 3600 * 5e12, 5e12, now); // hodina výdělku silného hráče
    if (st.s !== 3600 || st2.s !== 3600) bad.push('slabý a silný nejdou stejně');
    if (!P.punchCan(st, 0) || P.punchCan(st, 1) || P.punchNext(st).i !== 1) bad.push('milník 1');
    if (!P.punchClaim(st, 0) || P.punchClaim(st, 0) || P.punchAny(st)) bad.push('dvojí vyzvednutí');
    // nejvýš tolik, kolik skutečně uběhlo času: jednorázové hodiny výdělku ani obří částka kotlík neurychlí
    P.punchAdd(st, 1e30, 1, now); if (st.s !== 3600) bad.push('připsání bez uplynulého času');
    P.punchAdd(st, 1e30, 1, now + 600e3); if (Math.abs(st.s - 4200) > 1e-6) bad.push('víc než uplynulý čas');
    const st3 = mk(100 * H); P.punchAdd(st3, 1e30, 1, now); if (st3.s !== P.PUNCH_GAIN_CAP_S) bad.push('strop zásoby času');
    const st4 = mk(12 * H); P.punchAdd(st4, 8 * 3600, 1, now); P.punchAdd(st4, 2 * 3600, 1, now); P.punchAdd(st4, 8 * 3600, 1, now); if (st4.s !== 12 * 3600) bad.push('offline 8 h + VIP 2 h + reklama z 12 h pryč');
    const st5 = mk(-5 * H); P.punchAdd(st5, 1e9, 1, now); if (st5.s > 60) bad.push('hodiny přetočené zpět');
    P.punchAdd(st, 5, 0, now + H); P.punchAdd(st, -5, 1, now + H); P.punchAdd(st, NaN, 1, now + H); if (Math.abs(st.s - 4200) > 1e-6) bad.push('nula/NaN');
    for (let i = 0; i < 40; i++) P.punchAdd(st, 1e30, 1, now + (i + 1) * 24 * H);
    if (st.s !== P.PUNCH_MAX_H * 3600 || P.punchNext(st) !== null || P.punchReached(st) !== P.PUNCH.length) bad.push('konec');
    if (P.punchSync(st, 'xmas2027').s !== 0 || P.punchSync(st, 'xmas2026') !== st) bad.push('ročník');
    // ve hře: mimo Vánoce nic; o Vánocích výdělek plní kotlík, odměna se připíše jednou a sama se nepočítá
    const keep = JSON.stringify(s.d);
    if (s.punchOn()) bad.push('běží mimo Vánoce');
    s.gain(1e6); if (s.d.punch) bad.push('sbírá mimo Vánoce');
    s.punchOn = () => true;
    s.d.punch = undefined; s.punchRateAt = -1e9; s.punch().t = Date.now() - 2 * 3600e3;
    s.gain(s.hoursIncome(1.01));
    const h = P.punchHours(s.punch());
    if (!(h >= 1 && h < 1.1)) bad.push('hodina výdělku = ' + h);
    if (!s.alertRaw('tasks')) bad.push('tečka u Úkolů');
    s.punchWin(); const n = s.awayObjs.length; if (n < 20) bad.push('okno ' + n);
    const pay0 = s.pay(s.d.pubs[0], s.cards[0].def), g0 = s.d.gems ?? 0; s.punchTake(0); s.punchTake(0);
    // každý vypitý milník = +1 % výdělku po dobu eventu (jen o Vánocích; v testu sezóna neběží → 0, logika z core)
    if (Math.abs(P.punchPct(s.punch()) - P.PUNCH_STEP) > 1e-9 || Math.abs(P.punchPct({ got: [...P.PUNCH.keys()] }) - 0.1) > 1e-9 || P.punchPct(undefined) !== 0) bad.push('bonus za milníky');
    if (s.punchPct() !== 0 || s.pay(s.d.pubs[0], s.cards[0].def) !== pay0) bad.push('bonus punče mimo Vánoce');
    if ((s.d.gems ?? 0) - g0 !== P.PUNCH[0].rew.gems) bad.push('odměna 1');
    // odměny: výdělek ×2 na čas (uložený), VIP host hned, dekorace jde vypnout a zapnout, 💎 skromně, žádné krígly
    if (P.PUNCH.reduce((a, m) => a + (m.rew.gems ?? 0), 0) > 60) bad.push('moc 💎');
    s.punch().s = 4 * 3600; const s0 = s.punch().s, p1 = s.pay(s.d.pubs[0], s.cards[0].def); s.punchTake(1);
    if (!((s.d.px2 ?? 0) > Date.now() + 29 * 60e3) || s.pay(s.d.pubs[0], s.cards[0].def) !== p1 * 2 || s.punch().s !== s0) bad.push('výdělek ×2 na 30 min');
    if (!s.xdecoOwn('xwreath') || !s.xdecoOn('xwreath') || !s.views[0].decorPos('xwreath')) bad.push('věnec není vidět');
    s.d.dslot[s.d.dslot.indexOf('xwreath')] = ''; s.xdecoApply(); if (s.xdecoOn('xwreath') || s.views[0].decorPos('xwreath')) bad.push('věnec nejde sundat');
    s.decoPlace('xwreath'); if (!s.xdecoOn('xwreath') || !s.views[0].decorPos('xwreath')) bad.push('věnec nejde vystavit');
    // výzdoba na 5 místech: i kdo má všechno, vidí nejvýš 5 ozdob (3 na zdi, 2 na podlaze), bonusy platí dál, nic nestojí u stolů
    { const DC = await import('/src/core/decor.ts'), M = await import('/src/data/maps.ts'); const d0 = s.d.decor, x0 = s.d.xdeco, sl0 = s.d.dslot.slice();
      s.d.decor = ['portrait', 'boar', 'cuckoo', 'piano', 'aquarium', 'fireplace', 'sabre', 'idol']; s.d.xdeco = ['xwreath', 'xlights', 'xgifts', 'xsnowman']; delete s.d.dslot;
      const sl = s.dslots(); s.xdecoApply();
      if (sl.length !== 5 || sl.filter(Boolean).length !== 5 || new Set(sl).size !== 5 || sl.some((id, i) => DC.DKIND[id] !== DC.DSLOTS[i].k)) bad.push('5 míst: ' + sl.join(','));
      const vis = Object.keys(DC.DKIND).filter((id) => s.views[0].decorPos(id));
      if (vis.length !== 5 || vis.some((id) => !sl.includes(id))) bad.push('vidět má být 5 ozdob: ' + vis.join(','));
      // bonus dává jen vystavená ozdoba: šavle a modla se nevešly → mají je, ale bonus ne; sundaný portrét přestane přidávat výdělek
      // převod starého uložení vystaví nejcennější (Krb, Modla), ne první v pořadí (kontrola 29. 11.)
      if (!s.has('sabre') || !s.has('piano') || s.dec('sabre') || s.dec('piano') || !s.dec('portrait') || !s.dec('fireplace') || !s.dec('idol')) bad.push('bonus jen u vystavených / převod: ' + sl.join(','));
      { const a = s.pay(s.d.pubs[0], s.cards[0].def); s.d.dslot[s.d.dslot.indexOf('portrait')] = ''; const b2 = s.pay(s.d.pubs[0], s.cards[0].def); s.d.dslot[s.d.dslot.indexOf('')] = 'portrait';
        if (!(a > b2) || s.pay(s.d.pubs[0], s.cards[0].def) !== a) bad.push('sundaný portrét dál přidává výdělek'); }
      // vánoční dekorace mají vlastní bonus: stromek +20 % výdělku, jen vystavený (stromek stojící během eventu všem ho nedává)
      { s.d.dslot = ['', '', '', '', '']; const a = s.pay(s.d.pubs[0], s.cards[0].def); if (s.dec('xtree')) bad.push('stromek z eventu dává bonus bez vystavení');
        s.d.xtree = true; s.d.dslot[3] = 'xtree'; if (Math.abs(s.pay(s.d.pubs[0], s.cards[0].def) / a - 1 - s.treeBonus()) > 0.011) bad.push('stromek +20 % / +5 %: ' + s.pay(s.d.pubs[0], s.cards[0].def) / a); delete s.d.xtree; }
      const pub = M.PUB;
      for (const d of DC.DSLOTS.filter((x) => x.k === 'f')) for (const tb of pub.tables.slice(0, 6)) if (d.x + 1.1 > tb.x - 1 && d.x - 1.1 < tb.x + 3 && d.y > tb.y - 0.4 && d.y - 1.4 < tb.y + 1.2) bad.push(`místo ${d.x},${d.y} zasahuje do stolu ${tb.x},${tb.y}`);
      if (DC.slotPut(sl.slice(), 'sabre') !== -1) bad.push('šestá ozdoba se vešla');
      // vánoční dekorace z punče při plné zdi nahradí nejslabší ozdobu za coins (ta zůstane hráči), vánoční nevytlačí
      { s.d.xdeco = []; s.d.dslot = ['portrait', 'boar', 'cuckoo', 'fireplace', 'idol']; s.xdecoApply();
        s.d.xdeco.push('xwreath'); const r1 = s.decoPlace('xwreath');
        if (!r1.ok || r1.out !== 'cuckoo' || !s.dec('xwreath') || !s.has('cuckoo') || !s.views[0].decorPos('xwreath')) bad.push('věnec při plné zdi: ' + JSON.stringify(r1) + s.d.dslot.join(','));
        s.d.xdeco.push('xlights'); const r2 = s.decoPlace('xlights');
        if (!r2.ok || r2.out !== 'boar' || !s.dec('xwreath')) bad.push('světýlka při plné zdi: ' + JSON.stringify(r2));
        s.d.xdeco.push('xgifts'); s.d.dslot = ['xwreath', 'xlights', 'portrait', 'piano', 'fireplace']; const r3 = s.decoPlace('xgifts');
        if (!r3.ok || r3.out !== 'fireplace' || s.d.dslot[3] !== 'piano') bad.push('dárky: podlaha (roh drží stromek): ' + JSON.stringify(r3) + s.d.dslot.join(','));
        s.d.dslot = ['xwreath', 'xlights', 'portrait', '', '']; if (s.decoPlace('boar').ok) bad.push('ozdoba za coins vytlačila jinou'); }
      // stromek: +20 % o Vánocích, potom +5 % (event nesmí hru natrvalo zrychlit)
      if (s.treeBonus() !== ((await import('/src/core/season.ts')).season === 'xmas' ? 0.2 : 0.05)) bad.push('stromek: +20 % o Vánocích, jinak +5 %');
      s.d.decor = d0; s.d.xdeco = x0; s.d.dslot = sl0; s.xdecoApply(); }
    // punč navíc: po dopití kotlíku +0,5 % za každou další hodinu vlastního výdělku, nejvíc +20 %
    { const now = Date.now(), st = { y: 'x', s: P.PUNCH_MAX_H * 3600 - 1800, got: [], t: now - 3 * 3600e3 }; P.punchAdd(st, 3 * 3600 * 10, 10, now);
      if (st.s !== P.PUNCH_MAX_H * 3600 || Math.abs(st.x - 2.5 * 3600) > 1 || Math.abs(P.punchXPct(st) - 0.01) > 1e-9) bad.push('punč navíc: ' + st.x);
      st.x = 1000 * 3600; if (P.punchXPct(st) !== 0.2 || P.punchXPct({ got: [] }) !== 0) bad.push('punč navíc: strop +20 %'); }
    s.d.px2 = 0;
    s.punch().s = 105 * 3600; const k0 = s.d.krigle; for (const i of [2, 3, 4, 5, 6]) s.punchTake(i);
    if (s.d.krigle !== k0) bad.push('odměna dala krígly');
    if (!s.xdecoOn('xhat') || s.views[0].keeper.texture.key !== 'player_xmas') bad.push('čepice hostinského');
    s.d.xoff = ['xhat']; s.xdecoApply(); if (s.views[0].keeper.texture.key !== 'player') bad.push('čepice nejde sundat'); s.d.xoff = [];
    // stromek stojí během eventu všem, napořád jen po dopití; výzdoba má vánoční stránku s přepínači
    if (!s.xdecoOn('xtree') || s.xdecoOwn('xtree')) bad.push('stromek během eventu');
    { const lock = s.tileLock, tut = s.tabTut; s.tileLock = () => null; s.tabTut = () => {}; s.shopSub = 'decor'; s.decorPg = 1; s.openShop('shop', false);
      const tx = s.shopObjs.filter((o) => o.type === 'Text').map((o) => o.text).join('|'); if (!/145/.test(tx)) bad.push('vánoční stránka Výzdoby: ' + tx.slice(0, 80));
      s.decorPg = 0; s.shopSub = 'up'; s.closeShop(); s.tileLock = lock; s.tabTut = tut; }
    // návštěvy: koledník a Krampus přidají do kotlíku po ťuknutí, sami odejdou
    s.awayObjs.forEach((o) => o.destroy()); s.awayObjs = []; s.d.tut = -1;
    s.punch().s = 10 * 3600;
    for (const [k, secs] of [['carol', P.PUNCH_CAROL_S], ['krampus', P.PUNCH_KRAMPUS_S]]) {
      s.xvShow(k); const a = s.punch().s, sp = s.xv.spr;
      if (s.xvTap(1, sp.x, sp.y - 8) || s.xvTap(0, sp.x + 300, sp.y)) bad.push(k + ': ťuknutí vedle');
      if (!s.xvTap(0, sp.x, sp.y - 8) || s.punch().s - a !== secs || s.xv) bad.push(k + ': ťuknutí nepřidalo ' + secs);
    }
    if (s.punch().car !== 1 || s.punch().kr !== 1) bad.push('počítadlo návštěv');
    s.xvShow('krampus'); const a2 = s.punch().s;
    s.shopObjs.push(s.add.zone(0, 0, 1, 1)); s.xvTick(99); if (!s.xv) bad.push('Krampus zmizel pod otevřeným oknem'); s.shopObjs.pop().destroy();
    s.xvTick(P.PUNCH_KRAMPUS_STAY + 0.1); if (s.xv || s.punch().s !== a2) bad.push('Krampus neodešel');
    s.xvT = 0; s.night = false; s.xvTick(0.1); if (!s.xv) bad.push('návštěva nepřišla'); s.xvTick(99);
    if (!(P.PUNCH.length === 10 && P.PUNCH.every((m, i) => !i || m.h > P.PUNCH[i - 1].h))) bad.push('10 milníků');
    const L = P.PUNCH.length - 1;
    s.punch().s = P.PUNCH_MAX_H * 3600; s.punchTake(L); if (!s.d.xtree) bad.push('stromek');
    for (let i = 0; i <= L; i++) s.punchTake(i);
    if (!s.xdecoOwn('xtree')) bad.push('stromek napořád');
    if (P.punchAny(s.punch()) || s.punch().got.length !== L + 1) bad.push('vše vyzvednuto');
    // po dopití návštěvy chodí dál a dávají coins; nevyzvednutá odměna jde vybrat i po skončení eventu
    s.xvShow('carol'); { const c1 = s.d.coins, sp = s.xv.spr; if (!s.xvTap(0, sp.x, sp.y - 8) || !(s.d.coins > c1)) bad.push('návštěva po dopití nedala coins'); }
    s.punch().got = []; delete s.punchOn; if (!s.punchShow() || !s.alertRaw('tasks')) bad.push('odměna po skončení eventu propadla');
    s.punch().got = [...P.PUNCH.keys()]; if (s.punchShow()) bad.push('event vidět po skončení bez odměn');
    s.awayObjs.forEach((o) => o.destroy()); s.awayObjs = []; delete s.punchOn; s.xvTick(99); s.xvTick(99); s.d = Object.assign(s.d, JSON.parse(keep)); s.xdecoApply(); for (const k of ['punch', 'xtree', 'xdeco', 'xoff', 'px2', 'dslot']) if (!(k in JSON.parse(keep))) delete s.d[k];
    return bad;
  });
  ok('vánoční punč: body ve vlastním výdělku, milníky, odměny' + (pu.length ? ' – ' + pu.join(', ') : ''), pu.length === 0);
  // tituly a profil hostinského, Santa
  const ti = await p.evaluate(async () => {
    const TT = await import('/src/core/titles.ts'), s = game.scene.getScene('Pub'), bad = [];
    const c0 = { hyg: 0, leagueWin: false, seen: 0, guests: 20, punch: false, krampus: 0, santa: false };
    const own = [];
    if (TT.titlesSync(own, c0).length) bad.push('titul zadarmo');
    if (TT.titlesSync(own, { ...c0, hyg: 50, leagueWin: true }).join() !== 'hyg10,league,hyg50') bad.push('hygieny a liga: ' + own.join());
    if (TT.titlesSync(own, { ...c0, hyg: 50, leagueWin: true }).length || TT.titlesSync(own, c0).length || own.length !== 3) bad.push('titul se ztratil nebo zdvojil');
    if (TT.titlesSync(own, { ...c0, seen: 20, krampus: TT.KRAMPUS_GOAL, punch: true }).join() !== 'coll,krampus,punch2026') bad.push('sbírka/krampus/punč');
    if (!TT.titleText('league') || TT.titleText('nic') !== '' || TT.titleText(undefined) !== '') bad.push('text titulu');
    if (!TT.santaDay(new Date(2026, 11, 24)) || !TT.santaDay(new Date(2026, 11, 25)) || !TT.santaDay(new Date(2026, 11, 26)) || TT.santaDay(new Date(2026, 11, 23)) || TT.santaDay(new Date(2026, 11, 27)) || TT.santaDay(new Date(2026, 10, 24))) bad.push('den Santy');
    for (let w = 0; w < 40; w++) for (let tr = 1; tr <= 5; tr++) { const r = TT.rivalTitle(w, tr); if (r && (!TT.titleDef(r) || TT.titleDef(r).limited)) bad.push('titul soupeře ' + r); if (r !== TT.rivalTitle(w, tr)) bad.push('titul soupeře se mění'); }
    // ve hře: profil se vykreslí, titul jde nasadit a sundat, je vidět v Lize; Santa dá titul jen jednou
    const keep = JSON.stringify(s.d), lock = s.tileLock, tut = s.tabTut;
    s.tileLock = () => null; s.tabTut = () => {};
    s.d.titles = ['hyg10', 'league']; s.d.title = undefined;
    s.ktab = 4; s.openShop('keeper', false);
    const rows = () => s.shopObjs.filter((o) => o.type === 'Zone' && o.width > 400 && o.height < 70);
    if (rows().length !== 2) bad.push('profil: řádky k nasazení ' + rows().length);
    rows()[1].emit('pointerdown'); if (s.d.title !== 'league') bad.push('nasazení');
    if (!s.shopObjs.some((o) => o.type === 'Text' && o.text === TT.titleText('league'))) bad.push('profil neukazuje titul');
    rows()[1].emit('pointerdown'); if (s.d.title !== undefined) bad.push('sundání');
    s.d.title = 'league'; s.openShop('league', false);
    if (!s.shopObjs.some((o) => o.type === 'Text' && o.text === TT.titleText('league'))) bad.push('Liga neukazuje titul');
    s.ktab = 0; s.closeShop();
    // portrét v horní liště: jen s odemčeným Hostinským, ťuknutí otevře Profil, coins se nepřekrývají s portrétem ani s diamanty
    s.d.tut = -1; s.refresh();
    if (!s.faceUi?.zone.visible || s.coinIcon.visible) bad.push('portrét není vidět');
    else {
      s.d.coins = 999.99e30; s.refresh();
      const cb = s.coinsText.getBounds();
      if (cb.x < 70 || (s.gemLeft && cb.right > s.gemLeft)) bad.push('coins přes portrét nebo diamanty ' + Math.round(cb.x) + '–' + Math.round(cb.right));
      s.faceUi.zone.emit('pointerdown'); if (s.tab !== 'keeper' || s.ktab !== 4) bad.push('portrét neotevřel Profil');
      s.ktab = 0; s.closeShop();
    }
    s.tileLock = () => 'zamčeno'; s.refresh(); if (s.faceUi?.zone.visible || !s.coinIcon.visible) bad.push('portrét u nováčka');
    s.tileLock = () => null;
    s.punchOn = () => true; s.santaOn = () => !s.d.titles.includes('santa2026'); const ng = s.night; s.night = true;
    s.santaT = 0; s.xvTick(0.1); if (s.xv?.kind !== 'santa') bad.push('Santa nepřišel');
    else { const g0 = s.d.gems ?? 0, sp = s.xv.spr; s.xvTap(0, sp.x, sp.y - 8); if (s.d.title !== 'santa2026' || !s.d.titles.includes('santa2026') || (s.d.gems ?? 0) - g0 !== TT.SANTA_GEMS) bad.push('Santa nenadělil'); }
    s.santaT = 0; s.xvT = 1e9; s.xvTick(0.1); if (s.xv) bad.push('Santa přišel podruhé'); s.night = ng;
    delete s.punchOn; delete s.santaOn; s.tileLock = lock; s.tabTut = tut;
    const k = JSON.parse(keep); Object.assign(s.d, k); for (const x of ['titles', 'title', 'punch']) if (!(x in k)) delete s.d[x];
    return bad;
  });
  ok('tituly: získání, profil, Liga, Santa' + (ti.length ? ' – ' + ti.join(', ') : ''), ti.length === 0);
  // horní nápis nesmí ležet v řádku úkolu, ani když je lišta úkolu zrovna schovaná (po vyzvednutí úkolu se hned vrátí), ani přes ceduli stylu a truhlu
  ok('nápis nahoře: pod lištou úkolu, mimo ceduli stylu a truhlu', await S(p, (s) => {
    const q = s.qVis, hw = s.hygW; s.qVis = false; s.hygW = 0;
    s.bannerRaw('Hostinský úroveň 12! +1 bod dovedností a +5 💎', true);
    s.qVis = q; s.hygW = hw;
    const tx = s.children.list.filter((o) => o.type === 'Text' && o.depth === 450).pop(), B = tx.getBounds();
    const pillBot = s.pubTop() + 8 + 46;
    const ch = s.chestHud?.img.visible ? s.chestHud.img.getBounds() : null;
    const hit = (Z) => Math.min(B.right, Z.right) > Math.max(B.x, Z.x) && Math.min(B.bottom, Z.bottom) > Math.max(B.y, Z.y);
    const r = B.y >= pillBot + 20 && !(ch && hit(ch)) && !(s.signBot > 0 && B.right > s.signLeft && B.y < s.signBot);
    tx.destroy();
    return r;
  }));
  // 5i0) krígly: utracené dál dávají bonus výdělku (hospoda 72)
  ok('krígly: utracené dál dávají bonus', await S(p, (s) => {
    s.d.krigle = 1000; s.d.kSpent = 0;
    const all = s.kAll();
    s.openShop('krigl', false);
    for (const z of s.shopObjs.filter((o) => o.type === 'Zone').slice(2)) { if (s.d.krigle < 1000) break; z.emit('pointerdown'); z.emit('pointerup'); }
    const spent = 1000 - s.d.krigle;
    s.closeSheet?.();
    return spent > 0 && s.d.kSpent === spent && s.kAll() === all;
  }));
  // 5i2) liga: soupeř má jméno a hospodu (stejné celý týden) a sílu podle minulého týdne
  const lg2 = await S(p, (s) => {
    const L = s.league();
    const okRate = Number.isFinite(L.rate) && L.rate > 0 && L.base > 0;
    s.openShop('league', false);
    const txt = s.shopObjs.filter((o) => o.type === 'Text').map((o) => o.text).join('|');
    // jméno soupeře (dvě slova) se objeví i ve zprávě o vedení (nezávisle na jazyce)
    const ts = s.shopObjs.filter((o) => o.type === 'Text').map((o) => o.text);
    const named = ts.some((n) => / /.test(n) && n.length > 5 && ts.some((m) => m !== n && m.includes(n.split(' ')[0])));
    s.closeShop();
    return okRate && L.base > 0 && named && !!txt ? true : JSON.stringify([L, ts]);
  });
  if (lg2 !== true) console.log(lg2);
  ok('liga: soupeř se jménem, síla podle minulého týdne', lg2 === true);
  // 5i3) liga za 💎: Posila ×2 (tržba do ligy dvojnásob), Zavřít pípu (soupeř stojí), Divoká karta (prohra bez sestupu)
  const lg3 = await S(p, (s) => {
    s.d.gems = 200;
    let L = s.league(); L.tier = 3;
    s.openShop('league', false);
    for (let i = 0; i < 3; i++) { s.openShop('league', false); s.shopObjs.filter((o) => o.type === 'Zone').slice(-3)[i].emit('pointerdown'); }
    L = s.d.league;
    const spent = s.d.gems === 200 - 20 - 50 - 30;
    const m0 = L.me; s.gain(100); const boost = L.me - m0 === 200;
    const stopOn = L.stopFrom > 0 && L.wild === true;
    // druhé ťuknutí týž den nic nestojí
    s.openShop('league', false);
    for (let i = 0; i < 3; i++) { s.openShop('league', false); s.shopObjs.filter((o) => o.type === 'Zone').slice(-3)[i].emit('pointerdown'); }
    const once = s.d.gems === 100;
    s.closeShop();
    // prohra s Divokou kartou: zůstává ve 3. lize
    L.start -= 7 * 86400000; L.me = 0; L.rate = 100; s.leagueCheck();
    const stay = s.d.league.tier === 3;
    s.awayObjs.forEach((o) => o.destroy()); s.awayObjs = [];
    return spent && boost && stopOn && once && stay ? true : JSON.stringify({ spent, boost, stopOn, once, stay, g: s.d.gems });
  });
  if (lg3 !== true) console.log(lg3);
  ok('liga 💎: posila ×2, zavřená pípa, divoká karta (1× denně / týdně)', lg3 === true);
  // odemykání menu pomaleji: pivovar po 3., Chrám 6., výzdoba 10., šipky 15., liga 20. hygieně; co bylo odemčené, zůstává
  // 25. 11. 2026: těsný výsledek (±5 %) = zůstává v lize, výhra dál s odměnou
  ok('liga: těsná výhra i prohra = zůstává ve stejné lize', await S(p, (s) => {
    const one = (me) => {
      const L = s.league(); L.tier = 3; L.start -= 7 * 86400000; L.rAt = L.start + 7 * 86400000; L.rival = 1000; L.me = me;
      const g0 = s.d.gems ?? 0; s.leagueCheck(); s.awayObjs.forEach((o) => o.destroy()); s.awayObjs = [];
      return [s.d.league.tier, (s.d.gems ?? 0) - g0];
    };
    const [t1, g1] = one(1020), [t2, g2] = one(970), [t3] = one(1200);
    return (t1 === 3 && g1 === 90 && t2 === 3 && g2 === 0 && t3 === 4) || JSON.stringify([t1, g1, t2, g2, t3]);
  }) === true);
  // 25. 11. 2026 (přání uživatele): k hygieně ještě celoživotní výdělek (MENU_EARN 2e9 / 8e9 / 2,5e10 / 2,5e11 / 4e12)
  ok('menu: odemykání 1/4/11/20/30/40 hygien + výdělek, odemčené zůstává', await S(p, (s) => {
    const pr = s.d.stats.prestiges, mo = s.d.menuOpen, ea = s.d.earned; s.d.menuOpen = [];
    const at = (n, k, c = 0) => ((s.d.earned = c), (s.d.stats.prestiges = n - 1), !!s.tileLock(k)) && ((s.d.stats.prestiges = n), (s.d.earned = c * 0.9), !c || !!s.tileLock(k)) && ((s.d.earned = c), !s.tileLock(k));
    const r = at(1, 'krigl') && at(4, 'brew', 2e9) && at(11, 'temple', 8e9) && at(20, 'decor', 2.5e10) && at(30, 'darts', 2.5e11) && at(40, 'league', 4e12);
    s.d.stats.prestiges = 0; s.d.earned = 0; s.d.menuOpen = ['league']; const keep = !s.tileLock('league');
    s.d.stats.prestiges = pr; s.d.menuOpen = mo; s.d.earned = ea;
    return r && keep && !s.constructor.TILES.some((x) => x[0] === 'talis');
  }));
  // 25. 11. 2026: úkoly ve 3 řadách – zlatá týdenní výzva, žolík denní truhly, pestřejší denní úkoly, úspěchy ve Sbírce
  ok('úkoly: zlatá výzva, žolík truhly, nové denní úkoly, úspěchy ve Sbírce', await S(p, async (s) => {
    const SP = await import('/src/core/special.ts'), G = await import('/src/core/goals.ts');
    const w = s.weekly(); w.prog = w.goal; w.claimed = true; w.gp = w.goal; w.gc = false;
    s.week(w.kind, w.goal * 2); const gold = w.gp === w.goal * 3 && s.claimable();
    const g0 = s.d.gems ?? 0; s.openShop('tasks', false);
    const li = s.shopObjs.findIndex((o) => o.type === 'Text' && o.text.startsWith(`${w.goal * 3} / ${w.goal * 3}`)); s.shopObjs.slice(li).find((o) => o.type === 'Zone').emit('pointerdown');
    const paid = w.gc === true && (s.d.gems ?? 0) === g0 + G.GOLD_WEEK_GEMS;
    s.closeShop();
    const day = 86400000, now = new Date(2026, 10, 26, 12).getTime();
    const two = SP.dayKey(now - 2 * day), three = SP.dayKey(now - 3 * day);
    const joker = SP.chestDay({ day: 3, last: two }, now) === 4 && SP.chestDay({ day: 3, last: two, jk: SP.mondayKey(now) }, now) === 1 && SP.chestDay({ day: 3, last: three }, now) === 1;
    const used = SP.openChest({ day: 3, last: two }, now).st.jk === SP.mondayKey(now);
    const kinds = new Set(); for (let i = 0; i < 60; i++) G.newDaily(100, ['beer', 'darts']).tasks.forEach((k) => kinds.add(k.kind));
    const daily = kinds.has('beer') && kinds.has('darts') && kinds.size === 6;
    s.bookGrp = 5; s.openShop('book', false); const book = s.shopObjs.length > 10; s.bookGrp = 0; s.closeShop();
    return (gold && paid && joker && used && daily && book) || JSON.stringify({ gold, paid, joker, used, daily, book });
  }).then((r) => (r !== true && console.log(r), r)) === true);
  // zavřená pípa: soupeř 2 h nepřibývá (čistá funkce přes stav)
  ok('liga 💎: soupeř se zavřenou pípou stojí, po 2 h zase přibývá', await S(p, (s) => {
    const L = s.league(), now = Date.now();
    L.stopFrom = now - 1800_000; L.rAt = now - 1200_000; L.rival = 5;
    s.openShop('league', false);
    const stood = L.rival === 5;
    L.stopFrom = now - 3 * 3600_000; L.rAt = now - 1200_000;
    s.openShop('league', false);
    const runs = L.rival > 5;
    s.closeShop();
    return stood && runs;
  }));
  // 6) prestiž
  await S(p, (s) => { s.d.run = 1e8; s.d.pubs[0].st.tap.lvl = 500; s.askPrestige(); s.prestige(); });
  await p.waitForTimeout(800);
  ok('prestiž: 2 hospody a krígly', await S(p, (s) => s.d.pubs.length === 2 && s.d.krigle >= 11 && s.views.length === 2));
  ok('hvězdy: pípa na 500 = po hygieně hvězda (bod do stromu, úrovně 10× dražší za hvězdu)', await S(p, (s) => { s.mode = 1; const st = s.d.stars, n = st?.['1_tap'] ?? 0; const a = s.offer(s.d.pubs[0], s.cards[0].def).price; s.d.stars = {}; const b = s.offer(s.d.pubs[0], s.cards[0].def).price; s.d.stars = st; return n >= 1 && a >= (b - 1) * 10 ** n && s.bonusPoints() >= n; }));
  ok('prestiž: startovní kapitál a věrní manažeři', await S(p, (s) => s.d.coins >= 1000 && s.d.pubs[0].mgr === true));
  ok('prestiž: výzdoba zůstala', await S(p, (s) => s.has('portrait')));
  ok('bez chyb v konzoli', p.errors.length === 0);
  if (p.errors.length) console.log(p.errors);
  await p.close();
}
// 6a2) červená tečka zmizí po prvním otevření a znovu svítí, až přibude něco nového (Hostinský, Pivovar)
{
  const p = await page();
  ok('tečky: Hostinský svítí → po otevření zmizí → nový bod znovu svítí', await S(p, (s) => {
    s.d.tut = -1; s.d.klvl = 10; s.d.skills = []; s.d.alertSeen = {};
    const a = s.tabAlert('keeper'); s.openShop('keeper', false); s.closeShop();
    const b = s.tabAlert('keeper'); s.d.klvl = 11; const c = s.tabAlert('keeper');
    return a && !b && c;
  }));
  ok('tečky: plný Pivovar svítí, po otevření zmizí', await S(p, (s) => {
    const br = s.brew(); br.stock = 999; s.d.alertSeen = {};
    const a = s.tabAlert('brew'); s.openShop('brew', false); s.closeShop();
    return a && !s.tabAlert('brew');
  }));
  await p.close();
}
// 6a3) Rekonstrukce ★ a Kniha hostinského: úkol → kousek v hospodě, kapitola hotová → Rekonstrukce = hvězda a nový vzhled
{
  const p = await page();
  ok('Kniha hostinského: čítač úkolu, vyzvednutí přidá kousek, Rekonstrukce dá ★1 a nový vzhled Pajzlu', await S(p, async (s) => {
    const RK = await import('/src/core/reko.ts'), QS = await import('/src/core/quests.ts');
    s.d.tut = -1; s.d.stats.prestiges = 45; s.d.earned = 1e16; s.d.q = QS.QUESTS.map((q) => q.id);
    const R = s.rk(), pill = s.qCur()?.id === 'rk:t01';
    s.task('tips', 200); const counted = R.c.tips === 200 && RK.taskDone(RK.REKO_TASKS[0], s.d, R);
    s.qClaim(); const claimed = R.done.includes('t01') && s.views[0].tables.every((o) => o.frame.name === 'rka_table');
    R.done.push(...RK.chapter(1).map((k) => k.id).filter((id) => id !== 't01'));
    s.views[0].rekoRefresh(); const items = Object.keys(s.views[0].rk).length >= 5;
    s.rekoBook(); const book = s.awayObjs.length > 20; s.awayClose();
    s.askReko(); s.awayObjs.filter((o) => o.type === 'Zone').at(-1).emit('pointerdown');
    return (pill && counted && claimed && items && book) || JSON.stringify({ pill, counted, claimed, items, book });
  }).then((r) => (r !== true && console.log(r), r)) === true);
  await p.waitForTimeout(1500);
  ok('Rekonstrukce: ★1, hygiena proběhla, Pajzl má nový vzhled a další kapitola běží', await S(p, (s) => s.d.reko.star === 1 && s.d.stats.prestiges === 46 && s.views[0].bg.texture.key.startsWith('pubBgReko') && s.qCur()?.id.startsWith('rk:t0')));
  ok('★2: pátá stanice (úzká karta pod mřížkou), otevře se, vydělává a hospoda je nižší', await S(p, (s) => {
    s.d.reko.star = 2; localStorage.setItem('pubidle_save_v1', JSON.stringify(s.d)); s.scene.restart(); return true; }));
  await p.waitForTimeout(1500);
  ok('★2: karta Kulečník, otevření a výdělek', await S(p, (s) => {
    const c = s.cards.find((k) => k.def.id === 'pool' && k.pub === 0);
    s.d.coins = 1e9; s.buy(0, c.def); const opened = s.d.pubs[0].st.pool?.lvl === 1;
    const r0 = s.rate(s.d.pubs[0]); s.d.pubs[0].st.pool.auto = true; const earns = s.rate(s.d.pubs[0]) > r0;
    return (c && c.narrow && c.y + c.h <= 960 - 84 && opened && earns && s.views[0].cam.height < 444) || JSON.stringify({ c: !!c, opened, earns });
  }).then((r) => (r !== true && console.log(r), r)) === true);
  ok('★6: úkol bez kousku dá kosti a 💎, kapitola ★6 v Knize', await S(p, async (s) => {
    s.d.nightInfo = true; // kosti jen s odemčenou Kostnicí (Zkušebna K1)
    const RK = await import('/src/core/reko.ts'); const R = s.d.reko;
    R.star = 5; R.done = RK.REKO_TASKS.filter((k) => k.star <= 5).map((k) => k.id); R.c = {};
    const b0 = s.d.bones ?? 0, g0 = s.d.gems ?? 0;
    s.task('tips', 1500); const k = RK.REKO_TASKS.find((x) => x.id === 't26'); s.rekoClaim(k);
    const got = R.done.includes('t26') && (s.d.bones ?? 0) === b0 + 2000 && (s.d.gems ?? 0) > g0;
    s.rekoBook(); const book = s.awayObjs.length > 20; s.awayClose();
    return (got && book && RK.chapter(10).length === 6) || JSON.stringify({ got, book });
  }).then((r) => (r !== true && console.log(r), r)) === true);
  ok('sezónní pass: body za denní úkol, okno B, vyzvednutí zdarma, zlatá zamčená', await S(p, async (s) => {
    const SP = await import('/src/core/spass.ts');
    const before = SP.spassIdx() < 0;
    SP.SP.start = Date.now() - 86400_000; s.d.spass = undefined;
    s.spPts('daily'); const pts = s.d.spass?.pts === SP.SPASS_PTS.daily;
    s.d.spass.pts = 250; const g0 = s.d.gems ?? 0;
    s.spassWin(); const win = s.awayObjs.length > 30;
    const r = SP.spassClaim(s.d.spass, 1, false), locked = SP.spassClaim(s.d.spass, 1, true) === null;
    s.awayClose(); SP.SP.start = SP.SPASS_START;
    return (before && pts && win && r && r.gems > 0 && locked && g0 >= 0) || JSON.stringify({ before, pts, win, r, locked });
  }).then((r) => (r !== true && console.log(r), r)) === true);
  ok('★6–★10: svatba (událost), relikvie z Chrámu, zlaté stanice, trůn', await S(p, (s) => {
    const R = s.d.reko; R.star = 10;
    s.ev.start('wedding', 0); const wed = s.ev.active?.kind === 'wedding' && s.ev.active.targets.length === 1;
    for (let i = 0; i < 5; i++) s.ev.active?.targets[0].hit(); const wedDone = !s.ev.active;
    s.d.relics = []; const r1 = s.templeReward('relic', 1); const rel = s.d.relics.length === 1 && r1.length > 0;
    s.views.forEach((v) => v.rekoRefresh()); const throne = !!s.views[0].rk.throne;
    s.views[0].setGold(['tap']); const gold = s.views[0].taps.every((o) => o.getData('gold'));
    s.relicWin(); const win = s.awayObjs.length > 10; s.awayClose();
    return (wed && wedDone && rel && throne && gold && win) || JSON.stringify({ wed, wedDone, rel, throne, gold, win });
  }).then((r) => (r !== true && console.log(r), r)) === true);
  ok('bez chyb v konzoli (Rekonstrukce)', p.errors.length === 0);
  if (p.errors.length) console.log(p.errors);
  await p.close();
}
// 6b) hygiena jako skutečný hráč (lišta úkolu, VIP, styl): „Ještě ne“ hru neblokuje, po hygieně hra běží dál,
//     coins na rozjezd a průvodce novou hospodou jde dokončit (dřív zamrznutí / zaseknutí)
{
  const p = await page();
  await S(p, (s) => { s.d.tut = -1; s.tutShow(); const pb = s.d.pubs[0];
    for (const [id, l] of [['tap', 100], ['kitchen', 50], ['cellar', 50]]) pb.st[id] = { ...(pb.st[id] || {}), lvl: l, auto: true, prog: 0 };
    pb.mgr = true; s.d.run = 1e13; s.d.vip = { next: Date.now() - 1000, until: 0 }; s.vipT = 0; });
  await p.waitForTimeout(1500);
  ok('hygiena: lišta úkolu a VIP jsou vidět', await S(p, (s) => !!s.qUi && !!s.vipBar));
  await S(p, (s) => { s.askPrestige(); s.awayObjs.find((o) => o.type === 'Zone')?.emit('pointerdown'); });
  ok('hygiena: „Ještě ne“ zavře okno a hospoda reaguje', await S(p, (s) => s.awayObjs.length === 0));
  await S(p, (s) => { s.askPrestige(); s.prestige(); });
  await p.waitForTimeout(1500);
  const f0 = await p.evaluate(() => game.loop.frame);
  await p.waitForTimeout(1000);
  ok('hygiena: hra po restartu běží (nezamrzla)', (await p.evaluate(() => game.loop.frame)) > f0 + 5 && (await S(p, (s) => s.d.pubs.length === 2)));
  ok('hygiena: coins na otevření pípy a číšníky v nové hospodě', await S(p, (s) => s.d.coins >= s.restartNeed()));
  await S(p, (s) => { s.awayObjs.forEach((o) => o.destroy()); s.awayObjs = []; s.d.pubIntro = 0; });
  // průvodce jako skutečný hráč: ťuká PRSTEM přesně tam, kam ukazuje šipka (u „Dál“ na tlačítko cedule)
  for (let k = 0; k < 10; k++) {
    await p.waitForTimeout(900);
    const xy = await S(p, (s) => {
      const g = s.guideCur; if (!g) return null;
      const st = s.guideSteps(g.id)[g.i];
      let r = st.at?.();
      if (st.done === 'ok') { const z = s.guideObjs.filter((o) => o.type === 'Zone').pop(); if (z) { const bd = z.getBounds(); r = [bd.x, bd.y, bd.width, bd.height]; } }
      if (!r) return [];
      const rc = game.canvas.getBoundingClientRect(), kk = rc.width / 540;
      return [rc.left + (r[0] + r[2] / 2) * kk, rc.top + (r[1] + r[3] / 2) * kk];
    });
    if (xy === null) break;
    if (xy.length) await p.touchscreen.tap(xy[0], xy[1]);
  }
  ok('hygiena: průvodce novou hospodou dokončen ťukáním prstem', await S(p, (s) => !s.guideCur && s.d.pubs[1].st.tap.lvl > 0 && s.d.pubs[1].st.tap.auto));
  // šipka průvodce „nové v menu“ míří na tu dlaždici, kterou menu opravdu kreslí (dřív index v celém seznamu → zaseknutý průvodce)
  ok('průvodce: šipka míří na správnou dlaždici menu', await S(p, (s) => { s.closeShop(); s.openMenu(); // menu mohl nechat otevřené průvodce „nové v menu“ (openMenu přepíná)
    const r = s.menuTiles(); const keys = r.tiles.map(r.keyOf);
    const okk = keys.every((k) => { const a = s.guideSteps('tile:' + k)[1].at(); const z = a && s.shopObjs.find((o) => o.type === 'Zone' && Math.abs(o.x - a[0]) < 3 && Math.abs(o.y - a[1]) < 3 && Math.abs(o.width - a[2]) < 3); return !!z; });
    s.closeShop(); return okk; }));
  ok('bez chyb v konzoli (hygiena)', p.errors.length === 0);
  if (p.errors.length) console.log(p.errors);
  await p.close();
}
// 6b2) hlášení: průvodce visel na „NAJMI ČÍŠNÍKY“, když hráč přepnul hospodu tažením a najal číšníky dřív
{
  const p = await page();
  await S(p, (s) => { s.d.tut = -1; s.tutShow(); s.d.run = 1e13; s.d.pubs[0].st.tap.lvl = 100; s.prestige(); });
  await p.waitForTimeout(1500);
  await S(p, (s) => { s.awayObjs.forEach((o) => o.destroy()); s.awayObjs = []; s.d.pubIntro = 0; });
  await p.waitForTimeout(1500);
  // přepnutí tažením (bez události „pub:1“), koupě pípy a najmutí dřív, než o tom průvodce ví
  await S(p, (s) => { s.sel = 1; s.d.coins = 1e6; s.d.pubs[1].st.tap = { lvl: 34, auto: true, prog: 0 }; });
  await p.waitForTimeout(2500);
  ok('průvodce nové hospody: splněné kroky přeskočí (nevisí)', await S(p, (s) => !s.guideCur || s.guideSteps(s.guideCur.id)[s.guideCur.i].done === 'ok'));
  // hlášení: v kroku NAJMI ČÍŠNÍKY přepnul na jinou hospodu → šipka mířila na prázdné místo; teď na záložku té hospody
  ok('průvodce: po přepnutí hospody šipka na záložku, po návratu na tlačítko', await S(p, (s) => {
    s.d.pubs[1].st.tap = { lvl: 1, auto: false, prog: 0 }; s.guideCur = { id: 'pub2', i: 2 }; s.guideShow();
    const st = s.guideSteps('pub2')[2];
    s.selectPub(0); const a = st.at();
    s.selectPub(1); s.refresh(); const b = st.at();
    const tab = s.pubTabs[1];
    return !!a && a[0] === tab.x && a[1] === tab.y && !!b && b[1] > 400;
  }));
  ok('bez chyb v konzoli (průvodce přeskočí)', p.errors.length === 0);
  await p.close();
}
// 6c) první noc stojí, dokud hráč v průvodci neťukne na Dál
{
  const p = await page('?nightcycle=1');
  await S(p, (s) => { s.d.tut = -1; s.tutShow(); s.d.nightInfo = false; s.d.stats.prestiges = 1; s.d.dn = { lvl: 0, v2: true }; s.d.dn.shift = window.__night.switchPhase(true); s.openShop('shop', false); });
  await p.waitForTimeout(3000);
  ok('první noc: běží a průvodce čeká na zavřené menu', await S(p, (s) => s.night && !s.guideCur && s.d.guideQ.includes('night')));
  ok('první noc: zatím neubývá', await p.evaluate(() => window.__night.phaseLeft() > 59_000 * 0.99 - 1000));
  await S(p, (s) => s.closeShop());
  await p.waitForTimeout(1500);
  await S(p, (s) => s.guideEv('ok'));
  await p.waitForTimeout(2500);
  ok('první noc: po Dál běží dál', await p.evaluate(() => window.__night.phaseLeft() < 58_500));
  ok('bez chyb v konzoli (první noc)', p.errors.length === 0);
  await p.close();
}
// 6d) převod uložení: starý strom 3×5 → velký strom (úroveň podle celkového XP, body vrácené)
{
  const p = await page();
  await S(p, (s) => { delete s.d.sk2; s.d.klvl = 6; s.d.xp = 0; s.d.skills = ['v1', 'v2', 's1']; s.d.tut = -1; });
  await p.reload();
  await p.waitForFunction(() => window.game?.scene?.getScene('Pub')?.d, null, { timeout: 15000 });
  await p.waitForTimeout(300);
  ok('převod skillů: nový strom, body vrácené', await S(p, (s) => s.d.sk2 && s.d.skills.length === 0 && s.d.klvl >= 10 && s.skillPoints() === s.d.klvl - 1));
  // strom Tři cechy (25. 11. 2026): starý velký strom → body zpět, staty jako Stará pověst
  await S(p, (s) => { delete s.d.sk4; s.d.skills = ['v0', 'v1', 'v2', 'v3', 'v4']; });
  await p.reload();
  await p.waitForFunction(() => window.game?.scene?.getScene('Pub')?.d, null, { timeout: 15000 });
  await p.waitForTimeout(300);
  ok('převod na Tři cechy: body zpět, Stará pověst drží výdělek', await S(p, (s) => s.d.sk4 && s.d.skills.length === 0 && Math.abs(s.d.skOld.income - 0.006) < 1e-9 && Math.abs(s.d.skOld.tips - 0.039) < 1e-9 && s.ts().tips >= 0.039 && s.skillPoints() === s.d.klvl - 1 + s.bonusPoints()));
  ok('Stará pověst: platí to větší, ne součet', await S(p, (s) => { s.d.skills = ['vr0_1']; s.tsCache = undefined; const v = s.ts().income; s.d.skills = []; s.tsCache = undefined; return v === s.ts().income; }));
  ok('Druhý manažer: 2× za sebou, pak nabíjení', await S(p, (s) => {
    const p0 = s.d.pubs[0]; p0.mgr = true; p0.boostReady = 0; p0.boostUntil = 0; delete p0.dbl; s.d.skills = ['vcap'];
    s.useSkill(0, true); const a = p0.boostReady === p0.boostUntil;
    p0.boostUntil = 0; p0.boostReady = 0; s.useSkill(0, true); const b = p0.boostReady > p0.boostUntil;
    p0.boostUntil = 0; p0.boostReady = 0; return a && b;
  }));
  ok('Pivní dynastie, Rozjezd a Sudová loterie po hygieně', await S(p, (s) => {
    s.d.skills = ['scap', 'sc0a', 'sc2a']; s.d.tut = -1; const k0 = s.d.krigle, kn = s.kriglyNow(); s.prestige(); return true;
  }));
  await p.waitForTimeout(800);
  ok('… stanice na 25., výdělek ×5, krígly +1–3', await S(p, (s) => s.d.pubs.every((x) => (x.st.kitchen?.lvl ?? 0) >= 25 && x.mgr) && s.d.rushU > Date.now()));
  // mistrovství i offline: hodina pryč s obsluhou na pípě
  await S(p, (s) => { s.d.coins = 1e6; s.hire(0, s.cards[0].def); s.d.mast = {}; s.d.at = Date.now() - 3600_000; s.offline(); });
  ok('mistrovství roste i offline', await S(p, (s) => (s.d.mast.tap ?? 0) >= 3500));
  ok('bez chyb v konzoli (převod skillů)', p.errors.length === 0);
  if (p.errors.length) console.log(p.errors);
  await p.close();
}
// 6e) dotyky: žádné viditelné tlačítko hlavní obrazovky nesmí zakrývat neviditelný objekt; truhla jde ťuknout prstem
{
  for (const q of ['?night=0', '?pubs=3&night=0', '?night=1']) {
    const p = await page(q);
    await S(p, (s) => { s.d.tut = -1; s.tutShow(); s.d.chest = undefined; s.d.coins = 1e12; s.buy(0, s.cards[1].def); for (const c of s.cards) s.hire(0, c.def); s.d.pubs[0].mgr = true; s.chestHudDraw(); s.refresh(); });
    await p.waitForTimeout(1200);
    const bad = await S(p, (s) => {
      const cam = s.cameras.main, im = s.input.manager;
      const list = (s.input._list ?? []).filter((o) => im.inputCandidate(o, cam) && o.getBounds);
      // skutečné dotykové místo: zóna může mít neviditelně větší hitArea (fitTouch) – počítat s ní
      const hb = (o) => {
        const g = o.getBounds(), ha = o.type === 'Zone' && o.input?.hitArea;
        const r = ha ? { x: o.x - o.displayOriginX + ha.x, y: o.y - o.displayOriginY + ha.y, w: ha.width, h: ha.height } : { x: g.x, y: g.y, w: g.width, h: g.height };
        return { ...r, cx: g.centerX, cy: g.centerY, contains: (px, py) => px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h };
      };
      return list.filter((o) => {
        const bd = hb(o);
        const hits = list.filter((x) => hb(x).contains(bd.cx, bd.cy));
        return hits.some((x) => x !== o && x.depth > o.depth);
      }).map((o) => `${o.type} ${Math.round(o.x)},${Math.round(o.y)}`);
    });
    ok(`dotyky ${q}: nic zakrytého`, bad.length === 0);
    if (bad.length) console.log(bad);
    // neviditelně zvětšená dotyková místa (fitTouch): žádná dvě se nepřekrývají, nic neleze pod spodní lištu; i v Menu a Diamantech
    for (const scr of ['', "s.openShop('menu',false)", "s.spSub='gems';s.gemPage=0;s.openShop('special',false)", "s.ktab=0;s.openShop('keeper',false)"]) {
      if (scr) { await p.evaluate(`(() => { const s = game.scene.getScene('Pub'); ${scr}; })()`); await p.waitForTimeout(300); }
      const ov = await S(p, (s) => {
        const cam = s.cameras.main, im = s.input.manager, MB = 960 - 84;
        const zs = s.touchZones.filter((z) => z.active && z.input?.enabled && im.inputCandidate(z, cam)).map((z) => {
          const ha = z.input.hitArea, x = z.x - z.displayOriginX, y = z.y - z.displayOriginY;
          return { z, v: [x, y, x + z.width, y + z.height], h: [x + ha.x, y + ha.y, x + ha.x + ha.width, y + ha.y + ha.height] };
        });
        const x = (a, b) => Math.min(a[2], b[2]) - Math.max(a[0], b[0]) > 0.01 && Math.min(a[3], b[3]) - Math.max(a[1], b[1]) > 0.01;
        const out = [];
        for (let i = 0; i < zs.length; i++) {
          const a = zs[i];
          if (a.v[3] <= MB && a.h[3] > MB + 0.01) out.push(`pod lištou ${a.v.map(Math.round)}`);
          for (let j = i + 1; j < zs.length; j++) {
            const b = zs[j];
            // jen tlačítka ve stejné vrstvě (okno vs. hospoda pod ním se nepočítá)
            if (Math.abs(a.z.depth - b.z.depth) > 20) continue;
            if (!x(a.v, b.v) && x(a.h, b.h)) out.push(`překryv ${a.v.map(Math.round)} × ${b.v.map(Math.round)}`);
          }
        }
        return out;
      });
      ok(`dotyky ${q} ${scr.slice(0, 30)}: zvětšená místa se nepřekrývají`, ov.length === 0);
      if (ov.length) console.log(ov);
    }
    await S(p, (s) => s.closeShop());
    await p.waitForTimeout(200);
    if (q === '?night=0') {
      const xy = await S(p, (s) => { const z = s.chestHud.zone, rc = game.canvas.getBoundingClientRect(), k = rc.width / 540; return [rc.left + (z.x + 32) * k, rc.top + (z.y + 32) * k]; });
      await p.touchscreen.tap(xy[0], xy[1]);
      await p.waitForTimeout(400);
      ok('truhla: ťuknutí prstem otevře truhlu (rovnou, Zkušebna M3)', await S(p, (s) => !s.chestHud.zone.visible && s.tab !== 'chest'));
      // blesk (schopnost manažera): nejdřív bez manažera (tlačítko skryté), pak najmout → ťuknutí prstem spustí ×3
      await S(p, (s) => { s.closeShop(); s.d.pubs[0].mgr = false; s.d.pubs[0].boostReady = 0; s.d.pubs[0].boostUntil = 0; });
      await p.waitForTimeout(300);
      await S(p, (s) => { s.d.pubs[0].mgr = true; });
      await p.waitForTimeout(300);
      const bx = await S(p, (s) => { const b = s.skillBtns[0], rc = game.canvas.getBoundingClientRect(), k = rc.width / 540; return [rc.left + (b.x + b.w / 2) * k, rc.top + (b.y + b.h / 2) * k]; });
      await p.touchscreen.tap(bx[0], bx[1]);
      await p.waitForTimeout(300);
      ok('blesk: po najmutí manažera ťuknutí prstem spustí Šťastnou hodinu', await S(p, (s) => s.boosted(s.d.pubs[0])));
    }
    await p.close();
  }
}
// 7) offline výdělek
{
  const p = await page('?pubs=2&away=3600');
  ok('okno offline výdělku', await S(p, (s) => s.awayObjs.length > 0));
  ok('bez chyb v konzoli (offline)', p.errors.length === 0);
  await p.close();
}
// 7b) noc: stanice platí kostmi
{
  const p = await page('?night=1');
  await S(p, (s) => { s.d.tut = -1; s.d.coins = 0; s.d.pubs[0].st.tap.lvl = 30; s.manual(0, s.cards[0].def); });
  await p.waitForFunction(() => (game.scene.getScene('Pub').d.bones ?? 0) > 0, null, { timeout: 8000 }).catch(() => undefined);
  ok('noc: pípa vydělala kosti', await S(p, (s) => s.d.bones > 0 && s.d.coins === 0));
  await S(p, (s) => { s.d.bones = 1e6; s.shopSub = 'bones'; s.openShop('shop', false); s.shopObjs.filter((o) => o.type === 'Zone').find((z) => z.x === 10 && z.y > 416).emit('pointerdown'); });
  await p.waitForFunction(() => !game.scene.getScene('Pub').ossBusy, null, { timeout: 10000 }).catch(() => undefined);
  ok('noc: Kostnice – hod kostkou zvedne náhodný stat', await S(p, (s) => s.d.ossRolls === 1 && Object.values(s.d.oss ?? {}).reduce((a, b) => a + b, 0) === 1 && s.d.bones < 1e6));
  ok('bez chyb v konzoli (noc)', p.errors.length === 0);
  await p.close();
}
// 8) 3 hospody: záložky – přepnutí na 3. hospodu ukáže její výhled a karty
{
  const p = await page('?pubs=3');
  await S(p, (s) => s.selectPub(2));
  ok('3 hospody: záložka přepne hospodu', await S(p, (s) => s.sel === 2 && !s.views[0].cam.visible && s.views[2].cam.visible && s.cards.every((c) => c.pub === 2)));
  // styl hospody + zásobování: Pajzl s pípou na 50 = Pivnice a zásobuje vyšší hospody
  const r0 = await S(p, (s) => { s.d.pubs.forEach((q) => ['tap', 'kitchen', 'cellar', 'dice'].forEach((k) => (q.st[k] = { lvl: 10, auto: true, prog: 0 }))); return s.pay(s.d.pubs[2], s.cards[0].def); });
  // A4: před 1. hygienou se cedule stylu neukazuje (výhoda platí), po ní ano
  await S(p, (s) => { s.d.pubs[0].st.tap.lvl = 50; s.selectPub(0); s.refresh(); });
  ok('A4: cedule stylu až po 1. hygieně', await S(p, (s) => s.d.stats.prestiges === 0 && !s.styleSign.a.visible));
  await S(p, (s) => { s.d.stats.prestiges = 1; s.refresh(); });
  ok('styl: Pajzl je Pivnice, svítí cedule stylu (karta je bez textu – návrh 4)', await S(p, (s) => s.styleSign.a.visible));
  ok('zásobování: pípa v Žabákovi vydělává víc', await S(p, (s, r) => s.pay(s.d.pubs[2], s.cards[0].def) > r * 1.25, r0));
  await S(p, (s) => { s.d.pubs[1].st.dice.lvl = 50; s.refresh(); });
  ok('styly: 2 různé styly = +25 % všude', await S(p, (s) => s.styleSign.b.text.includes('25')));
  // průvodce: nová hospoda – záložka, nákup pípy, číšníci, rozumím
  await S(p, (s) => { s.d.tut = -1; s.d.guideQ = ['pub2']; s.d.pubs[1].st.tap = { lvl: 0, auto: false, prog: 0 }; s.selectPub(0); s.guideStart(); s.selectPub(1); });
  await p.waitForTimeout(400);
  await S(p, (s) => { s.d.coins = 1e9; s.buy(1, s.cards[0].def); s.hire(1, s.cards[0].def); });
  await p.waitForTimeout(400);
  await S(p, (s) => s.guideEv('ok'));
  ok('průvodce: nová hospoda projde a uloží se', await S(p, (s) => !s.guideCur && s.d.guides.includes('pub2') && !s.d.guideQ.length));
  ok('bez chyb v konzoli (3 hospody)', p.errors.length === 0);
  await p.close();
}
// 9) speciální nabídka: denní truhla, reklamní kampaň, VIP host
{
  const p = await page('?fakeads=1');
  await S(p, (s) => { s.d.tut = -1; s.d.coins = 1e6; s.buy(0, s.cards[1].def); s.hire(0, s.cards[0].def); s.chestHudDraw(); });
  // A4: nováček truhlu uvidí až po první události a první událost je zlatý sud (rvačka až po něm)
  ok('A4: truhla až po první události, první událost zlatý sud', await S(p, (s) => {
    const kinds = () => s.ev.host.baseKinds();
    const r = !s.chestHud.img.visible && !s.alertRaw('special') && kinds().join() === 'gold' && s.ev.next >= 150;
    s.d.stats.events = 1; s.chestHudDraw();
    return r && kinds().includes('brawl');
  }));
  ok('truhla: ikona v hospodě svítí', await S(p, (s) => s.chestHud.img.visible));
  await S(p, (s) => s.openShop('chest', false));
  ok('truhla: záložka se otevře', await S(p, (s) => s.shopObjs.length > 20));
  await p.evaluate(() => game.scene.getScene('Pub').chestOpen(false));
  ok('truhla: 1. den otevřen, ikona zmizí', await S(p, (s) => s.d.chest.day === 1 && !s.chestHud.img.visible));
  await S(p, (s) => { const y = new Date(); y.setDate(y.getDate() - 1); s.d.chest = { day: 6, last: `${y.getFullYear()}-${String(y.getMonth() + 1).padStart(2, '0')}-${String(y.getDate()).padStart(2, '0')}` }; window.k0 = s.d.krigle; s.d.stats.prestiges = Math.max(1, s.d.stats.prestiges); s.d.earned = Math.max(s.d.earned, 1e15); });
  await p.evaluate(() => game.scene.getScene('Pub').chestOpen(true));
  await S(p, (s) => { s.d.stats.prestiges = 0; window.k1 = s.d.krigle; window.c1 = s.d.coins; s.chestGive(s.chestRewAt(5), 1); s.chestGive(s.chestRewAt(1), 1); });
  ok('truhla: před 1. hygienou a první nocí místo krígel a kostí coins (Zkušebna K1)', await S(p, (s) => s.d.krigle === window.k1 && s.d.coins > window.c1));
  ok('truhla: 7. den zlatá ×2 = 6 krígel a body číšníkům', await S(p, (s) => s.d.chest.day === 7 && s.d.krigle - window.k0 === 6 && s.d.pubs[0].w.every((w) => w.xp >= 40000)));
  await S(p, (s) => { s.openShop('special', false); window.p0 = s.pay(s.d.pubs[0], s.cards[0].def); });
  await p.evaluate(() => game.scene.getScene('Pub').adWatchNow());
  ok('kampaň: výdělek ×1,22 po 1. zhlédnutí', await S(p, (s) => Math.abs(s.pay(s.d.pubs[0], s.cards[0].def) / window.p0 - 1.22) < 1e-6));
  await S(p, (s) => { s.d.vip = { next: Date.now() - 1000, until: 0 }; s.vipT = 0; });
  await p.waitForTimeout(1500);
  ok('VIP: přišel a čeká', await S(p, (s) => !!s.vipSpr && s.d.vip.until > Date.now()));
  ok('VIP: ťuknutí ho obslouží a dá výdělek', await S(p, (s) => { const e = s.d.earned; s.vipServeNow(); return !s.vipSpr && s.d.earned > e && s.d.vip.until === 0; }));
  ok('upozornění: VIP a truhla naplánované', await S(p, (s) => { const n = s.notes().map((x) => x.id); return n.includes(5) && n.includes(3); }));
  ok('upozornění: neotevřená truhla připomenuta týž den, návrat za 2 a 5 dní', await S(p, (s) => {
    const c = s.d.chest; s.d.chest = undefined;
    const now = new Date(); now.setHours(12, 0, 0, 0);
    const ns = s.notes(now.getTime()); s.d.chest = c;
    const ch = ns.find((x) => x.id === 3), b2 = ns.find((x) => x.id === 6), b5 = ns.find((x) => x.id === 7);
    return ch && ch.at === now.getTime() + 3 * 3600_000 && b2 && b5 && new Date(b2.at).getHours() === 18 && b5.at - b2.at > 2.9 * 86400_000;
  }));
  ok('bez chyb v konzoli (speciální nabídka)', p.errors.length === 0);
  await p.close();
}
// 10) diamanty a Štamgast
{
  const p = await page('?fakeshop=1');
  await S(p, (s) => { s.d.tut = -1; s.d.coins = 1e6; s.buy(0, s.cards[1].def); s.hire(0, s.cards[0].def); s.d.gems = 0; s.spSub = 'gems'; s.openShop('special', false); });
  await p.evaluate(() => game.scene.getScene('Pub').iapBuy('gems550'));
  ok('diamanty: první nákup balíčku ×2', await S(p, (s) => s.d.gems === 1100));
  await p.evaluate(() => game.scene.getScene('Pub').iapBuy('gems550'));
  ok('diamanty: druhý nákup téhož balíčku bez dvojnásobku', await S(p, (s) => s.d.gems === 1650));
  await S(p, (s) => { s.d.gems = 550; });
  ok('diamanty: časoskok 4 h dá výdělek, liga se nemění', await S(p, (s) => { const c = s.d.coins, l = s.d.league?.me ?? 0; s.gemBuy('skip4'); return s.d.coins > c && s.d.gems === 530 && (s.d.league?.me ?? 0) === l; }));
  ok('diamanty: VIP vrátný napořád', await S(p, (s) => { s.d.gems += 600; return s.gemBuy('vipdoor') && s.d.own.includes('vipdoor') && !s.gemBuy('vipdoor'); }));
  ok('diamanty: offline II až po offline I, +2 h za stupeň', await S(p, (s) => { s.d.gems = 2000; const c0 = s.offCap(); const no2 = !s.gemBuy('off2'); s.gemBuy('off1'); s.gemBuy('off2'); return no2 && s.offCap() - c0 === 4 * 3600; }));
  ok('diamanty: Pivní kronika +10 % výdělku', await S(p, (s) => { s.d.gems = 2000; const r0 = s.pay(s.d.pubs[0], s.cards[0].def); s.gemBuy('chronicle'); s.tsCache = undefined; return Math.abs(s.pay(s.d.pubs[0], s.cards[0].def) / r0 - 1.1) < 0.02; }));
  ok('diamanty: šťastná hodina hned', await S(p, (s) => { const pb = s.d.pubs[0]; pb.mgr = true; pb.boostUntil = 0; pb.boostReady = Date.now() + 3600e3; s.d.gems = 10; return s.gemBuy('hhnow') && pb.boostReady === 0 && s.d.gems === 5; }));
  await S(p, (s) => { window.p0 = s.pay(s.d.pubs[0], s.cards[0].def); });
  await p.evaluate(() => game.scene.getScene('Pub').iapBuy('pass'));
  ok('Štamgast: výdělek ×2', await S(p, (s) => Math.abs(s.pay(s.d.pubs[0], s.cards[0].def) / window.p0 - 2) < 1e-6));
  ok('Štamgast: denní diamanty jednou za den', await S(p, (s) => { const g = s.d.gems; s.passClaim(); s.passClaim(); return s.d.gems === g + 20; }));
  await S(p, (s) => { s.d.vip = { next: Date.now() - 1000, until: Date.now() - 10 }; s.vipT = 0; window.e0 = s.d.earned; });
  await p.waitForTimeout(800);
  ok('VIP vrátný obslouží nestihnutého VIP', await S(p, (s) => s.d.earned > window.e0));
  for (const sub of ['offer', 'gems', 'pass']) {
    await S(p, (s, x) => { s.spSub = x; s.openShop('special', false); }, sub);
    ok(`speciální nabídka: záložka ${sub}`, await S(p, (s) => s.shopObjs.length > 15));
  }
  // lákadla: startovní balíček, vánoční balík, video za coins
  ok('startovní balíček: až od hygieny bez odemykání', await S(p, (s) => s.starterFrom() >= 1));
  await S(p, (s) => { s.closeShop(); s.d.offers = { starterAt: Date.now() }; s.d.gems = 0; s.d.own = (s.d.own ?? []).filter((x) => x !== 'lookLivery'); window.pu = s.d.pass?.until ?? 0; s.spSub = 'offer'; s.openShop('special', false); });
  ok('startovní balíček: karta v Nabídce', await S(p, (s) => s.shopObjs.some((o) => o.text === s.bundleTitle('starter'))));
  await p.evaluate(() => game.scene.getScene('Pub').iapBuy('starter'));
  ok('startovní balíček: 300 💎, livreje, +3 dny Štamgasta, jen jednou', await S(p, (s) => s.d.gems === 300 && s.d.own.includes('lookLivery') && s.d.pass.until - Math.max(Date.now(), window.pu) > 2.9 * 86400e3 && s.d.offers.bought.includes('starter')));
  await S(p, (s) => { s.closeShop(); s.offerPop('xmas'); });
  ok('vánoční balík: okno nabídky', await S(p, (s) => s.awayObjs.length > 8));
  await S(p, (s) => s.awayClose());
  await S(p, (s) => { s.d.tut = -1; s.d.coins = 0; s.d.offers.vid = undefined; s.constructor.coinChipAt = 0; s.totalRate = () => 0; s.closeShop(); s.refresh(); const c = s.cards[0]; c.buy.zone.emit('pointerdown'); });
  ok('video za coins: ťuk na nákup bez coins nabídne video', await S(p, (s) => !!s.coinChip));
  await p.evaluate(() => game.scene.getScene('Pub').coinVid());
  ok('video za coins: +30 min výdělku, počítá se denní limit', await S(p, (s) => s.d.coins > 0 && s.d.offers.vid.n === 1 && !s.coinChip));
  // lákadla 5–7: předplatné, denní video výzva, nabídka po milníku
  await S(p, (s) => { s.d.offers.ms = undefined; s.msStart('pub2'); });
  ok('milník: nová hospoda spustí nabídku na 24 h', await S(p, (s) => s.d.offers.ms?.id === 'pub2' && s.bundleTitle('milestone').length > 3));
  await S(p, (s) => { window.g0 = s.d.gems; window.c0 = s.d.coins; });
  await p.evaluate(() => game.scene.getScene('Pub').iapBuy('milestone'));
  ok('milník: balík dá 500 💎 a výdělek, druhý stejný milník už ne', await S(p, (s) => { s.msStart('pub2'); return s.d.gems === window.g0 + 500 && s.d.coins > window.c0 && s.d.offers.bought.includes('ms:pub2') && s.d.offers.ms.id === 'pub2'; }));
  await S(p, (s) => { s.d.offers.vc = undefined; window.g1 = s.d.gems; });
  for (let i = 0; i < 5; i++) await p.evaluate(() => game.scene.getScene('Pub').rewarded());
  ok('video výzva: 5 videí = vyzvednout 3 💎, jen jednou denně', await S(p, (s) => { s.vcClaim(); s.vcClaim(); return s.d.gems === window.g1 + 3 && s.d.offers.vc.got; }));
  await p.evaluate(() => game.scene.getScene('Pub').iapBuy('passsub'));
  ok('předplatné: Štamgast běží a jde spravovat', await S(p, (s) => s.d.pass.sub && s.d.pass.until > Date.now() + 86400e3));
  await S(p, (s) => { s.spSub = 'pass'; s.openShop('special', false); });
  ok('předplatné: záložka Štamgast bez chyb', await S(p, (s) => s.shopObjs.length > 10));
  ok('video za coins: bublina nejvýš 1× za 5 min', await S(p, (s) => { s.d.coins = 0; s.refresh(); s.cards[0].buy.zone.emit('pointerdown'); return !s.coinChip; }));
  ok('bez chyb v konzoli (diamanty)', p.errors.length === 0);
  await p.close();
}
await b.close();
await server.close();
console.log(fails ? `\n${fails} testů selhalo` : '\nvšechny testy prošly');
process.exit(fails ? 1 : 0);
