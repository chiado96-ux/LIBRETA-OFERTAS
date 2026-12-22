// Buscador a pantalla completa con cuadrícula de filtros. Ejecutar: node tests/buscar.js
const { chromium } = require('playwright'); const path = require('path');
(async () => { const b = await chromium.launch(); let F = 0; const ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) F++; };
  for (const [w, hh] of [[320, 640], [390, 844], [1280, 800]]) {
    const ctx = await b.newContext({ viewport: { width: w, height: hh } }); await ctx.route(/open-meteo|nominatim|tile\./, r => r.abort());
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.goto('file://' + path.resolve(__dirname, '..', 'index.html'));
    await p.click('#users [data-u="JOSE"]'); for (const k of '5555') await p.click(`#pad button:text-is("${k}")`); await p.click('#bienvenida'); await p.waitForTimeout(300);
    await p.evaluate(() => { const mk = d => Object.assign(nuevaOferta(), d); ofertas.length = 0;
      ofertas.push(mk({ empresa: 'ALFA SL', poblacion: 'Girona', empresaTipo: 'DICIMO', enviada: true, resultado: 'ganado', scrap: true }), mk({ empresa: 'BETA SA', poblacion: 'Salt', empresaTipo: 'RVERD', estado: 'no', resultado: 'perdido', motivo: 'Precio' }), mk({ empresa: 'GAMMA SL', poblacion: 'Figueres', visitas: ['2026-12-22'] }));
      save(true); idx = 0; render(); });
    await p.click('#btnSearch'); await p.waitForSelector('#mSearch.open'); await p.waitForTimeout(250);
    const g = await p.evaluate(() => { const s = document.querySelector('#mSearch').getBoundingClientRect(); const vw = innerWidth;
      const apps = [...document.querySelectorAll('#mSearch .app')]; return { full: Math.abs(s.width - vw) <= 1 && Math.abs(s.height - innerHeight) <= 1, n: apps.length,
        dentro: apps.every(a => { const r = a.getBoundingClientRect(); return r.left >= 0 && r.right <= vw; }), lbl: apps.every(a => { const l = a.querySelector('.lbl'); return l.scrollWidth <= l.clientWidth + 1; }),
        foco: document.activeElement && document.activeElement.id === 'q', res: document.querySelectorAll('#results li[data-i]').length }; });
    const alto = await p.$eval('#q', e => e.getBoundingClientRect().height); ok(alto >= 48, `${w}px: la caja de búsqueda no se aplasta (${Math.round(alto)}px)`);
    ok(g.full && g.n === 15, `${w}px: pantalla completa con 15 filtros en iconos`);
    ok(g.dentro && g.lbl, `${w}px: iconos y nombres caben sin cortarse`);
    ok(!g.foco, `${w}px: no salta el teclado al abrir`);
    ok(g.res === 3, `${w}px: lista todos los clientes (${g.res})`);
    if (w === 390 || w === 1280) await p.screenshot({ path: `/tmp/buscar-${w}.png` });
    await p.click('#fEstado [data-e="ganado"]'); ok(await p.locator('#results li[data-i]').count() === 1 && (await p.textContent('#sFiltrosN')) === '1', `${w}px: filtro Ganadas + contador`);
    await p.click('#fTipo [data-t="RVERD"]'); ok(await p.locator('#results li[data-i]').count() === 0 && (await p.textContent('#sFiltrosN')) === '2', `${w}px: se combinan filtros`);
    await p.click('#fScrap'); await p.click('#fTipo [data-t="DICIMO"]');
    ok(await p.locator('#fScrap.on').count() === 1 && await p.locator('#results li[data-i]').count() === 1, `${w}px: scrap no se desmarca al cambiar de empresa`);
    await p.click('#fLimpiar'); ok(await p.locator('#results li[data-i]').count() === 3 && (await p.textContent('#sFiltrosN')) === '', `${w}px: limpiar filtros`);
    await p.fill('#q', 'beta'); await p.dispatchEvent('#q', 'input');
    ok(await p.locator('#sFiltros').isHidden() && await p.locator('#results li[data-i]').count() === 1, `${w}px: al escribir se pliegan los filtros y busca`);
    if (w === 390) await p.screenshot({ path: '/tmp/buscar-escribiendo.png' });
    await p.click('#sFiltrosBtn'); ok(await p.locator('#sFiltros').isVisible(), `${w}px: "Filtros" los vuelve a mostrar`);
    await p.click('#results li[data-i]'); ok(!(await p.locator('#mSearch.open').count()) && /BETA SA/.test(await p.textContent('#title')), `${w}px: tocar un resultado abre la oferta`);
    ok(errs.length === 0, `${w}px: sin errores ${errs.join('|')}`); await ctx.close(); }
  await b.close(); console.log(F ? F + ' FALLOS' : 'OK'); process.exit(F ? 1 : 0); })();
