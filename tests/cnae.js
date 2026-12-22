const { chromium } = require('playwright'); const path=require('path');
(async()=>{ const b=await chromium.launch(); let fallo=0; const ok=(c,m)=>{console.log((c?'  ✓ ':'  ✗ ')+m); if(!c) fallo++;};
 for (const w of [320,390,768,1100]) {
  const ctx=await b.newContext({viewport:{width:w,height:900}}); await ctx.route(/open-meteo|nominatim|sdr\.arc|google/,r=>r.abort());
  const p=await ctx.newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message));
  await p.goto('file://'+path.resolve(__dirname,'..','index.html'));
  await p.click('#users [data-u="JOSE"]'); for (const k of '5555') await p.click(`#pad button:text-is("${k}")`); await p.click('#bienvenida'); await p.waitForTimeout(500);
  ok(await p.locator('#buscarCnae.off').count()===1, `${w}px: sin NIF el botón está apagado`);
  await p.fill('#nif','b-55318794 '); await p.dispatchEvent('#nif','input');
  const href=await p.getAttribute('#buscarCnae','href');
  ok(href==='https://www.google.com/search?q=CNAE%20principal%20de%20la%20empresa%20con%20NIF%20B55318794', `${w}px: enlace ${href}`);
  const g=await p.$eval('#cnae',e=>{const t=e.closest('.tel').getBoundingClientRect();return {ta:e.getBoundingClientRect().width,r:t.right,vw:innerWidth}});
  ok(g.ta>=70 && g.r<=g.vw, `${w}px: campo CNAE usable (${Math.round(g.ta)}px) y sin desbordar`);
  if(w===390){ await p.$eval('#cnae',e=>e.scrollIntoView({block:'center'})); await p.screenshot({path:'/tmp/cnae.png'});
    // nueva oferta vacía → se apaga; volver → se enciende
    await p.click('#btnNueva').catch(()=>{}); }
  ok(await p.getAttribute('#buscarSdr','href')==='https://sdr.arc.cat/sdr/ListNimas.do?cercaNif=B55318794' && !(await p.locator('#buscarSdr.off').count()), `${w}px: botón SDR activo`);
  const gp=await p.$eval('#cprod',e=>{const t=e.closest('.tel').getBoundingClientRect();return {ta:e.getBoundingClientRect().width,r:t.right,vw:innerWidth}});
  ok(gp.ta>=70 && gp.r<=gp.vw, `${w}px: campo C. productor usable (${Math.round(gp.ta)}px)`);
  await ctx.grantPermissions(['clipboard-read','clipboard-write'],{origin:'file://'}).catch(()=>{});
  const [pop]=await Promise.all([ctx.waitForEvent('page',{timeout:3000}).catch(()=>null), p.click('#buscarSdr')]);
  if(pop) await pop.close().catch(()=>{});
  await p.waitForTimeout(300); const t=await p.textContent('#toast');
  ok(/Codis/.test(t), `${w}px: aviso "${t}"`);
  ok(await p.getAttribute('#buscarFiscal','href')==='https://www.google.com/search?q=Domicilio%20fiscal%20de%20la%20empresa%20con%20NIF%20B55318794', `${w}px: botón domicilio fiscal`);
  const gf=await p.$eval('#calleF',e=>{const t=e.closest('.tel').getBoundingClientRect();return {ta:e.getBoundingClientRect().width,r:t.right,vw:innerWidth}});
  ok(gf.ta>=120 && gf.r<=gf.vw, `${w}px: calle fiscal usable (${Math.round(gf.ta)}px)`);
  if(w===390){ await p.$eval('#calleF',e=>e.scrollIntoView({block:'center'})); await p.screenshot({path:'/tmp/fiscal.png'}); }
  ok(errs.length===0, `${w}px: sin errores ${errs.join('|')}`); await ctx.close(); }
 await b.close(); console.log(fallo? fallo+' FALLOS':'OK'); })();
