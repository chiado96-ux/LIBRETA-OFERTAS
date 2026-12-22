// Menú ⋮ como pantalla de inicio (cuadrícula de iconos). Ejecutar: node tests/menu.js
const { chromium } = require('playwright'); const path = require('path');
(async () => { const b = await chromium.launch(); let F = 0; const ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) F++; };
  for (const [w, hgt] of [[320, 640], [360, 740], [390, 844], [768, 1024], [1280, 800]]) {
    const ctx = await b.newContext({ viewport: { width: w, height: hgt } }); await ctx.route(/open-meteo|nominatim|tile\./, r => r.abort());
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.goto('file://' + path.resolve(__dirname, '..', 'index.html'));
    await p.click('#users [data-u="MARI CARMEN"]'); for (const k of '4444') await p.click(`#pad button:text-is("${k}")`); await p.click('#bienvenida'); await p.waitForTimeout(300);
    await p.click('#btnMenu'); await p.waitForSelector('#mMenu.open'); await p.waitForTimeout(300);
    const g = await p.evaluate(() => { const apps = [...document.querySelectorAll('#mMenu .app')]; const vw = innerWidth, vh = innerHeight;
      const r = apps.map(a => a.getBoundingClientRect()); const s = document.querySelector('#mMenu').getBoundingClientRect();
      return { n: apps.length, dentro: r.every(x => x.left >= 0 && x.right <= vw && x.bottom <= vh + 1), cols: new Set(r.map(x => Math.round(x.top))).size, full: Math.abs(s.width - vw) <= 1 && Math.abs(s.height - vh) <= 1,
        lbl: apps.every(a => { const l = a.querySelector('.lbl'); return l.scrollWidth <= l.clientWidth + 1; }), quien: document.querySelector('#lQuien').textContent }; });
    ok(g.n === 12 && g.full, `${w}px: pantalla completa con 12 iconos`);
    ok(g.dentro, `${w}px: todos los iconos caben sin desplazarse (${g.cols} filas)`);
    ok(g.lbl, `${w}px: ningún nombre se corta`);
    ok(g.quien === 'Hola, Mari Carmen', `${w}px: saludo "${g.quien}"`);
    if (w === 390 || w === 1280) await p.screenshot({ path: `/tmp/menu-${w}.png` });
    // cada icono sigue haciendo su función
    await p.click('#btnTodas'); ok(await p.locator('#mTodas.open').count() === 1 && !(await p.locator('#mMenu.open').count()), `${w}px: "Todas las ofertas" abre y cierra el menú`);
    await p.click('#mTodas [data-close]');
    await p.click('#btnMenu'); await p.click('#btnRapport'); ok(await p.locator('#mRapport.open').count() === 1, `${w}px: "Rapport semanal" abre`);
    await p.click('#mRapport [data-close]');
    await p.click('#btnMenu'); await p.click('#mMenu [data-close]'); ok(!(await p.locator('#mMenu.open').count()), `${w}px: se cierra con ✕`);
    ok(errs.length === 0, `${w}px: sin errores ${errs.join('|')}`); await ctx.close(); }
  await b.close(); console.log(F ? F + ' FALLOS' : 'OK'); process.exit(F ? 1 : 0); })();
