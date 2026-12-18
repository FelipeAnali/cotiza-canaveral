// Prueba de la segunda revisión: ruta sin filtros, Ajustes sin pisar cambios, cerrar ficha con cambios, fechas imposibles
const { chromium, nube, abrirPC } = require('./comun');
const hoy = new Date().toLocaleDateString('sv');
const MAESTRO = { nombre: 'Gabriela', iniciales: 'GA', perfil: 'maestro' };
const LISTAS = { Motivos: ['Precio'], Medios: ['Llamada'], Sedes: [{ codigo: '006', nombre: 'SC LA PRIMERA' }], Asesoras: ['Ana', 'Beto'], Repartidores: [], VersionApp: 5 };
const cot = (id, cliente, asesora) => ({ id, huella: id, asesora, creadoPor: asesora, sede: '006', fecha: hoy, cliente, contacto: 'Laura Ríos', documento: '900111222', telefono: '3001234567',
  items: [{ tipo: 'Ancheta personalizada', desc: 'Farolito', cantidad: 10, valorUnit: 10000 }], estado: 'Por despachar', valorFactura: 100000,
  despacho: { pago: 'Pago confirmado', notas: '', entregas: [{ id: 'e' + id, cantidad: 10, fecha: hoy, hora: '09:00', direccion: 'Calle 1', ciudad: 'Cali', entregada: false }] } });
(async () => {
  const R = {};
  nube.sembrar('listas.json', JSON.stringify(LISTAS));
  [['COT-AN-0001', 'Uno SAS', 'Ana'], ['COT-AN-0002', 'Dos SAS', 'Ana'], ['COT-BE-0001', 'Tres SAS', 'Beto']].forEach(([id, c, a]) =>
    nube.sembrar(`datos/${id}.json`, JSON.stringify({ id, cot: cot(id, c, a), segs: [], ts: '2026-12-01T00:00:00Z', por: a, eliminado: false })));
  const browser = await chromium.launch();
  const { page, errores } = await abrirPC(browser, 'PC1', MAESTRO);
  const dialogos = [];
  let responder = true;
  page.on('dialog', d => { dialogos.push(d.message().slice(0, 40)); responder ? d.accept() : d.dismiss(); });
  await page.waitForSelector('.toast', { state: 'detached' });

  // 1. Filtro de asesora puesto: la ruta igual trae las 3
  await page.locator('.filtros select').first().selectOption('Beto');
  await page.locator('aside .nav', { hasText: 'Despachos' }).click();
  R.ruta_con_filtro = await page.locator('.ruta label.ruta-item').count();
  R.tabla_con_filtro = await page.locator('tbody tr').count();
  await page.getByRole('button', { name: /Quitar filtros/ }).click();

  // 2a. Ajustes: otra persona cambia las sedes mientras está abierto; aquí se cambian los motivos → se guardan los dos
  const otroPC = cambio => { const l = JSON.parse(nube.nube.get('listas.json').content); cambio(l); nube.sembrar('listas.json', JSON.stringify(l)); nube.sincronizar('PC1'); };
  await page.getByRole('button', { name: 'Ajustes' }).click();
  otroPC(l => { l.Sedes.push({ codigo: '007', nombre: 'SC NUEVA OTRA PERSONA' }); });
  await page.locator('label.campo', { hasText: 'Motivos de pérdida' }).locator('textarea').fill('Precio\nCompetencia');
  await page.getByRole('button', { name: 'Guardar ajustes' }).click();
  await page.waitForTimeout(500);
  let l = JSON.parse(nube.pc('PC1').get('listas.json').content);
  R.guardo_ambos = { motivos: l.Motivos, sedes: l.Sedes.map(s => s.codigo) };
  // 2b. Los dos cambian la misma lista → no se guarda y se explica
  await page.getByRole('button', { name: 'Ajustes' }).click();
  otroPC(l => { l.Motivos = ['Precio', 'Competencia', 'Otro de la otra persona']; });
  await page.locator('label.campo', { hasText: 'Motivos de pérdida' }).locator('textarea').fill('Precio\nCompetencia\nMío');
  await page.getByRole('button', { name: 'Guardar ajustes' }).click();
  await page.waitForTimeout(500);
  R.conflicto_msg = (await page.locator('.modal-pie span').first().textContent()).slice(0, 70);
  R.motivos_no_pisados = JSON.parse(nube.pc('PC1').get('listas.json').content).Motivos;
  // 2c. Clic afuera ya no cierra Ajustes
  await page.mouse.click(5, 5);
  R.ajustes_sigue_abierto = await page.locator('.modal', { hasText: 'Guardar ajustes' }).count();
  await page.locator('.modal-pie .btn', { hasText: 'Cancelar' }).click();

  // 3. Ficha nueva con algo escrito: el clic afuera pregunta
  await page.locator('aside .nav', { hasText: 'Cotizaciones' }).click();
  await page.getByRole('button', { name: 'Nueva cotización' }).click();
  await page.locator('.modal label.campo', { hasText: 'Cliente / Empresa' }).locator('input').fill('Cliente a medias');
  responder = false;
  await page.mouse.click(5, 5);
  R.no_cierra_si_dice_no = await page.locator('.modal').count();
  responder = true;
  await page.mouse.click(5, 5);
  R.cierra_si_dice_si = await page.locator('.modal').count();
  // Sin cambios: cierra sin preguntar
  const antes = dialogos.length;
  await page.locator('tbody tr', { hasText: 'Uno SAS' }).click();
  await page.mouse.click(5, 5);
  R.sin_cambios_no_pregunta = { cerrada: await page.locator('.modal').count() === 0, dialogos: dialogos.length - antes };
  R.dialogos = dialogos;

  // 4. Fechas
  R.fechas = await page.evaluate(() => ['18/12/2026', '12/18/2026', '31/02/2026', '2026-18-12', '5/1/2026', '2026-12-18'].map(x => x + ' → ' + aISO(x)));
  R.errores = errores;
  console.log(JSON.stringify(R, null, 1));
  await browser.close();
})();
