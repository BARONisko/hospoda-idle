// Obrázek funkce 1024×500 do Google Play ve 12 jazycích: node tools/obchod-banner.mjs
// Vzhled jako dosavadní banner (tmavé pozadí, ikona se zlatou září, žlutý název), jen aktuální název hry.
// Bez výzvy „Download now“ a bez „Free“ (Google je ve grafice nedoporučuje).
import { chromium } from 'playwright-core';
import fs from 'fs';
const OUT = 'docs/play/banner';
const SUB = {
  'en-US': 'Build the pub of your dreams · Plays offline',
  'cs-CZ': 'Postav hospodu svých snů · Hraje se i offline',
  'de-DE': 'Bau die Kneipe deiner Träume · Auch offline',
  'es-ES': 'Construye el bar de tus sueños · Sin conexión',
  'fr-FR': 'Bâtis le bar de tes rêves · Jouable hors ligne',
  'ja-JP': '夢の酒場をつくろう · オフライン対応',
  'ko-KR': '꿈의 술집을 만들어 보세요 · 오프라인 지원',
  'pl-PL': 'Zbuduj knajpę swoich marzeń · Działa offline',
  'pt-BR': 'Construa o bar dos seus sonhos · Funciona offline',
  'ru-RU': 'Построй паб своей мечты · Работает офлайн',
  'tr-TR': 'Hayalindeki meyhaneyi kur · Çevrimdışı oynanır',
  'zh-CN': '打造你梦想中的酒馆 · 支持离线游玩',
};
const icon = fs.readFileSync(`${OUT}/ikona-pub.png`).toString('base64');
const b = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome' });
const p = await b.newPage({ viewport: { width: 1024, height: 500 }, deviceScaleFactor: 1 });
for (const [lang, sub] of Object.entries(SUB)) {
  const title = fs.readFileSync(`docs/play/listing/${lang}.md`, 'utf8').match(/^TITLE: (.+)$/m)[1].trim();
  const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  await p.setContent(`<html><head><style>
    body{margin:0;width:1024px;height:500px;overflow:hidden;position:relative;
      background:radial-gradient(ellipse 60% 70% at 50% 30%, #4a3d78 0%, #2a2350 45%, #15122b 100%);
      font-family:'DejaVu Sans','IPAGothic','WenQuanYi Zen Hei',sans-serif;}
    .glow{position:absolute;left:50%;top:150px;width:420px;height:300px;transform:translate(-50%,-50%);
      background:radial-gradient(ellipse at center, rgba(255,190,70,.38) 0%, rgba(255,170,60,.14) 40%, rgba(255,170,60,0) 70%);}
    img{position:absolute;left:50%;top:60px;width:184px;height:184px;transform:translateX(-50%);
      image-rendering:pixelated;border-radius:34px;box-shadow:0 10px 30px rgba(0,0,0,.45);}
    .t{position:absolute;left:40px;right:40px;top:284px;text-align:center;white-space:nowrap;
      font-weight:bold;font-size:52px;color:#f5cf4a;text-shadow:0 4px 0 #1a1530,0 0 24px rgba(0,0,0,.5);}
    .s{position:absolute;left:40px;right:40px;top:366px;text-align:center;white-space:nowrap;
      font-size:26px;color:#d9d3ee;text-shadow:0 2px 0 #1a1530;}
  </style></head><body><div class="glow"></div><img src="data:image/png;base64,${icon}">
  <div class="t">${esc(title)}</div><div class="s">${esc(sub)}</div></body></html>`);
  await p.evaluate(() => { for (const el of document.querySelectorAll('.t,.s')) { let f = parseFloat(getComputedStyle(el).fontSize); while (el.scrollWidth > el.clientWidth && f > 12) el.style.fontSize = (f -= 1) + 'px'; } });
  await p.screenshot({ path: `${OUT}/${lang}.png` });
  console.log(lang, title);
}
await b.close();
fs.copyFileSync(`${OUT}/en-US.png`, 'docs/play/obrazek-1024x500.png');
