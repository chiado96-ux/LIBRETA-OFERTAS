const { chromium } = require('playwright'); const path=require('path');
(async()=>{ const b=await chromium.launch(); let F=0; const ok=(c,m)=>{console.log((c?'  ✓ ':'  ✗ ')+m); if(!c) F++;};
 for (const w of [320,390,1100]) {
  const ctx=await b.newContext({viewport:{width:w,height:900},geolocation:{latitude:41.97,longitude:2.80,accuracy:10},permissions:['geolocation']});
  await ctx.route(/open-meteo/,r=>r.abort());
  await ctx.route(/nominatim/,r=>r.fulfill({contentType:'application/json',body:JSON.stringify({address:{road:'Carrer Major',house_number:'5',postcode:'17005',city:'Girona',province:'Girona'}})}));
  const p=await ctx.newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message));
  await p.goto('file://'+path.resolve(__dirname,'..','index.html'));
  await p.click('#users [data-u="JOSE"]'); for (const k of '5555') await p.click(`#pad button:text-is("${k}")`); await p.click('#bienvenida'); await p.waitForTimeout(500);
  await p.fill('#empresa','TALLERS PUIG'); await p.dispatchEvent('#empresa','input');
  const fila=await p.$eval('.resultado',e=>{const r=e.getBoundingClientRect(); const s=e.querySelector('.seg').getBoundingClientRect(); return {r:r.right,sr:s.right,vw:innerWidth,h:s.height}});
  ok(fila.sr<=fila.vw-8 && fila.h>=36, `${w}px: fila Resultado cabe (${Math.round(fila.sr)}/${fila.vw})`);
  await p.click('#segRes [data-r="ganado"]');
  ok((await p.textContent('#title')).startsWith('⭐ TALLERS PUIG'), `${w}px: ganado → estrella en el título`);
  await p.click('#segRes [data-r="perdido"]'); await p.waitForSelector('#mMotivo.open');
  await p.click('#motivos [data-m="Precio"]');
  ok(!(await p.textContent('#title')).includes('⭐') && /Motivo: Precio/.test(await p.textContent('#resInfo')), `${w}px: perdido → pide motivo y lo muestra`);
  // ENVIADA sigue igual y no se toca
  await p.click('#btnEnviada'); ok(await p.locator('#btnEnviada.on').count()===1, `${w}px: ENVIADA sigue funcionando`);
  // visita con ADD
  await p.click('#ubicar'); await p.waitForFunction(()=>document.querySelector('#calle').value==='Carrer Major');
  ok(/Visitado el/.test(await p.textContent('#resInfo')) && /visita anotada/.test(await p.textContent('#toast')), `${w}px: ADD anota la visita`);
  if(w===390){ await p.evaluate(()=>scrollTo(0,0)); await p.waitForTimeout(200); await p.screenshot({path:'/tmp/res.png'}); }
  // otra vez ADD el mismo día: no duplica
  p.once('dialog',d=>d.accept()); await p.click('#ubicar'); await p.waitForTimeout(500);
  const vis=await p.evaluate(()=>{ save(true); return JSON.parse(localStorage.getItem('libreta_ofertas_v1_JOSE')); });
  const o=(vis.ofertas||vis)[0];
  ok(o.visitas.length===1 && o.resultado==='perdido' && o.motivo==='Precio' && o.enviada===true, `${w}px: guardado (visitas ${o.visitas.length}, ${o.resultado}, ${o.motivo})`);
  // filtros
  await p.click('#btnSearch'); await p.click('#fEstado [data-e="perdido"]');
  ok((await p.locator('#results li[data-i]').count())===1 && /Perdida · Precio/.test(await p.textContent('#results')), `${w}px: filtro Perdidas`);
  await p.click('#fEstado [data-e="ganado"]'); ok((await p.locator('#results li[data-i]').count())===0, `${w}px: filtro Ganadas vacío`);
  await p.click('#fEstado [data-e="visitadas"]'); ok((await p.locator('#results li[data-i]').count())===1, `${w}px: filtro Visitadas`);
  await p.click('#fEstado [data-e="novisitadas"]'); ok((await p.locator('#results li[data-i]').count())===0, `${w}px: filtro Sin visitar`);
  await p.click('#mSearch [data-close]');
  // duplicar no copia visita/resultado
  await p.click('#btnMenu'); await p.click('#btnDup');
  ok(!(await p.textContent('#resInfo')).trim() && await p.locator('#segRes [data-r=""].on').count()===1, `${w}px: duplicar no copia resultado ni visitas`);
  ok(errs.length===0, `${w}px: sin errores ${errs.join('|')}`); await ctx.close(); }
 await b.close(); console.log(F? F+' FALLOS':'OK'); })();
