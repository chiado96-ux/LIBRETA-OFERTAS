/* Batería de pruebas de la Libreta de Ofertas.
   Uso: node tests/suite.js   (desde la carpeta del proyecto; necesita playwright)
   Falla (código 1) si cualquier comprobación no se cumple o si hay un error de JavaScript. */
const { chromium, devices } = require('playwright');
const path = require('path');
const URL = 'file://' + path.resolve(__dirname, '..', 'index.html');
const FOTO = path.resolve(__dirname, 'fixtures', 'foto.png');

let fallos = 0;
const ok = (cond, msg) => { console.log((cond ? '  ✓ ' : '  ✗ ') + msg); if (!cond) fallos++; };

async function entrar(p, u = 'JOSE', pin = '5555') {
  if (await p.locator('#login').isVisible()) {
    await p.click(`#users [data-u="${u}"]`);
    for (const k of pin) await p.click(`#pad button:text-is("${k}")`);
    // la bienvenida se salta con un toque para no alargar las pruebas
    if (await p.locator('#bienvenida.on').count()) { await p.click('#bienvenida'); await p.waitForSelector('#bienvenida', { state: 'hidden' }); }
  }
  await p.waitForTimeout(300);
}
async function nueva(b, opts = {}) {
  const ctx = await b.newContext({ acceptDownloads: true, viewport: { width: 1100, height: 950 }, ...opts });
  const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/open-meteo|nominatim/.test((m.location() || {}).url || '')) errs.push(m.text()); });
  await p.goto(URL); return { ctx, p, errs };
}

(async () => {
  const b0 = await chromium.launch();
  const b = { newContext: async o => { const c = await b0.newContext(o); await c.route(/open-meteo|nominatim/, r => r.abort()); return c; }, close: () => b0.close() };

  console.log('— Bienvenida al entrar');
  const meteo = (t, code, prob = 0, extra = {}) => ({ current: { temperature_2m: t, weather_code: code, precipitation: 0, wind_gusts_10m: 10, ...extra },
    hourly: { precipitation_probability: Array(12).fill(0).map((_, i) => i === 5 ? prob : 0), weather_code: Array(12).fill(code) } });
  for (const vp of [{ width: 390, height: 844 }, { width: 1100, height: 950 }]) {
    const { ctx, p, errs } = await nueva(b, { viewport: vp, geolocation: { latitude: 42.19, longitude: 3.07 }, permissions: ['geolocation'] });
    let pedida = '';
    await p.route(/open-meteo/, r => { pedida = r.request().url(); r.fulfill({ contentType: 'application/json', body: JSON.stringify(meteo(5.4, 2)) }); });
    await p.click('#users [data-u="MARI CARMEN"]');
    for (const k of '4444') await p.click(`#pad button:text-is("${k}")`);
    ok(await p.locator('#bienvenida').isVisible(), `${vp.width}px: aparece la imagen al entrar con el PIN`);
    const saludo = (await p.textContent('#bvSaludo')).trim(), nom = (await p.textContent('#bvNombre')).trim();
    ok(/^Buen(os días|as tardes|as noches),$/.test(saludo) && nom === 'Mari Carmen', `${vp.width}px: texto "${saludo} ${nom}"`);
    await p.waitForSelector('#bvTiempo.on', { timeout: 8000 });
    const tiempo = (await p.innerText('#bvTiempo')).replace(/\s+/g, ' ');
    ok(/Abrígate/.test(tiempo) && /5 °C/.test(tiempo), `${vp.width}px: tiempo con 5 °C → "${tiempo}"`);
    ok(/latitude=42\.19/.test(pedida), `${vp.width}px: usa la ubicación del móvil`);
    const img = await p.$eval('#bienvenida .bv-img', i => ({ w: i.naturalWidth, box: i.getBoundingClientRect() }));
    const txt = await p.$eval('#bienvenida .bv-txt', e => e.getBoundingClientRect());
    const toca = await p.$eval('#bienvenida .bv-toca', e => e.getBoundingClientRect());
    ok(img.w === 720 && img.box.bottom <= txt.top + 1 && txt.bottom <= toca.top + 1 && toca.bottom <= vp.height, `${vp.width}px: imagen, textos y "Toca para entrar" caben sin solaparse`);
    await p.screenshot({ path: `/tmp/bienvenida-${vp.width}.png` });
    await p.waitForTimeout(4500);
    ok(await p.locator('#bienvenida').isVisible(), `${vp.width}px: ya no se va sola a los 3 s`);
    await p.click('#bienvenida'); await p.waitForSelector('#bienvenida', { state: 'hidden', timeout: 2000 });
    ok(await p.locator('#empresa').isVisible() && (await p.textContent('#who')).trim() === 'MARI CARMEN', `${vp.width}px: con un toque entra en la libreta`);
    await p.reload(); await p.waitForTimeout(400);
    ok(!(await p.locator('#bienvenida').isVisible()), `${vp.width}px: al recargar (sesión abierta) no vuelve a salir`);
    ok(errs.length === 0, `${vp.width}px: sin errores JS ${errs.join(' | ')}`); await ctx.close(); }

  console.log('— Botón ADD (ubicación actual → centro productor)');
  { const osm = (addr) => JSON.stringify({ address: addr });
    const CTA = { road: 'Carretera de Santa Coloma', house_number: '43', postcode: '17005', city: 'Girona', province: 'Girona', state: 'Cataluña' };
    for (const w of [320, 390, 1100]) {
      const { ctx, p, errs } = await nueva(b, { viewport: { width: w, height: 900 }, geolocation: { latitude: 41.9706, longitude: 2.8045, accuracy: 12 }, permissions: ['geolocation'] });
      let url = ''; await ctx.route(/nominatim/, r => { url = r.request().url(); r.fulfill({ contentType: 'application/json', body: osm(CTA) }); });
      await entrar(p);
      const fila = await p.$eval('#calle', el => { const t = el.closest('.tel'), r = t.getBoundingClientRect(); return { r: r.right, vw: innerWidth, ta: el.getBoundingClientRect().width, b: document.querySelector('#ubicar').getBoundingClientRect() }; });
      ok(fila.r <= fila.vw && fila.ta >= 120 && fila.b.width >= 44 && fila.b.height >= 44, `${w}px: botón ADD visible junto a Maps sin desbordar (calle ${Math.round(fila.ta)}px)`);
      await p.click('#ubicar'); await p.waitForFunction(() => document.querySelector('#poblacion').value === 'Girona', null, { timeout: 5000 });
      const v = await p.evaluate(() => ['calle', 'numero', 'cp', 'poblacion', 'provincia'].map(k => document.getElementById(k).value));
      ok(v.join('|') === 'Carretera de Santa Coloma|43|17005|Girona|Girona', `${w}px: rellena calle, número, CP, población y provincia (${v.join(' / ')})`);
      ok(/lat=41\.9706/.test(url) && /lon=2\.8045/.test(url) && /accept-language=es/.test(url), `${w}px: consulta con la posición del GPS`);
      const href = await p.getAttribute('#mapa', 'href');
      ok(/query=41\.9706,2\.8045/.test(href), `${w}px: Maps abre el punto exacto del GPS`);
      if (w === 390) {
        await p.screenshot({ path: '/tmp/add-390.png', clip: { x: 0, y: (await p.$eval('#calle', e => e.getBoundingClientRect().top + scrollY)) - 60, width: 390, height: 260 } });
        // guardado de verdad
        const g = await p.evaluate(() => { save(true); const d = JSON.parse(localStorage.getItem('libreta_ofertas_v1_JOSE')); const o = (d.ofertas || d)[0]; return [o.calle, o.cp, o.geo && o.geo.lat]; });
        ok(g[0] === 'Carretera de Santa Coloma' && g[1] === '17005' && g[2] === 41.9706, 'queda guardado en la libreta');
        // si se edita a mano, Maps vuelve a usar la dirección escrita
        await p.fill('#numero', '45'); await p.dispatchEvent('#numero', 'input');
        ok(/Santa%20Coloma%2045/.test(await p.getAttribute('#mapa', 'href')), 'al editar a mano, Maps usa la dirección escrita');
        // con datos: pregunta antes de sustituir
        await ctx.unroute(/nominatim/); await ctx.route(/nominatim/, r => r.fulfill({ contentType: 'application/json', body: osm({ road: 'Polígon Mas Xirgu', postcode: '17005', city: 'Girona', province: 'Girona' }) }));
        let preg = ''; p.once('dialog', d => { preg = d.message(); d.dismiss(); });
        await p.click('#ubicar'); await p.waitForTimeout(600);
        ok(/Sustituir/.test(preg) && (await p.inputValue('#calle')) === 'Carretera de Santa Coloma', 'con dirección ya escrita pregunta, y si dices que no, no toca nada');
        p.once('dialog', d => d.accept());
        await p.click('#ubicar'); await p.waitForFunction(() => document.querySelector('#calle').value === 'Polígon Mas Xirgu');
        const t = await p.textContent('#toast');
        ok((await p.inputValue('#numero')) === '' && /Falta el número/.test(t), `sin número en el mapa: lo deja vacío y avisa ("${t}")`);
        // misma dirección fiscal → se copia
        await p.check('#mismaDir'); p.once('dialog', d => d.accept());
        await ctx.unroute(/nominatim/); await ctx.route(/nominatim/, r => r.fulfill({ contentType: 'application/json', body: osm(CTA) }));
        await p.click('#ubicar'); await p.waitForFunction(() => document.querySelector('#calle').value === 'Carretera de Santa Coloma');
        ok((await p.evaluate(() => { save(true); const d = JSON.parse(localStorage.getItem('libreta_ofertas_v1_JOSE')); const o = (d.ofertas || d)[0]; return o.calleF + '|' + o.cpF; })) === 'Carretera de Santa Coloma|17005', 'con "misma dirección", la fiscal se copia también');
      }
      ok(errs.length === 0, `${w}px: sin errores JS ${errs.join(' | ')}`); await ctx.close(); }
    // permiso denegado
    { const { ctx, p, errs } = await nueva(b); await entrar(p);
      await p.evaluate(() => { navigator.geolocation.getCurrentPosition = (ok, ko) => setTimeout(() => ko({ code: 1 }), 50); });
      await p.click('#ubicar'); await p.waitForTimeout(400);
      ok(/Permite la ubicación/.test(await p.textContent('#toast')) && (await p.inputValue('#calle')) === '', 'ubicación denegada: avisa y no rellena nada');
      await p.evaluate(() => { navigator.geolocation.getCurrentPosition = (ok) => setTimeout(() => ok({ coords: { latitude: 41.97, longitude: 2.80, accuracy: 300 } }), 50); });
      await ctx.route(/nominatim/, r => r.fulfill({ status: 500, body: '' }));
      await p.click('#ubicar'); await p.waitForTimeout(600);
      ok(/No se ha podido buscar/.test(await p.textContent('#toast')) && !(await p.locator('#ubicar.busy').count()), 'servicio de mapas caído: avisa y el botón se recupera');
      await ctx.setOffline(true); await p.click('#ubicar'); await p.waitForTimeout(300);
      ok(/Sin conexión/.test(await p.textContent('#toast')), 'sin conexión: avisa');
      await ctx.setOffline(false);
      await ctx.unroute(/nominatim/); await ctx.route(/nominatim/, r => r.fulfill({ contentType: 'application/json', body: osm(CTA) }));
      await p.click('#ubicar'); await p.waitForFunction(() => document.querySelector('#calle').value !== '');
      ok(/aproximada \(±300 m\)/.test(await p.textContent('#toast')), 'GPS poco preciso: avisa de revisar la dirección');
      ok(errs.filter(e => !/nominatim|500/.test(e)).length === 0, 'sin errores JS'); await ctx.close(); } }

  console.log('— Frases según el tiempo');
  { const casos = [
      ['lluvia prevista', meteo(14, 3, 70), /No te mojes/, 'lluvia'],
      ['lloviendo ahora', meteo(12, 61), /paraguas/, 'lluvia'],
      ['tormenta', meteo(18, 95), /tormenta/, 'lluvia'],
      ['nieve', meteo(-1, 73), /nevar/, 'frio'],
      ['tramontana', meteo(15, 1, 0, { wind_gusts_10m: 75 }), /viento/, 'normal'],
      ['calor', meteo(34, 0), /calor/, 'calor'],
      ['niebla', meteo(11, 45), /niebla/, 'normal'],
      ['sol', meteo(20, 0), /estupendo/, 'normal'],
      ['nublado templado', meteo(17, 3), /Buen día/, 'normal'],
      ['frío pero lloverá (manda la lluvia)', meteo(4, 3, 80), /No te mojes/, 'lluvia'],
      ['9,4 °C (se ve 9)', meteo(9.4, 2), / 9 °C/, 'frio'],
      ['9,6 °C (se ve 10)', meteo(9.6, 2), / 10 °C/, 'normal'],
      ['27,4 °C (se ve 27)', meteo(27.4, 2), / 27 °C/, 'normal'],
      ['27,6 °C (se ve 28)', meteo(27.6, 0), /sombra.* 28 °C/, 'calor'],
      ['31 °C', meteo(31, 2), /aprieta el sol/, 'calor'],
      ['32 °C', meteo(32, 0), /Bebe agua/, 'calor'] ];
    for (const [n, d, re, imgEsperada] of casos) {
      const { ctx, p, errs } = await nueva(b, { viewport: { width: 390, height: 844 } });   // sin permiso de ubicación → Girona
      let pedida = ''; await p.route(/open-meteo/, r => { pedida = r.request().url(); r.fulfill({ contentType: 'application/json', body: JSON.stringify(d) }); });
      await p.click('#users [data-u="JOSE"]'); for (const k of '5555') await p.click(`#pad button:text-is("${k}")`);
      await p.waitForSelector('#bvTiempo.on', { timeout: 9000 }).catch(() => {});
      const t = (await p.innerText('#bvTiempo')).replace(/\s+/g, ' ');
      ok(re.test(t) && /latitude=41\.98/.test(pedida), `${n}: "${t}"`);
      await p.waitForFunction(e => (document.querySelector('#bienvenida .bv-img').dataset.tipo || 'normal') === e && getComputedStyle(document.querySelector('#bienvenida .bv-img')).opacity === '1', imgEsperada, { timeout: 3000 }).catch(() => {});
      const tipo = await p.$eval('#bienvenida .bv-img', i => ({ t: i.dataset.tipo || 'normal', w: i.naturalWidth, src: i.getAttribute('src').slice(0, 20) }));
      ok(tipo.t === imgEsperada && tipo.w === 720, `${n}: imagen ${tipo.t} (${tipo.src})`);
      if (['lluvia prevista', 'nieve', 'calor'].includes(n)) await p.screenshot({ path: `/tmp/bv-${imgEsperada}.png` }); ok(errs.length === 0, `${n}: sin errores JS`); await ctx.close(); } }
  { const { ctx, p, errs } = await nueva(b);   // la API falla → no sale nada y se entra igual
    await p.click('#users [data-u="JOSE"]'); for (const k of '5555') await p.click(`#pad button:text-is("${k}")`);
    await p.waitForTimeout(1500);
    ok((await p.innerText('#bvTiempo')).trim() === '', 'sin conexión al tiempo: no sale ninguna frase');
    await p.keyboard.press('Enter'); await p.waitForSelector('#bienvenida', { state: 'hidden', timeout: 2000 });
    ok(await p.locator('#empresa').isVisible(), 'con Enter también se entra');
    ok(errs.filter(e => !/open-meteo|ERR_FAILED/.test(e)).length === 0, 'sin errores JS'); await ctx.close(); }
  { const { ctx, p } = await nueva(b); let n = 0;
    await p.route(/open-meteo/, r => { n++; r.fulfill({ contentType: 'application/json', body: JSON.stringify(meteo(20, 0)) }); });
    for (const [u, pin] of [['JOSE', '5555'], ['MERY', '1111']]) {
      await p.click(`#users [data-u="${u}"]`); for (const k of pin) await p.click(`#pad button:text-is("${k}")`);
      await p.waitForSelector('#bvTiempo.on'); await p.click('#bienvenida'); await p.waitForSelector('#bienvenida', { state: 'hidden' });
      await p.click('#btnMenu'); await p.click('#btnLogout'); }
    ok(n === 1, `el tiempo se guarda 30 min: ${n} consulta para 2 entradas`); await ctx.close(); }

  console.log('— Cálculo de precios');
  { const { ctx, p, errs } = await nueva(b); await entrar(p);
    await p.fill('#empresa', 'CALCULO SL');
    const u = p.locator('.line [data-f="uds"]').first(), pr = p.locator('.line [data-f="precio"]').first();
    await u.click(); await u.type('1'); await pr.click(); await pr.type('22'); await p.click('#empresa');
    await p.selectOption('.line [data-f="frec"]', 'SEMANAL'); await p.selectOption('.line [data-f="nsem"]', '2');
    await p.click('#btnAddLine');
    const l2 = p.locator('.line').nth(1);
    await l2.locator('[data-f="uds"]').click(); await l2.locator('[data-f="uds"]').type('3');
    await l2.locator('[data-f="precio"]').click(); await l2.locator('[data-f="precio"]').type('10'); await p.click('#empresa');
    await l2.locator('[data-f="frec"]').selectOption('QUINCENAL');
    await p.fill('#alquiler', '5'); await p.dispatchEvent('#alquiler', 'blur');
    ok((await p.textContent('#tServ')).trim() === '249,20 €', 'servicios 1×22×8,6 + 3×10×2 = 249,20 €');
    ok((await p.textContent('#tAlq')).trim() === '20,00 €', 'alquiler 4 × 5 = 20 €');
    await p.click('#segHoja [data-h="5.95"]');
    ok((await p.textContent('#tHoja')).trim() === '5,95 €', 'hoja de seguimiento 5,95 €');
    await p.click('#segHoja [data-h="1.29"]');
    ok((await p.textContent('#tHoja')).trim() === '1,29 €', 'hoja de seguimiento 1,29 €');
    await p.click('#seg [data-v="40"]');
    ok((await p.textContent('#tTotal')).trim() === '310,49 €', 'total 249,20 + 20 + 1,29 + 40 = 310,49 €');
    await p.click('#segHoja [data-h="0"]');
    ok((await p.textContent('#tHoja')).trim() === '0,00 €', 'hoja de seguimiento desactivada');
    await p.reload(); await p.waitForTimeout(400);
    ok((await p.textContent('#tTotal')).trim() === '309,20 €', 'el total se conserva al reabrir');
    ok(errs.length === 0, 'sin errores JS ' + (errs.join(' | ')));
    await ctx.close(); }

  console.log('— Hoja de seguimiento en ofertas antiguas');
  { const { ctx, p, errs } = await nueva(b);
    await p.evaluate(() => localStorage.setItem('libreta_ofertas_v1_JOSE', JSON.stringify({ ofertas: [{ id: 'old', creada: '2026-11-01T10:00:00Z', modificada: '2026-11-01T10:00:00Z', empresa: 'ANTIGUA', lineas: [{ uds: 1, cont: '1100', residuo: 'BANAL', frec: 'MENSUAL', nsem: 1, precio: '10,00' }], alquiler: '', hoja: true }], idx: 0 })));
    await p.reload(); await entrar(p);
    ok((await p.textContent('#tHoja')).trim() === '5,95 €', 'una oferta antigua con hoja sigue a 5,95 €');
    ok(await p.locator('#segHoja [data-h="5.95"]').evaluate(e => e.classList.contains('on')), 'el selector muestra 5,95 €');
    ok(errs.length === 0, 'sin errores JS'); await ctx.close(); }

  console.log('— Datos de cliente, scrap y búsqueda');
  { const { ctx, p, errs } = await nueva(b); await entrar(p);
    await p.fill('#empresa', 'SCRAP SL'); await p.fill('#cp', '17470'); await p.fill('#poblacion', 'Sant Pere');
    ok(await p.locator('#scrapEmpresa').isDisabled(), 'empresa de scrap bloqueada hasta activar scrap');
    await p.check('#scrap'); ok(!(await p.locator('#scrapEmpresa').isDisabled()), 'al activar scrap se puede escribir la empresa');
    await p.fill('#scrapEmpresa', 'HIERROS PUIG');
    await p.click('#btnNew'); await p.fill('#empresa', 'SIN SCRAP SL'); await p.fill('#cp', '17470');
    await p.click('#btnSearch');
    const nombres = async () => (await p.locator('#results li .n').allTextContents()).filter((_, i) => i % 2 === 0).map(s => s.trim().split(/\s+(✓|✕|🔒|♻)/)[0]);
    await p.click('#fScrap'); let n = await nombres();
    ok(n.length === 1 && n[0].startsWith('SCRAP SL'), 'filtro scrap: ' + JSON.stringify(n));
    await p.fill('#q', '17470'); n = await nombres(); ok(n.length === 1, 'scrap + CP combinados: ' + JSON.stringify(n));
    await p.fill('#q', 'hierros'); n = await nombres(); ok(n.length === 1, 'busca por empresa de scrap');
    await p.click('#fLimpiar'); n = await nombres(); ok(n.length === 2, 'limpiar quita el filtro scrap');
    await p.click('#mSearch [data-close]');
    await p.reload(); await p.waitForTimeout(400);
    await p.evaluate(() => { idx = ofertas.findIndex(o => o.empresa === 'SCRAP SL'); render(); });
    ok(await p.isChecked('#scrap') && (await p.inputValue('#scrapEmpresa')) === 'HIERROS PUIG', 'scrap se conserva al reabrir');
    ok(errs.length === 0, 'sin errores JS'); await ctx.close(); }

  console.log('— Botón ir a la última');
  { const { ctx, p, errs } = await nueva(b); await entrar(p);
    for (const n of ['A', 'B', 'C', 'D']) { if (n !== 'A') await p.click('#btnNew'); await p.fill('#empresa', n); }
    await p.evaluate(() => { idx = 0; render(); });
    ok((await p.textContent('#counter')).trim() === '1 / 4', 'empieza en la primera');
    await p.click('#btnLast'); await p.waitForTimeout(250);
    ok((await p.textContent('#counter')).trim() === '4 / 4' && (await p.inputValue('#empresa')) === 'D', 'salta directamente a la última');
    ok(await p.locator('#btnLast').isDisabled(), 'el botón se desactiva en la última');
    ok(errs.length === 0, 'sin errores JS'); await ctx.close(); }

  console.log('— Barra superior en todos los anchos');
  { for (const w of [320, 360, 375, 390, 412, 430, 480, 600, 768, 820, 1024, 1280]) {
      const { ctx, p } = await nueva(b, { viewport: { width: w, height: 740 } }); await entrar(p, 'MARI CARMEN', '4444');
      await p.fill('#empresa', 'TRANSPORTES Y EXCAVACIONES EMPORDA SL'); await p.click('#estNo'); await p.click('#btnEnviada');
      const r = await p.evaluate(() => { const ids = ['btnPrev', 'counter', 'btnNext', 'btnLast', 'btnBell', 'btnSearch', 'btnMenu', 'btnNew'];
        const falta = ids.filter(i => { const b = document.getElementById(i).getBoundingClientRect(); return !(b.width > 0 && b.left >= -0.5 && b.right <= innerWidth + 0.5); });
        const bar = document.querySelector('.bar'); return { falta, ib: Math.round(document.getElementById('btnNew').getBoundingClientRect().width), desborda: bar.scrollWidth > bar.clientWidth + 1 }; });
      ok(!r.falta.length && !r.desborda && r.ib >= 30, `${w}px: todos los botones visibles (icono ${r.ib}px)${r.falta.length ? ' faltan ' + r.falta : ''}`);
      await ctx.close(); } }

  console.log('— Enviar y recibir de un compañero');
  { const { ctx, p, errs } = await nueva(b); await entrar(p);
    await p.fill('#empresa', 'CLIENTE COMPARTIDO'); await p.fill('#gestor', 'CESPA'); await p.fill('#obsNew', 'nota de Jose'); await p.click('#obsAdd');
    await p.setInputFiles('#fGal', [FOTO]); await p.waitForTimeout(700);
    await p.click('#btnNew'); await p.fill('#empresa', 'OTRO CLIENTE');
    await p.evaluate(() => { idx = 0; render(); });
    await p.evaluate(() => { window._f = null; navigator.canShare = d => !!(d && d.files && d.files[0].name.endsWith('.json')); navigator.share = async d => { window._f = { n: d.files[0].name, t: await d.files[0].text() }; }; });
    await p.click('#btnMenu'); await p.click('#btnCompa'); await p.waitForTimeout(150);
    const lista = await p.locator('#cpLista button').allTextContents();
    ok(lista.length === 16 && !lista.includes('JOSE') && !lista.includes('JAVIER'), `lista de compañeros sin ti ni JAVIER (${lista.length})`);
    await p.click('#cpLista [data-u="MERY"]'); await p.waitForTimeout(500);
    const env = await p.evaluate(() => window._f);
    ok(env && env.n.startsWith('Para MERY de JOSE - CLIENTE COMPARTIDO'), 'archivo de una oferta: ' + (env && env.n));
    const d1 = JSON.parse(env.t); ok(d1.ofertas.length === 1 && d1.fotos.length === 1, 'contiene la oferta y su foto');
    require('fs').writeFileSync('/tmp/para-mery.json', env.t);
    await p.click('#btnMenu'); await p.click('#btnCompa'); await p.click('#cpQue [data-q="libreta"]'); await p.click('#cpLista [data-u="SERGI"]'); await p.waitForTimeout(500);
    const env2 = await p.evaluate(() => window._f); ok(env2 && JSON.parse(env2.t).ofertas.length === 2, 'libreta completa: 2 ofertas');
    // MERY recibe
    await p.click('#btnMenu'); await p.click('#btnLogout'); await p.waitForTimeout(200); await entrar(p, 'MERY', '1111');
    await p.click('#btnMenu'); { const fc = p.waitForEvent('filechooser'); await p.click('#btnRecibir'); await (await fc).setFiles('/tmp/para-mery.json'); } await p.waitForTimeout(900);
    ok((await p.inputValue('#empresa')) === 'CLIENTE COMPARTIDO', 'MERY tiene la oferta abierta');
    ok((await p.evaluate(() => ofertas.length)) === 1, 'la hoja en blanco inicial se descarta');
    ok((await p.textContent('#entradas')).includes('Oferta recibida de JOSE'), 'queda anotado de quién la recibió');
    ok((await p.inputValue('#gestor')) === 'CESPA' && (await p.textContent('#entradas')).includes('nota de Jose'), 'conserva gestor y observaciones');
    ok((await p.locator('.foto').count()) === 1, 'llega la foto');
    await p.click('#btnMenu'); { const fc = p.waitForEvent('filechooser'); await p.click('#btnRecibir'); await (await fc).setFiles('/tmp/para-mery.json'); } await p.waitForTimeout(600);
    ok((await p.evaluate(() => ofertas.length)) === 1, 'recibirla dos veces no la duplica');
    // JOSE no ha perdido nada
    await p.click('#btnMenu'); await p.click('#btnLogout'); await p.waitForTimeout(200); await entrar(p);
    ok((await p.evaluate(() => ofertas.map(o => o.empresa).join(','))) === 'CLIENTE COMPARTIDO,OTRO CLIENTE', 'la libreta de JOSE sigue intacta');
    ok(errs.length === 0, 'sin errores JS ' + errs.join(' | ')); await ctx.close(); }

  console.log('— Rapport: acumulado anual y cambio de año');
  { const ctx = await b.newContext({ acceptDownloads: true, viewport: { width: 1100, height: 950 } }); const p = await ctx.newPage(); const errs = [];
    p.on('pageerror', e => errs.push(e.message));
    await p.clock.install({ time: new Date('2027-01-05T10:00:00') });
    await p.goto(URL);
    await p.evaluate(() => { localStorage.setItem('libreta_ofertas_v1_JOSE', JSON.stringify({ ofertas: [{ id: 'x', empresa: 'CLIENTE ENERO', creada: '2027-01-04T10:00:00Z', modificada: '2027-01-04T10:00:00Z', lineas: [{ uds: 1, cont: '1100', residuo: 'BANAL', frec: 'MENSUAL', nsem: 1, precio: '10,00' }] }], idx: 0 }));
      localStorage.setItem('libreta_ofertas_v1_JOSE_rapport', JSON.stringify([
        { id: 'a_2026-11-25', ofertaId: 'a', fecha: '2026-11-25', cliente: 'NOVIEMBRE SL', importe: 225, poblacion: 'Sant Pere', gestor: 'CESPA', comercial: 'JOSE', creado: '2026-11-25T10:00:00Z' },
        { id: 'b_2026-12-29', ofertaId: 'b', fecha: '2026-12-29', cliente: 'DICIEMBRE SL', importe: 100, poblacion: 'Figueres', gestor: 'GRISMA', comercial: 'JOSE', creado: '2026-12-29T10:00:00Z' }]));
      localStorage.setItem('libreta_ofertas_v1_JOSE_rapport_ini', '1'); });
    await p.reload(); await entrar(p);
    await p.click('#btnEnviada'); await p.waitForTimeout(200);
    await p.click('#btnMenu'); await p.click('#btnRapport'); await p.waitForTimeout(150);
    const chips = (await p.locator('#rpPeriodo button').allTextContents()).map(x => x.trim());
    ok(JSON.stringify(chips) === JSON.stringify(['Acumulado 2027', 'Esta semana', 'Semana anterior', 'Año 2026']), 'periodos: ' + JSON.stringify(chips));
    let info = await p.textContent('#rpInfo'); ok(info.startsWith('1 envío · 10,00 €'), 'el acumulado de 2027 empieza de cero: ' + info.slice(0, 40));
    await p.click('#rpPeriodo [data-p="anterior"]'); info = await p.textContent('#rpInfo'); ok(info.startsWith('1 envío · 100,00 €'), 'semana anterior (29/12/2026) sigue visible: ' + info);
    await p.click('#rpPeriodo [data-p="y2026"]'); info = await p.textContent('#rpInfo'); ok(info.startsWith('2 envíos · 325,00 €'), '2026 completo se puede ver: ' + info.slice(0, 40));
    const dl = p.waitForEvent('download'); await p.click('#rpDesc'); const d = await dl; await d.saveAs('/tmp/rapport-2026.xlsx');
    ok(d.suggestedFilename() === 'RAPPORT SEMANA - JOSE - 2026.xlsx', 'descarga de 2026: ' + d.suggestedFilename());
    ok(errs.length === 0, 'sin errores JS'); await ctx.close(); }

  console.log('— Campana: un solo aviso al día');
  { const ctx = await b.newContext({ viewport: { width: 1100, height: 950 } }); const p = await ctx.newPage(); const errs = [];
    p.on('pageerror', e => errs.push(e.message));
    await p.clock.install({ time: new Date('2027-01-11T09:00:00') });
    await p.addInitScript(() => { window.__sonidos = 0; });
    await p.goto(URL);
    await p.evaluate(() => { localStorage.setItem('libreta_ofertas_v1_JOSE', JSON.stringify({ ofertas: [{ id: 'o1', empresa: 'TALLERES PUIG', creada: '2027-01-01T10:00:00Z', modificada: '2027-01-01T10:00:00Z', lineas: [] }], idx: 0 }));
      localStorage.setItem('libreta_ofertas_v1_JOSE_avisos', JSON.stringify([
        { id: 'a1', texto: 'Llamar a TALLERES PUIG', fecha: '2027-01-11', hora: '', ofertaId: 'o1', creado: '2027-01-01T10:00:00Z', hecho: false, avisado: false },
        { id: 'a2', texto: 'Visitar a BODEGAS RIU', fecha: '2027-01-10', hora: '', ofertaId: null, creado: '2027-01-02T10:00:00Z', hecho: false, avisado: false },
        { id: 'a3', texto: 'Enviar oferta a METALES', fecha: '2027-01-11', hora: '08:30', ofertaId: null, creado: '2027-01-03T10:00:00Z', hecho: false, avisado: false },
        { id: 'a4', texto: 'Seguimiento de ROSES', fecha: '2027-01-11', hora: '16:00', ofertaId: null, creado: '2027-01-04T10:00:00Z', hecho: false, avisado: false },
        { id: 'a5', texto: 'Llamar a MAÑANA SL', fecha: '2027-01-12', hora: '', ofertaId: null, creado: '2027-01-05T10:00:00Z', hecho: false, avisado: false }])); });
    const contar = async () => p.evaluate(() => window.__sonidos);
    const abrir = async () => { await p.reload(); await p.evaluate(() => { const o = sonar; sonar = () => { window.__sonidos++; }; }); await entrar(p); await p.waitForTimeout(1200); };
    await abrir();
    ok(await p.locator('#banner').isVisible(), 'al abrir con avisos pendientes sale el aviso');
    ok((await p.textContent('#bTxt')).trim() === 'Tienes 3 avisos para hoy', 'agrupa los 3 vencidos: ' + (await p.textContent('#bTxt')).trim());
    ok((await p.textContent('#bSub')).includes('Visitar a BODEGAS RIU'), 'incluye el atrasado de ayer');
    ok(await contar() === 1, 'suena una sola vez');
    await p.click('#bVer'); await p.waitForTimeout(200);
    ok(await p.locator('#mAvisos').isVisible() && (await p.locator('#alist .aviso.due').count()) === 3, 'Ver avisos muestra los 3 juntos');
    await p.click('#mAvisos [data-close]');
    await abrir(); await abrir();
    ok(!(await p.locator('#banner').isVisible()) && await contar() === 0, 'al volver a abrir el mismo día no suena ni sale');
    ok((await p.textContent('#badge')).trim() === '3', 'la campana sigue en rojo con 3');
    await p.clock.runFor(8 * 3600 * 1000); await p.evaluate(() => comprobarAvisos()); await p.waitForTimeout(200);
    ok((await p.textContent('#badge')).trim() === '4' && !(await p.locator('#banner').isVisible()), 'el aviso de las 16:00 sube el contador sin volver a sonar');
    const p2 = await ctx.newPage(); await p2.goto(URL); await p2.evaluate(() => { sonar = () => { window.__s2 = (window.__s2 || 0) + 1; }; }); await entrar(p2); await p2.waitForTimeout(1200);
    ok(!(await p2.locator('#banner').isVisible()), 'otra copia abierta de la app no vuelve a sonar'); await p2.close();
    await p.clock.setSystemTime(new Date('2027-01-12T09:00:00')); await abrir();
    ok(await p.locator('#banner').isVisible() && await contar() === 1, 'al día siguiente vuelve a sonar una vez');
    ok((await p.textContent('#bTxt')).trim() === 'Tienes 5 avisos para hoy', 'con todos los pendientes: ' + (await p.textContent('#bTxt')).trim());
    ok(errs.length === 0, 'sin errores JS ' + errs.join(' | ')); await ctx.close(); }

  console.log('— Todos los controles (prueba de humo)');
  { const { ctx, p, errs } = await nueva(b); await entrar(p);
    await p.fill('#empresa', 'HUMO SL'); await p.fill('#email', 'a@b.com'); await p.fill('#telefono', '972520011');
    await p.fill('#calle', 'Mar'); await p.fill('#cp', '17470'); await p.fill('#poblacion', 'Sant Pere');
    const paso = async (n, f) => { const antes = errs.length; let e = null; try { await f(); } catch (x) { e = x.message.split('\n')[0]; } ok(!e && errs.length === antes, n + (e ? ': ' + e : '')); };
    await paso('correo', async () => { await p.click('#mailto'); if (!await p.locator('#mMail').isVisible()) throw new Error('no abre'); await p.click('#mMail [data-close]'); });
    await paso('llamar', async () => { if (!(await p.getAttribute('#llamar', 'href')).startsWith('tel:')) throw new Error('sin tel'); });
    await paso('mapas', async () => { if (!(await p.getAttribute('#mapa', 'href')).includes('google.com/maps')) throw new Error('sin mapa'); await p.check('#mismaDir'); if (!(await p.getAttribute('#mapaF', 'href')).includes('google.com/maps')) throw new Error('sin mapa fiscal'); });
    await paso('contenedor', async () => { await p.click('.contbtn'); await p.click('.pick[data-res="PLASTICO"]'); });
    await paso('observación', async () => { await p.fill('#obsNew', 'x'); await p.click('#obsAdd'); });
    await paso('estados y colores', async () => {
      await p.click('#btnEnviada'); if (!await p.evaluate(() => document.body.classList.contains('est-enviada'))) throw new Error('enviada sin verde');
      await p.click('#estSi'); if (!await p.evaluate(() => document.body.classList.contains('est-enviada'))) throw new Error('interesado+enviada sin verde');
      await p.click('#estNo'); if (!await p.evaluate(() => document.body.classList.contains('est-no'))) throw new Error('no interesado sin rojo');
      await p.click('#estBloq'); if (!await p.evaluate(() => document.body.classList.contains('est-bloq'))) throw new Error('bloqueado sin amarillo');
      await p.click('#estBloq'); });
    await paso('empresa y gestión NP', async () => { await p.click('#empDicimo'); await p.click('#seg [data-v="20"]'); });
    await paso('fotos', async () => { await p.setInputFiles('#fGal', [FOTO]); await p.waitForTimeout(600); await p.click('.foto'); await p.click('#mFoto [data-close]'); });
    await paso('campana', async () => { if (await p.locator('#banner').isVisible()) await p.click('#bOk'); await p.click('#btnBell'); await p.fill('#aTxt', 'x'); await p.uncheck('#aCal'); await p.click('#aAdd'); await p.click('#mAvisos [data-close]'); });
    await paso('lupa', async () => { await p.click('#btnSearch'); await p.click('#fEstado [data-e="enviadas"]'); await p.click('#fLimpiar'); await p.click('#mSearch [data-close]'); });
    await paso('resumen', async () => { await p.click('#btnMenu'); await p.click('#btnResumen'); await p.click('#mResumen [data-close]'); });
    await paso('ver todas', async () => { await p.click('#btnMenu'); await p.click('#btnTodas'); await p.click('#mTodas [data-close]'); });
    await paso('excel', async () => { const dl = p.waitForEvent('download'); await p.click('#btnMenu'); await p.click('#btnExcel'); await p.click('#xlDesc'); await (await dl).saveAs('/tmp/todo.xlsx'); });
    await paso('rapport desde el menú', async () => { const dl = p.waitForEvent('download'); await p.click('#btnMenu'); await p.click('#btnRapport'); await p.click('#rpDesc'); await (await dl).saveAs('/tmp/rapport.xlsx'); });
    await paso('rapport desde Exportar a Excel', async () => { await p.click('#btnMenu'); await p.click('#btnExcel'); await p.click('#xlRapport'); if (!await p.locator('#mRapport').isVisible()) throw new Error('no abre'); await p.click('#mRapport [data-close]'); });
    await paso('copia de seguridad', async () => { const dl = p.waitForEvent('download'); await p.click('#btnMenu'); await p.click('#btnExport'); await dl; });
    await paso('navegar', async () => { await p.click('#btnNew'); await p.click('#btnPrev'); await p.click('#btnLast'); });
    await paso('cambiar de usuario', async () => { await p.click('#btnMenu'); await p.click('#btnLogout'); await p.waitForTimeout(200); if (!await p.locator('#login').isVisible()) throw new Error('no vuelve'); });
    await ctx.close(); }

  await b.close();
  console.log(fallos ? `\n${fallos} COMPROBACIONES FALLIDAS` : '\nTODO CORRECTO');
  process.exit(fallos ? 1 : 0);
})();
