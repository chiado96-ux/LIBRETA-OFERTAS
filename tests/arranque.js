// Pantalla de arranque MARRONATOR y bienvenida original. Ejecutar: node tests/arranque.js
const { chromium } = require('playwright'); const path = require('path');
(async () => { const b = await chromium.launch(); let F = 0; const ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) F++; };
  for (const [w, hh] of [[320, 640], [390, 844], [1280, 800]]) {
    const ctx = await b.newContext({ viewport: { width: w, height: hh } }); await ctx.route(/open-meteo|nominatim|tile\./, r => r.abort());
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
    const t0 = Date.now(); await p.goto('file://' + path.resolve(__dirname, '..', 'index.html'));
    ok(await p.locator('#arranque').isVisible(), `${w}px: al abrir sale la pantalla MARRONATOR`);
    await p.waitForTimeout(1000);   // esperar a que el robot termine de crecer
    const g = await p.evaluate(() => { const e = document.querySelector('#arranque'); const r = e.getBoundingClientRect(); const t = document.createRange(); t.selectNodeContents(e.querySelector('.ar-marca')); const x = t.getBoundingClientRect();
      const img = e.querySelector('.ar-img'); return { full: Math.abs(r.width - innerWidth) <= 1 && Math.abs(r.height - innerHeight) <= 1, titulo: x.left >= 4 && x.right <= innerWidth - 4, img: img.naturalWidth, iw: img.getBoundingClientRect().width / Math.min(innerWidth, innerHeight) }; });
    ok(g.full && g.titulo, `${w}px: pantalla completa y el título cabe`);
    ok(g.img === 720 && g.iw > 0.5, `${w}px: el robot sale grande (${Math.round(g.iw * 100)}% del ancho)`);
    await p.waitForSelector('#arranque', { state: 'hidden', timeout: 4000 }); const dur = (Date.now() - t0) / 1000;
    ok(dur < 3.5, `${w}px: se quita sola enseguida (${dur.toFixed(1)} s)`);
    await p.click('#users [data-u="JOSE"]'); for (const k of '5555') await p.click(`#pad button:text-is("${k}")`);
    ok(await p.locator('#bienvenida').isVisible() && !(await p.locator('#bienvenida .bv-marca').count()), `${w}px: la bienvenida del código queda como antes (sin título)`);
    await p.click('#bienvenida'); await p.waitForSelector('#bienvenida', { state: 'hidden' });
    // con un toque también se quita
    await p.reload(); await p.click('#arranque'); await p.waitForSelector('#arranque', { state: 'hidden', timeout: 1500 }); ok(true, `${w}px: con un toque se quita al momento`);
    ok(errs.length === 0, `${w}px: sin errores ${errs.join('|')}`); await ctx.close(); }
  await b.close(); console.log(F ? F + ' FALLOS' : 'OK'); process.exit(F ? 1 : 0); })();
