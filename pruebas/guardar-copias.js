const { chromium, nube, sembrarDatos, abrirPC } = require('./comun');
(async () => {
  sembrarDatos(20);
  // Las dos cotizaciones de la prueba quedan abiertas (una Ganada sin NIT no deja guardar, con razón)
  for (const id of ['COT-AG-0001', 'COT-BR-0001']) { const r = JSON.parse(nube.nube.get(`datos/${id}.json`).content); r.cot.estado = 'Pendiente'; nube.sembrar(`datos/${id}.json`, JSON.stringify(r)); }
  const base = JSON.parse(nube.nube.get('datos/COT-AG-0001.json').content);
  // Copia de OTRA cotización con el mismo ID, y copia de la MISMA cotización con otra nota
  const otra = { ...base, ts: new Date().toISOString(), cot: { ...base.cot, huella: 'otra', cliente: 'Cliente Distinto SAS' }, segs: [] };
  const misma = { ...base, ts: new Date().toISOString(), cot: { ...base.cot, obs: 'editada en otro PC' }, segs: [...base.segs, { idCot: base.id, fecha: '2026-12-07', medio: 'Llamada', comentario: 'nota del otro PC', por: 'Bea', _k: 'k-otro' }] };
  const b2 = JSON.parse(nube.nube.get('datos/COT-BR-0001.json').content);
  const mismaB = { ...b2, ts: new Date().toISOString(), cot: { ...b2.cot, obs: 'editada en otro PC' }, segs: [...b2.segs, { idCot: b2.id, fecha: '2026-12-07', medio: 'Llamada', comentario: 'nota del otro PC', por: 'Bea', _k: 'k-otro' }] };
  nube.sembrar('datos/COT-AG-0001-PC-X.json', JSON.stringify(otra));
  nube.sembrar('datos/COT-BR-0001-PC-X.json', JSON.stringify(mismaB));
  const browser = await chromium.launch();
  const { page, errores } = await abrirPC(browser, 'PC1', { nombre: 'Ana Gómez', iniciales: 'AG' });
  await page.waitForSelector('.toast', { state: 'detached' });
  const guardarCliente = async cliente => {
    await page.locator('aside .nav', { hasText: 'Cotizaciones' }).click();
    await page.getByPlaceholder(/Buscar en todo/).fill(cliente);
    await page.locator('tbody tr.clic').first().click();
    await page.locator('.modal-pie .btn.pri').click();
    const t = await page.locator('.toast').textContent();
    await page.waitForSelector('.toast', { state: 'detached' });
    return t;
  };
  const res = {};
  res.guardar_copia_distinta = await guardarCliente('Cliente Distinto');
  res.guardar_copia_misma = await guardarCliente(b2.cot.cliente);
  nube.sincronizar('PC1');
  const archivos = [...nube.nube.keys()].filter(k => k.includes('COT-AG-0001') || k.includes('COT-BR-0001') || k.includes('COT-AG-0021'));
  res.archivos = archivos;
  const fb = JSON.parse(nube.nube.get('datos/COT-BR-0001.json').content);
  res.BR0001_obs = fb.cot.obs; res.BR0001_notas = fb.segs.map(s => s.comentario);
  res.AG0001_cliente = JSON.parse(nube.nube.get('datos/COT-AG-0001.json').content).cot.cliente;
  res.cliente_distinto_quedo_en = [...nube.nube].filter(([k, v]) => v.content.includes('Cliente Distinto')).map(([k]) => k);
  res.copias_que_quedan = [...nube.nube.keys()].filter(k => /-PC-/.test(k));
  res.errores = errores;
  console.log(JSON.stringify(res, null, 1));
  await browser.close();
})();
