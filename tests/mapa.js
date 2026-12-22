// Pruebas del mapa de clientes y de Ganado/Perdido/Visitado. Ejecutar: node tests/mapa.js
const { chromium } = require('playwright'); const path = require('path');
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mN89+7dfwAJXgPdLqfTxQAAAABJRU5ErkJggg==', 'base64');
(async () => { const b = await chromium.launch(); let F = 0; const ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) F++; };
  for (const w of [360, 390, 1100]) {
    const ctx = await b.newContext({ viewport: { width: w, height: 844 }, geolocation: { latitude: 41.99, longitude: 2.83 }, permissions: ['geolocation'] });
    await ctx.route(/open-meteo/, r => r.abort());
    await ctx.route(/tile\.openstreetmap/, r => r.fulfill({ contentType: 'image/png', body: PNG }));
    const pedidas = [];
    await ctx.route(/nominatim\.openstreetmap\.org\/search/, r => { const q = new URL(r.request().url()).searchParams.get('q'); pedidas.push(q);
      const tabla = { 'Girona': [41.98, 2.82], 'Figueres': [42.27, 2.96], 'Salt': [41.97, 2.79] };
      const k = Object.keys(tabla).find(k => q.includes(k)); const noCalle = /Inventada/.test(q);
      r.fulfill({ contentType: 'application/json', body: JSON.stringify(k && !noCalle ? [{ lat: String(tabla[k][0]), lon: String(tabla[k][1]) }] : (noCalle && /^17600/.test(q) ? [{ lat: '42.267', lon: '2.961' }] : [])) }); });
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.goto('file://' + path.resolve(__dirname, '..', 'index.html'));
    await p.click('#users [data-u="JOSE"]'); for (const k of '5555') await p.click(`#pad button:text-is("${k}")`); await p.click('#bienvenida'); await p.waitForTimeout(400);
    await p.evaluate(() => { const mk = (d) => Object.assign(nuevaOferta(), d);
      ofertas.length = 0;
      ofertas.push(mk({ empresa: 'GANADA SL', calle: 'Carrer Nou', numero: '1', cp: '17001', poblacion: 'Girona', provincia: 'Girona', resultado: 'ganado', visitas: ['2026-12-20'] }));
      ofertas.push(mk({ empresa: 'PENDIENTE SA', calle: 'Av. Catalunya', cp: '17190', poblacion: 'Salt', provincia: 'Girona' }));
      ofertas.push(mk({ empresa: 'GPS SL', geo: { lat: 42.0, lon: 2.85 }, visitas: ['2026-12-21'], enviada: true }));
      ofertas.push(mk({ empresa: 'APROX SL', calle: 'Carrer Inventada', cp: '17600', poblacion: 'Figueres', provincia: 'Girona', resultado: 'perdido', motivo: 'Precio' }));
      ofertas.push(mk({ empresa: 'SIN DIRECCION SL' }));
      save(true); idx = 0; render(); });
    // entrada desde "Todas las ofertas"
    await p.click('#btnMenu'); await p.click('#btnTodas'); await p.click('#todasMapa');
    await p.waitForSelector('#mapaOver.on'); await p.waitForSelector('.leaflet-container');
    await p.waitForFunction(() => document.querySelectorAll('#mapaClientes .leaflet-marker-icon').length === 4, null, { timeout: 15000 });
    ok(true, `${w}px: 4 clientes situados (el que no tiene dirección no sale)`);
    ok(await p.locator('#mapaClientes .pinstar').count() === 1, `${w}px: el ganado sale como estrella`);
    ok(await p.locator('#mapaClientes .pin.pin-env').count() === 1 && await p.locator('#mapaClientes .pin.pin-pen').count() === 1 && await p.locator('#mapaClientes .pin.pin-per.aprox').count() === 1, `${w}px: colores por estado y aproximado marcado`);
    ok(/1 sin dirección/.test(await p.textContent('#mapEstado')), `${w}px: aviso "${await p.textContent('#mapEstado')}"`);
    ok(!pedidas.some(q => /GPS SL/.test(q)) && pedidas.length >= 3, `${w}px: no busca la dirección de quien ya tiene GPS (${pedidas.length} consultas)`);
    await p.waitForFunction(() => !geoBusy, null, { timeout: 10000 }); await p.waitForTimeout(300);
    const vis = await p.evaluate(() => { const r = document.querySelector('#mapaClientes').getBoundingClientRect(); return [...document.querySelectorAll('#mapaClientes .leaflet-marker-icon')].filter(m => { const b = m.getBoundingClientRect(); return b.left >= r.left && b.right <= r.right && b.top >= r.top && b.bottom <= r.bottom; }).length; });
    ok(vis === 4, `${w}px: al terminar de situar, el mapa encuadra a todos (${vis} visibles)`);
    const ch = await p.$eval('#mapFiltro', e => { const r = e.getBoundingClientRect(); const l = e.lastElementChild.getBoundingClientRect(); return l.right <= r.right + 1; });
    ok(ch, `${w}px: los 4 filtros caben sin cortarse`);
    if (w === 390) await p.screenshot({ path: '/tmp/mapa-390.png' });
    // filtros
    await p.click('#mapFiltro [data-f="gan"]'); ok(await p.locator('#mapaClientes .leaflet-marker-icon').count() === 1, `${w}px: filtro Clientes`);
    await p.click('#mapFiltro [data-f="pen"]'); ok(await p.locator('#mapaClientes .leaflet-marker-icon').count() === 2, `${w}px: filtro Sin visitar (2)`);
    await p.click('#mapFiltro [data-f="vis"]'); ok(await p.locator('#mapaClientes .leaflet-marker-icon').count() === 2, `${w}px: filtro Visitados (2)`);
    await p.click('#mapFiltro [data-f=""]');
    // ficha y abrir oferta
    await p.locator('#mapaClientes .pinstar').click();
    await p.waitForSelector('.mpop'); const ficha = await p.textContent('.mpop');
    ok(/GANADA SL/.test(ficha) && /Última visita: 20\/12\/2026/.test(ficha) && /Cómo llegar/.test(ficha), `${w}px: ficha "${ficha.replace(/\s+/g, ' ').slice(0, 80)}"`);
    ok(/destination=41\.98,2\.82/.test(await p.getAttribute('.mpop a', 'href')), `${w}px: "Cómo llegar" abre la ruta`);
    if (w === 390) await p.screenshot({ path: '/tmp/mapa-ficha.png' });
    await p.click('.mpop [data-abrir]');
    ok(!(await p.locator('#mapaOver.on').count()) && /GANADA SL/.test(await p.textContent('#title')), `${w}px: "Abrir oferta" lleva a la oferta`);
    // segunda vez: no vuelve a consultar (guardado)
    const n0 = pedidas.length; await p.click('#btnMenu'); await p.click('#btnMapa');
    await p.waitForFunction(() => document.querySelectorAll('#mapaClientes .leaflet-marker-icon').length === 4); await p.waitForTimeout(1500);
    ok(pedidas.length === n0, `${w}px: al reabrir no repite consultas`);
    // cerca de mí
    await p.click('#mapYo'); await p.waitForSelector('#mapaClientes .pinyo');
    ok(true, `${w}px: "Cerca de mí" muestra tu posición`);
    await p.click('#mapCerrar'); ok(!(await p.locator('#mapaOver.on').count()), `${w}px: se cierra con ✕`);
    // sin conexión
    await ctx.setOffline(true); await p.click('#btnMenu'); await p.click('#btnMapa'); await p.waitForTimeout(200);
    ok(/necesita conexión/.test(await p.textContent('#toast')) && !(await p.locator('#mapaOver.on').count()), `${w}px: sin conexión avisa y no abre`);
    await ctx.setOffline(false);
    ok(errs.length === 0, `${w}px: sin errores JS ${errs.join(' | ')}`); await ctx.close(); }
  { // caso real: el primer candidato es de otro pueblo; debe elegir el del mismo código postal
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 } }); await ctx.route(/open-meteo|tile\./, r => r.abort());
    await ctx.route(/nominatim\.openstreetmap\.org\/search/, r => r.fulfill({ contentType: 'application/json', body: JSON.stringify([
      { lat: '41.8904', lon: '2.7180', address: { postcode: '17185', village: "Vilobí d'Onyar" } },
      { lat: '41.9660', lon: '2.8091', address: { postcode: '17005', city: 'Girona' } }]) }));
    const p = await ctx.newPage(); await p.goto('file://' + path.resolve(__dirname, '..', 'index.html'));
    await p.click('#users [data-u="JOSE"]'); for (const k of '5555') await p.click(`#pad button:text-is("${k}")`); await p.click('#bienvenida'); await p.waitForTimeout(300);
    await p.evaluate(() => { ofertas.length = 0; ofertas.push(Object.assign(nuevaOferta(), { empresa: 'MAQUINARIA AGRICOL', calle: 'CTRA. STA. COLOMA', numero: '43', cp: '17005', poblacion: 'GIRONA', provincia: 'Girona' })); save(true); idx = 0; render(); });
    await p.click('#btnMenu'); await p.click('#btnMapa'); await p.waitForFunction(() => !geoBusy && document.querySelectorAll('.leaflet-marker-icon').length === 1, null, { timeout: 10000 });
    const g = await p.evaluate(() => Object.values(geoCache())[0]);
    ok(g.lat === 41.966 && g.lon === 2.8091 && !g.aprox, `elige el candidato del mismo CP (${g.lat}, ${g.lon})`); await ctx.close(); }
  await b.close(); console.log(F ? F + ' FALLOS' : 'OK'); process.exit(F ? 1 : 0); })();
