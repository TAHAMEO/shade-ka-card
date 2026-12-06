/* Render canvas artwork in headless Chromium.
   node render.js <scene.js> <out_dir> [only]
   scene.js must define  window.LAYERS = { name: { w, h, draw(g, F) }, ... }  */
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
(async () => {
  const [scene, out, only] = process.argv.slice(2);
  fs.mkdirSync(out, { recursive: true });
  const b = await chromium.launch();
  const pg = await b.newPage();
  pg.on('pageerror', e => { console.error('pageerror', e.message); process.exitCode = 1; });
  pg.on('console', m => { if (m.type() === 'error') console.error(m.text()); });
  await pg.setContent('<!doctype html><body></body>');
  // images the scenes may draw (the seal artwork rendered by seal.py)
  const B = path.join(__dirname, '..', '..', 'assets', 'b');
  const imgs = {};
  for (const [k, f] of [['seal', 'seal.webp'], ['sealgroup', 'seal-group.webp']]) {
    if (fs.existsSync(path.join(B, f))) imgs[k] = 'data:image/webp;base64,' + fs.readFileSync(path.join(B, f)).toString('base64');
  }
  await pg.evaluate(async (imgs) => {
    window.IMG = {};
    await Promise.all(Object.keys(imgs).map(k => new Promise(r => { const i = new Image(); i.onload = () => { window.IMG[k] = i; r(); }; i.onerror = r; i.src = imgs[k]; })));
  }, imgs);
  // web fonts a scene may letter with (e.g. the venue sign)
  const FD = path.join(__dirname, '..', '..', 'assets', 'fonts');
  const faces = [['Cinzel', 'cinzel.woff2', '400 700'], ['Pinyon Script', 'pinyon.woff2', '400']]
    .filter(f => fs.existsSync(path.join(FD, f[1])))
    .map(f => `@font-face{font-family:'${f[0]}';src:url(data:font/woff2;base64,${fs.readFileSync(path.join(FD, f[1])).toString('base64')}) format('woff2');font-weight:${f[2]}}`);
  await pg.addStyleTag({ content: faces.join('\n') });
  await pg.evaluate(async () => { await Promise.all([document.fonts.load('600 30px Cinzel'), document.fonts.load('40px "Pinyon Script"')]); });
  await pg.addScriptTag({ content: fs.readFileSync(path.join(__dirname, 'flora.js'), 'utf8') });
  await pg.addScriptTag({ content: fs.readFileSync(scene, 'utf8') });
  const names = await pg.evaluate(() => Object.keys(window.LAYERS));
  for (const n of names) {
    if (only && !only.split(',').includes(n)) continue;
    const t = Date.now();
    const data = await pg.evaluate((n) => {
      const L = window.LAYERS[n];
      const c = document.createElement('canvas'); c.width = L.w; c.height = L.h;
      const g = c.getContext('2d');
      L.draw(g, window.Flora, L.w, L.h);
      return c.toDataURL('image/png');
    }, n);
    fs.writeFileSync(path.join(out, n + '.png'), Buffer.from(data.split(',')[1], 'base64'));
    console.log(n, Date.now() - t, 'ms');
  }
  await b.close();
})();
