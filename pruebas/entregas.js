// Prueba de entregas: personas que entregan (Ajustes), mapa, marcar entregada / no entregada de un clic,
// marcar todas, deshacer, detalle en la ficha y mensaje de seguimiento al cliente
const fs = require('fs');
const { chromium, nube, abrirPC } = require('./comun');
const hoy = new Date().toISOString().slice(0, 10);
(async () => {
  const cot = (id, cliente, entregas, extra = {}) => ({ id, huella: id, asesora: 'Ana', creadoPor: 'Ana', sede: '006', fecha: hoy, cliente, contacto: 'laura Ríos', documento: '900111222', telefono: '3001234567',
    items: [{ tipo: 'Ancheta personalizada', desc: 'Farolito', cantidad: 50, valorUnit: 10000 }], estado: 'Por despachar', valorFactura: 500000, despacho: { armado: 'CEDI', pago: 'Pago confirmado', entregas, notas: '' }, ...extra });
  const e = (hora, extra = {}) => ({ id: 'e' + hora, cantidad: 25, fecha: hoy, hora, ciudad: 'Cali', direccion: 'Cra 5 # 10-' + hora.slice(0, 2), barrio: 'Centro', recibe: 'Marta Gil', telRecibe: '3157778899', entregada: false, ...extra });
  const cots = [
    cot('COT-AN-0001', 'Uno SAS', [e('08:00')]),
    cot('COT-AN-0002', 'Dos SAS', [e('09:00'), e('10:00')]),
    cot('COT-AN-0003', 'Tres SAS', [e('11:00')]),
    cot('COT-AN-0004', 'Cuatro SAS', [e('12:00')]),
    cot('COT-AN-0005', 'Abierta SAS', [], { estado: 'Pendiente', proximo: hoy, despacho: undefined }),
  ];
  cots.forEach(c => nube.sembrar(`datos/${c.id}.json`, JSON.stringify({ id: c.id, cot: c, segs: [], ts: '2026-12-01T00:00:00Z', por: 'Ana', eliminado: false })));
  const browser = await chromium.launch();
  const { page, ctx, errores } = await abrirPC(browser, 'PC1', { nombre: 'Gabriela', iniciales: 'GA', perfil: 'maestro' });
  page.on('dialog', d => d.accept());
  const leer = id => JSON.parse(nube.pc('PC1').get(`datos/${id}.json`).content);
  const R = {};
  await page.waitForSelector('.toast', { state: 'detached' });

  // Mensaje de seguimiento al cliente (Inicio)
  R.seguimiento = decodeURIComponent((await page.locator('.alerta', { hasText: 'Abierta SAS' }).locator('a', { hasText: 'WhatsApp' }).getAttribute('href')).split('text=')[1] || '');

  // Ajustes: agregar dos personas que entregan
  await page.getByRole('button', { name: 'Ajustes' }).click();
  for (const [n, c, t] of [['Carlos Pérez', 'carlos@ejemplo.com', '3001112233'], ['Diana Ruiz', 'diana@ejemplo.com', '3104445566']]) {
    await page.getByRole('button', { name: 'Agregar persona' }).click();
    const f = page.locator('.sedes-fila.reps:not(.cab)').last();
    await f.locator('input').nth(0).fill(n); await f.locator('input').nth(1).fill(c); await f.locator('input').nth(2).fill(t);
  }
  await page.getByRole('button', { name: 'Guardar ajustes' }).click();
  await page.waitForTimeout(500);
  R.listas_repartidores = JSON.parse(nube.pc('PC1').get('listas.json').content).Repartidores;

  // Ruta del día
  await page.locator('aside .nav', { hasText: 'Despachos' }).click();
  const ruta = page.locator('.ruta');
  await ruta.locator('select').first().selectOption('Carlos Pérez');
  R.correo_lleno = await ruta.getByPlaceholder('Correo de quien entrega').inputValue();
  R.boton_wa = await ruta.getByRole('button', { name: /WhatsApp/ }).textContent();
  await page.evaluate(() => { window.__abierta = ''; window.open = u => { window.__abierta = u; return null; }; });
  await ruta.getByRole('button', { name: /WhatsApp/ }).click();
  const wa = decodeURIComponent(await page.evaluate(() => window.__abierta));
  R.wa_a_carlos = wa.startsWith('https://wa.me/573001112233?text=');
  R.wa_tiene_mapa = wa.includes('Mapa: https://www.google.com/maps/search/?api=1&query=Cra%205%20%23%2010-08');
  R.wa_saludo = wa.split('\n')[0].slice(-45);
  const [d] = await Promise.all([page.waitForEvent('download'), ruta.getByRole('button', { name: 'Excel de la ruta' }).click()]);
  R.excel_nombre = d.suggestedFilename();
  const b = [...fs.readFileSync(await d.path())];
  R.excel_mapa = await page.evaluate(b => { const ws = XLSX.read(new Uint8Array(b), { type: 'array' }).Sheets.Ruta; const r = XLSX.utils.decode_range(ws['!ref']); for (let c = 0; c <= r.e.c; c++) if (ws[XLSX.utils.encode_cell({ r: 0, c })].v === 'Mapa') { const cel = ws[XLSX.utils.encode_cell({ r: 1, c })]; return [cel.v, cel.l && cel.l.Target.slice(0, 50)]; } }, b);
  R.mapa_en_lista = await ruta.locator('label.ruta-item').first().locator('a', { hasText: 'Mapa' }).count();

  // Un clic: Uno SAS entregada
  await ruta.locator('label.ruta-item', { hasText: 'Uno SAS' }).getByRole('button', { name: 'Entregada' }).click();
  await page.waitForTimeout(400);
  const c1 = leer('COT-AN-0001');
  R.uno = { estado: c1.cot.estado, entrega: (({ entregada, recibio, fechaReal, horaReal, repartidor }) => ({ entregada, recibio, fechaReal: fechaReal === hoy, horaReal: !!horaReal, repartidor }))(c1.cot.despacho.entregas[0]), nota: c1.segs.at(-1).comentario };

  // No se entregó: Tres SAS con motivo rápido
  await ruta.locator('label.ruta-item', { hasText: 'Tres SAS' }).getByRole('button', { name: 'No se entregó' }).click();
  await ruta.getByRole('button', { name: 'Dirección errada' }).click();
  await page.waitForTimeout(400);
  const c3 = leer('COT-AN-0003');
  R.tres = { estado: c3.cot.estado, entregada: c3.cot.despacho.entregas[0].entregada, no: c3.cot.despacho.entregas[0].noEntregada, novedad: c3.cot.despacho.entregas[0].novedad, nota: c3.segs.at(-1).comentario };

  // Quitar Cuatro de la selección y marcar las demás (Dos 9:00 y 10:00) de una vez
  await ruta.locator('label.ruta-item', { hasText: 'Cuatro SAS' }).locator('input').uncheck();
  R.boton_todas = await ruta.locator('.ruta-confirmar button').textContent();
  await ruta.locator('.ruta-confirmar button').click();
  await page.waitForTimeout(600);
  const c2 = leer('COT-AN-0002');
  R.dos = { estado: c2.cot.estado, entregadas: c2.cot.despacho.entregas.map(x => x.entregada), nota: c2.segs.at(-1).comentario };
  R.cuatro_sigue = leer('COT-AN-0004').cot.despacho.entregas[0].entregada;
  R.pendientes = await ruta.locator('label.ruta-item').allTextContents().then(t => t.map(x => x.slice(0, 30)));
  R.resueltas = await ruta.locator('.ruta-item.hecha, .ruta-item.nohecha').allTextContents().then(t => t.map(x => x.slice(0, 70)));

  if (process.argv[2]) { await page.setViewportSize({ width: 1400, height: 1000 }); await ruta.screenshot({ path: process.argv[2] + '-ruta.png' }); }
  // Deshacer la de Uno
  await ruta.locator('.ruta-item.hecha', { hasText: 'Uno SAS' }).getByRole('button', { name: 'Deshacer' }).click();
  await page.waitForTimeout(400);
  const c1b = leer('COT-AN-0001');
  R.uno_deshecho = { estado: c1b.cot.estado, entregada: c1b.cot.despacho.entregas[0].entregada };

  // Ficha de Dos: detalle de la entrega y mapa
  await page.locator('.seg button', { hasText: 'Todas las ganadas' }).click();
  await page.locator('tbody tr', { hasText: 'Dos SAS' }).first().click();
  R.ficha_recibio = await page.locator('.modal .entrega-real input').first().inputValue();
  R.ficha_llevo = await page.locator('.modal .entrega-real .dato-fijo').first().textContent();
  if (process.argv[2]) await page.locator('.modal .entrega').first().screenshot({ path: process.argv[2] + '-ficha.png' });
  R.ficha_mapa = await page.locator('.modal a', { hasText: 'Ver en mapa' }).count();
  await page.locator('.modal').getByTitle('Cerrar').first().click().catch(() => page.keyboard.press('Escape'));
  // Excel de despachos con el resultado
  await page.waitForTimeout(300);
  const [d3] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Excel de esta lista' }).click()]);
  const b3 = [...fs.readFileSync(await d3.path())];
  R.excel_desp = await page.evaluate(b => XLSX.utils.sheet_to_json(XLSX.read(new Uint8Array(b), { type: 'array' }).Sheets.Despachos).map(f => [f['Nombre empresa'], f['¿Entregada?'], f['Recibió'] || '', f['Novedad (no se entregó)'] || '', f['Entregó'] || ''].join(' | ')), b3);
  R.errores = errores;
  console.log(JSON.stringify(R, null, 1));
  await browser.close();
})();
