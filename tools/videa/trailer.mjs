// Upoutávka do Google Play (YouTube, 1920×1080, ~19 s), anglicky, s aktuálním názvem hry.
// Postup: node tools/videa/rec-hi.mjs day,night,gold,darts,temple,away (záznamy do /tmp/claude-0/vid/hi),
// převést na 30 fps do /tmp/claude-0/vid/cfr/t_<jméno>.mp4, python3 tools/videa/hudba.py /tmp/claude-0/vid/music/trailer.wav 150 12,
// pak node tools/videa/trailer.mjs <výstup.mp4>
import { chromium } from 'playwright-core';
import { execFileSync } from 'child_process';
import fs from 'fs';
const OUT = process.argv[2] ?? '/tmp/claude-0/vid/out/trailer.mp4';
const V = '/tmp/claude-0/vid', T = `${V}/trailer`; fs.mkdirSync(T, { recursive: true }); fs.mkdirSync(V + '/out', { recursive: true });
const TITLE = 'P.U.B. Idle: Pub & Bar Tycoon';
const SCENES = [
  ['day', 1.0, 'Build the pub of your dreams', 'Pour beer, hire staff, upgrade everything'],
  ['day', 13.2, 'Open new pubs', 'From a shabby dive to a swamp bar'],
  ['night', 1.0, 'Night shift with monsters', 'Vampires, skeletons and worse'],
  ['gold', 0.4, 'Tap the golden barrels', 'Bonus coins for quick fingers'],
  ['darts', 3.0, 'Play darts for prizes', 'Beat the regulars at 301'],
  ['temple', 1.0, 'Fight Cthulhu on weekends', 'Yes, really'],
  ['away', 2.2, 'It earns while you sleep', 'Collect your coins when you come back'],
];
const SD = 2.0, ID = 2.2, ED = 2.8;
const icon = fs.readFileSync('docs/play/banner/ikona-pub.png').toString('base64');
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const BG = `radial-gradient(ellipse 70% 80% at 50% 40%, #6b4423 0%, #3f2614 55%, #1f130b 100%)`;
const CSS = `body{margin:0;width:1920px;height:1080px;overflow:hidden;position:relative;background:${BG};font-family:'DejaVu Sans',sans-serif;}
  .ic{position:absolute;left:50%;transform:translateX(-50%);width:300px;height:300px;image-rendering:pixelated;border-radius:56px;box-shadow:0 0 90px rgba(255,190,70,.45),0 16px 40px rgba(0,0,0,.5);}
  .c{position:absolute;left:0;right:0;text-align:center;white-space:nowrap;}
  .y{color:#f5cf4a;font-weight:bold;text-shadow:0 6px 0 #1a0f08;} .w{color:#f3e6d0;text-shadow:0 3px 0 #1a0f08;}
  .pill{display:inline-block;padding:14px 44px;border-radius:999px;font-weight:bold;}`;
const b = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome' });
const p = await b.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
const card = async (file, body) => { await p.setContent(`<html><head><style>${CSS}</style></head><body>${body}</body></html>`); await p.screenshot({ path: `${T}/${file}`, omitBackground: true }); };
const ICON = (top) => `<img class="ic" style="top:${top}px" src="data:image/png;base64,${icon}">`;
await card('intro.png', `${ICON(170)}<div class="c y" style="top:520px;font-size:120px">P.U.B. Idle</div>
  <div class="c w" style="top:675px;font-size:60px">Pub &amp; Bar Tycoon</div>
  <div class="c" style="top:800px"><span class="pill" style="background:#8e2f1c;color:#ffe7b8;font-size:40px">The legendary P.U.B. – now an idle game for mobile</span></div>`);
await card('end.png', `${ICON(150)}<div class="c y" style="top:510px;font-size:96px">${esc(TITLE)}</div>
  <div class="c w" style="top:650px;font-size:50px">Build the pub of your dreams · Plays offline</div>
  <div class="c" style="top:780px"><span class="pill" style="background:#f5cf4a;color:#2a1a0e;font-size:52px">Get it on Google Play</span></div>`);
for (const [i, [, , h, s]] of SCENES.entries()) await card(`s${i}.png`, `
  <div style="position:absolute;left:250px;top:42px;width:556px;height:988px;border-radius:44px;background:#16100c;box-shadow:0 20px 60px rgba(0,0,0,.6)"></div>
  <div style="position:absolute;left:900px;right:80px;top:0;bottom:0;display:flex;flex-direction:column;justify-content:center">
  <div class="y" style="font-size:84px;line-height:1.1">${esc(h)}</div><div class="w" style="font-size:44px;margin-top:28px">${esc(s)}</div></div>`);
await b.close();
const ff = (args) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...args], { stdio: 'inherit' });
const segs = [];
const still = (name, png, dur) => { const o = `${T}/${name}.mp4`;
  ff(['-loop', '1', '-i', `${T}/${png}`, '-t', String(dur), '-vf', `scale=1920:1080,zoompan=z='1+0.0006*on':x='iw/2-iw/zoom/2':y='ih/2-ih/zoom/2':d=1:s=1920x1080:fps=30,format=yuv420p`, '-c:v', 'libx264', '-crf', '17', '-preset', 'fast', o]); segs.push(o); };
still('intro', 'intro.png', ID);
SCENES.forEach(([clip, ss], i) => { const o = `${T}/s${i}.mp4`;
  ff(['-loop', '1', '-i', `${T}/s${i}.png`, '-ss', String(ss), '-i', `${V}/cfr/t_${clip}.mp4`, '-filter_complex',
    `[1:v]setpts=PTS-STARTPTS,scale=540:960:flags=neighbor,fps=30[g];[0:v]scale=1920:1080,fps=30[bg];[bg][g]overlay=258:56:shortest=1,format=yuv420p,fade=t=in:st=0:d=0.15[v]`,
    '-map', '[v]', '-t', String(SD), '-c:v', 'libx264', '-crf', '17', '-preset', 'fast', o]); segs.push(o); });
still('end', 'end.png', ED);
fs.writeFileSync(`${T}/list.txt`, segs.map((s) => `file '${s}'\n`).join(''));
ff(['-f', 'concat', '-safe', '0', '-i', `${T}/list.txt`, '-c', 'copy', `${T}/video.mp4`]);
const d = ID + ED + SD * SCENES.length;
ff(['-i', `${T}/video.mp4`, '-i', `${V}/music/trailer.wav`, '-filter_complex', `[1:a]atrim=0:${d},afade=t=out:st=${d - 1}:d=1,volume=0.85[a]`,
  '-map', '0:v', '-map', '[a]', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-shortest', '-movflags', '+faststart', OUT]);
console.log('hotovo', OUT, d.toFixed(1), 's');
