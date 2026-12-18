// Prueba de la ruta del día: entregas ordenadas por hora, quitar una, Excel, WhatsApp y mensaje para el correo
const fs = require('fs');
const { chromium, nube, abrirPC } = require('./comun');
const hoy = new Date().toISOString().slice(0, 10);
const manana = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
(async () => {
  const cot = (id, cliente, pago, entregas, extra = {}) => ({ id, huella: id, asesora: 'Ana', creadoPor: 'Ana', sede: '006', fecha: hoy, cliente, contacto: 'Laura Ríos Paz', documento: '900111222', telefono: '3001234567',
    items: [{ tipo: 'Ancheta personalizada', desc: 'Farolito', cantidad: 50, valorUnit: 10000 }], estado: 'Por despachar', valorFactura: 500000, despacho: { armado: 'CEDI', pago, abono: pago === 'Abono' ? 200000 : null, entregas, notas: 'Llamar antes' }, ...extra });
  const e = (hora, fecha = hoy, extra = {}) => ({ id: hora + fecha, cantidad: 25, fecha, hora, ciudad: 'Cali', direccion: 'Cra 5 # 10-' + hora.slice(0, 2), barrio: 'Centro', recibe: 'Marta Gil', telRecibe: '3157778899', entregada: false, ...extra });
  const cots = [
    cot('COT-AN-0001', 'Tarde SAS', 'Pago confirmado', [e('15:30')]),
    cot('COT-AN-0002', 'Temprano SAS', 'Pendiente pago', [e('08:00'), e('10:00', manana)]),
    cot('COT-AN-0003', 'Medio Día Ltda', 'Abono', [e('12:00')]),
    cot('COT-AN-0004', 'Ya Entregada', 'Pago confirmado', [e('09:00', hoy, { entregada: true })]),
    cot('COT-AN-0005', 'Otra Cerrada', 'Pago confirmado', [e('11:00')], { estado: 'Entregada' }),
  ];
  cots.forEach(c => nube.sembrar(`datos/${c.id}.json`, JSON.stringify({ id: c.id, cot: c, segs: [], ts: '2026-12-01T00:00:00Z', por: 'Ana', eliminado: false })));
  const browser = await chromium.launch();
  const { page, ctx, errores } = await abrirPC(browser, 'PC1', { nombre: 'Gabriela', iniciales: 'GA', perfil: 'maestro' });
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.waitForSelector('.toast', { state: 'detached' });
  await page.locator('aside .nav', { hasText: 'Despachos' }).click();
  const R = {};
  const ruta = page.locator('.ruta');
  R.fecha_inicial = await ruta.locator('input[type=date]').inputValue();
  R.orden = await ruta.locator('label.ruta-item').allTextContents().then(t => t.map(x => x.slice(0, 45)));
  // Quitar la de las 12 del envío
  await ruta.locator('label.ruta-item', { hasText: 'Medio Día' }).locator('input').uncheck();
  R.resumen = await ruta.locator('.fila .muted').first().textContent();
  // Excel
  const [d] = await Promise.all([page.waitForEvent('download'), ruta.getByRole('button', { name: 'Excel de la ruta' }).click()]);
  R.excel_nombre = d.suggestedFilename();
  const bytes = [...fs.readFileSync(await d.path())];
  R.excel = await page.evaluate(b => { const wb = XLSX.read(new Uint8Array(b), { type: 'array' }); return XLSX.utils.sheet_to_json(wb.Sheets.Ruta).map(f => [f['#'], f['Hora'], f['Cliente'], f['Cobrar'] || ''].join(' | ')); }, bytes);
  // WhatsApp: se abre wa.me con el mensaje
  const [pop] = await Promise.all([ctx.waitForEvent('page'), ruta.getByRole('button', { name: 'Enviar por WhatsApp' }).click()]);
  R.whatsapp_abre_ventana = true;   // (wa.me no se carga en el entorno de prueba)
  await pop.close().catch(() => {});
  // Correo: escribe destinatario, escoge Gmail; descarga el Excel y abre la pestaña con todo escrito
  await ruta.getByPlaceholder('Correo de quien entrega').fill('reparto@ejemplo.com');
  for (const [app, dom] of [['gmail', 'mail.google.com'], ['outlook', 'outlook.office.com/owa/?path=/mail/action/compose'], ['outlook2', 'outlook.office.com/mail/deeplink/compose']]) {
    await ruta.locator('select[title="Dónde abrir el correo"]').selectOption(app);
    // (Outlook/Gmail no cargan en el entorno de prueba: se revisa la dirección que el botón abre)
    await page.evaluate(() => { window.__abierta = ''; window.open = u => { window.__abierta = u; return null; }; });
    const [dc] = await Promise.all([page.waitForEvent('download'), ruta.getByRole('button', { name: 'Crear correo' }).click()]);
    const u = decodeURIComponent(await page.evaluate(() => window.__abierta));
    R['correo_' + app] = { excel: dc.suggestedFilename(), dominio: u.includes(dom), para: u.includes('reparto@ejemplo.com'), asunto: u.includes('Ruta de entregas'), cuerpo: u.includes('Temprano SAS') };
  }
  R.aviso_correo = await ruta.locator('.aviso').textContent();
  // Mensaje (el mismo del correo)
  await ruta.getByRole('button', { name: 'Copiar mensaje' }).click();
  R.mensaje = await page.evaluate(() => navigator.clipboard.readText());
  // Mañana
  await ruta.getByRole('button', { name: 'Mañana' }).click();
  R.manana = await ruta.locator('label.ruta-item').allTextContents().then(t => t.map(x => x.slice(0, 40)));
  // Excel del listado de cotizaciones
  await page.locator('aside .nav', { hasText: 'Cotizaciones' }).click();
  const [d2] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Excel de esta lista' }).click()]);
  const b2 = [...fs.readFileSync(await d2.path())];
  R.excel_lista = await page.evaluate(b => XLSX.utils.sheet_to_json(XLSX.read(new Uint8Array(b), { type: 'array' }).Sheets.Cotizaciones).length, b2);
  // Botón de avisar a quien recibe en la ficha
  await page.locator('tbody tr', { hasText: 'Temprano SAS' }).click();
  R.avisar = (await page.locator('.modal a', { hasText: 'Avisar a quien recibe' }).first().getAttribute('href')).slice(0, 60);
  R.errores = errores;
  console.log(JSON.stringify(R, null, 1));
  await browser.close();
})();
