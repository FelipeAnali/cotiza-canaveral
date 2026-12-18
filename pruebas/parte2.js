// Prueba de la Parte 2: perfiles (Cotizaciones / Maestro con clave), Ganada dividida
// en "Por despachar" y "Entregada", formulario de despacho con varias entregas,
// pago con abono, factura POS/Estándar, devolver estados (Maestro) y hoja Despachos del Excel.
const fs = require('fs');
const { chromium, nube, abrirPC } = require('./comun');
const hoy = new Date().toISOString().slice(0, 10);
const manana = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
(async () => {
  const base = { asesora: 'Beatriz Ríos', creadoPor: 'Beatriz Ríos', sede: '006', fecha: hoy, telefono: '3001112233', tipo: 'Ancheta personalizada', cantidad: 4, valorUnit: 25000, total: 100000, segs: [] };
  const sembrar = c => nube.sembrar(`datos/${c.id}.json`, JSON.stringify({ id: c.id, cot: c, segs: [], ts: '2026-12-01T00:00:00Z', por: 'Beatriz Ríos', eliminado: false }));
  // Una "Ganada" de antes (debe verse como Por despachar) y una abierta
  sembrar({ ...base, id: 'COT-BR-0001', huella: 'g1', cliente: 'Ganada Vieja SAS', contacto: 'Pedro Gil Ruiz', documento: '900123456', estado: 'Ganada', valorFactura: 100000, fechaFactura: hoy });
  sembrar({ ...base, id: 'COT-BR-0002', huella: 'a1', cliente: 'Abierta Uno SAS', contacto: 'Lina Mora Paz', documento: '800555666', estado: 'En proceso', proximo: hoy, telefono: '3004445566' });

  const browser = await chromium.launch();
  const { page, errores } = await abrirPC(browser, 'PC1', { nombre: 'Ana Gómez', iniciales: 'AG' });
  const R = {};
  const toast = async () => { const t = await page.locator('.toast').textContent(); await page.waitForSelector('.toast', { state: 'detached' }); return t; };
  await page.waitForSelector('.toast', { state: 'detached' });
  const tab = n => page.locator('aside .nav', { hasText: n }).click();
  const m = page.locator('.modal');
  const campo = (txt, raiz = m) => raiz.locator('.campo', { hasText: txt });
  const archivo = id => JSON.parse(nube.pc('PC1').get(`datos/${id}.json`).content);

  // 1) Perfil Cotizaciones: solo Inicio, Cotizaciones y Tablero
  R.cot_pestanas = await page.locator('aside .nav').allTextContents();
  R.cot_ve_ajustes = await page.getByRole('button', { name: 'Ajustes' }).count();
  await tab('Cotizaciones');
  R.ganada_vieja_badge = await page.locator('tbody tr', { hasText: 'Ganada Vieja' }).locator('.badge').textContent();
  // La ganada se ve pero no se cambia; sí se le pueden agregar notas
  await page.locator('tbody tr', { hasText: 'Ganada Vieja' }).click();
  R.cot_aviso = await m.locator('.aviso').textContent();
  R.cot_cliente_bloqueado = await campo('Cliente / Empresa').locator('input').isDisabled();
  R.cot_despacho_visible = await m.locator('h3', { hasText: 'Despacho' }).count();
  R.cot_pago_bloqueado = await campo('Confirmación de pago').locator('select').isDisabled();
  R.cot_boton_entregada = await m.getByRole('button', { name: 'Marcar como entregada' }).count();
  R.cot_boton_eliminar = await m.getByRole('button', { name: 'Eliminar' }).count();
  R.cot_titulos = await m.locator('h3').allTextContents();
  await campo('¿Qué dijo el cliente?').locator('input').fill('Pregunta cuándo llega');
  await m.getByRole('button', { name: 'Agregar', exact: true }).click();
  await m.locator('.modal-pie .btn.pri').click();
  R.cot_guardar_nota = await toast();
  R.cot_nota_en_archivo = archivo('COT-BR-0001').segs.map(s => s.comentario);
  // En el tablero no puede pasar a Entregada
  await tab('Tablero');
  R.cot_columnas = await page.locator('.col .col-cab .badge').allTextContents();
  await page.locator('.tarjeta', { hasText: 'Abierta Uno' }).dragTo(page.locator('.col', { has: page.locator('.badge', { hasText: 'Entregada' }) }));
  R.cot_tablero_entregada = await toast();
  // Aceptó → Por despachar
  await tab('Inicio');
  await page.locator('.alerta', { hasText: 'Abierta Uno' }).getByRole('button', { name: 'Ver' }).click();
  R.cot_boton_estado_entregada = await m.locator('.seg button', { hasText: 'Entregada' }).count();
  R.cot_botones_estado = await m.locator('#paso-4 .seg button').allTextContents();
  await m.locator('.modal-pie .btn', { hasText: 'Cancelar' }).click();
  await page.locator('.alerta', { hasText: 'Abierta Uno' }).getByRole('button', { name: 'Aceptó' }).click();
  await m.locator('.modal-pie .btn.pri').click();
  R.cot_acepto = await toast();
  R.cot_acepto_estado = archivo('COT-BR-0002').cot.estado;

  // 2) Pasar a Maestro: la primera vez se crea la clave
  await page.getByRole('button', { name: 'Cambiar usuario' }).click();
  await page.locator('.perfil-op', { hasText: 'Maestro' }).click();
  await campo('Cree la clave', page).locator('input').fill('cana2026');
  R.maestro_explica = await page.locator('.caja .pista').textContent();
  await campo('Repita la clave', page).locator('input').fill('cana2026');
  await page.getByRole('button', { name: 'Continuar' }).click();
  await page.waitForSelector('.lateral');
  R.clave_guardada = /^[0-9a-f]{64}$/.test(JSON.parse(nube.pc('PC1').get('listas.json').content).ClaveMaestro || '');
  R.clave_no_en_claro = !nube.pc('PC1').get('listas.json').content.includes('cana2026');
  R.maestro_pestanas = await page.locator('aside .nav').allTextContents();
  // Volver a Cotizaciones y otra vez a Maestro: clave mala y buena
  await page.getByRole('button', { name: 'Cambiar usuario' }).click();
  await page.locator('.perfil-op', { hasText: 'Cotizaciones' }).click();
  await page.getByRole('button', { name: 'Continuar' }).click();
  await page.waitForSelector('.lateral');
  await page.getByRole('button', { name: 'Cambiar usuario' }).click();
  await page.locator('.perfil-op', { hasText: 'Maestro' }).click();
  await campo('Clave de Maestro', page).locator('input').fill('otra');
  await page.getByRole('button', { name: 'Continuar' }).click();
  R.clave_mala = await page.locator('.caja div', { hasText: 'Clave incorrecta' }).last().textContent();
  await campo('Clave de Maestro', page).locator('input').fill('cana2026');
  await page.getByRole('button', { name: 'Continuar' }).click();
  await page.waitForSelector('.lateral');
  R.chip_maestro = await page.locator('.perfil-chip').textContent();

  // 3) Despachos: las dos ganadas salen "Sin programar"
  await tab('Despachos');
  const kpi = t => page.locator('.kpi', { hasText: t }).locator('.val').textContent();
  R.desp_por_despachar = await kpi('Por despachar');
  R.desp_sin_programar = await kpi('Sin programar');
  R.desp_filas = await page.locator('tbody tr.clic').allTextContents().then(t => t.map(x => x.slice(0, 50)));
  await page.locator('tbody tr.clic', { hasText: 'Ganada Vieja' }).click();
  R.pasos_maestro = await m.locator('.paso-chip').allTextContents();
  R.venta_se_carga_a = await campo('La venta se carga a').locator('.dato-fijo').textContent();
  R.opciones_arma = await campo('Dónde se arma').locator('option').count();
  await campo('Dónde se arma').locator('select').selectOption('S:006');
  await campo('Tipo de factura').getByRole('button', { name: 'POS' }).click();
  await campo('Confirmación de pago').locator('select').selectOption('Abono');
  await m.locator('.modal-pie .btn.pri').click();
  R.error_abono = await m.locator('.modal-pie span').first().textContent();
  await campo('Valor abonado').locator('input').fill('40000');
  R.falta_por_pagar = await campo('Valor abonado').locator('span').textContent();
  await m.getByRole('button', { name: 'Agregar entrega' }).click();
  const ent = i => m.locator('.entrega').nth(i);
  R.entrega1_cantidad_sugerida = await campo('Cantidad', ent(0)).locator('input').inputValue();
  await campo('Cantidad', ent(0)).locator('input').fill('3');
  await campo('Fecha de entrega', ent(0)).locator('input').fill(hoy);
  await campo('Hora', ent(0)).locator('input').fill('10:30');
  await campo('Ciudad', ent(0)).locator('input').fill('Cali');
  await campo('Dirección de entrega', ent(0)).locator('input').fill('Cra 1 # 23-45');
  await m.getByRole('button', { name: 'Agregar entrega' }).click();
  R.entrega2_cantidad_sugerida = await campo('Cantidad', ent(1)).locator('input').inputValue();
  R.entrega2_copia_direccion = await campo('Dirección de entrega', ent(1)).locator('input').inputValue();
  R.entrega2_recibe = await campo('Persona que recibe', ent(1)).locator('input').inputValue();
  await campo('Fecha de entrega', ent(1)).locator('input').fill(manana);
  R.programadas = await m.locator('.fila', { hasText: 'Programadas' }).locator('span').first().textContent();
  await m.locator('.modal-pie .btn.pri').click();
  R.guardar_despacho = await toast();
  R.despacho_archivo = archivo('COT-BR-0001').cot.despacho;
  R.despacho_estado = archivo('COT-BR-0001').cot.estado;
  // La pestaña Despachos muestra una fila por entrega
  R.desp_hoy = await kpi('Entregas para hoy');
  R.desp_filas2 = await page.locator('tbody tr.clic').allTextContents().then(t => t.map(x => x.slice(0, 60)));
  // Filtro por tipo de factura (barra de filtros, solo Maestro)
  await tab('Cotizaciones');
  await page.locator('.filtros select').nth(3).selectOption('POS');
  R.filtro_pos = await page.locator('tbody tr.clic').count();
  await page.getByRole('button', { name: /Quitar filtros/ }).click();
  // Marcar como entregada
  await page.locator('tbody tr', { hasText: 'Ganada Vieja' }).click();
  await m.getByRole('button', { name: 'Marcar como entregada' }).click();
  await m.locator('.modal-pie .btn.pri').click();
  R.entregada = await toast();
  R.entregada_estado = archivo('COT-BR-0001').cot.estado;
  // 4) Maestro devuelve el estado desde el tablero (Entregada → En proceso)
  await tab('Tablero');
  await page.locator('.tarjeta', { hasText: 'Ganada Vieja' }).dragTo(page.locator('.col', { has: page.locator('.badge', { hasText: 'En proceso' }) }));
  R.devolver = await toast();
  R.devuelta_estado = archivo('COT-BR-0001').cot.estado;
  R.devuelta_conserva_despacho = !!archivo('COT-BR-0001').cot.despacho;
  // 5) Analítica y Excel con hoja Despachos
  await tab('Analítica');
  R.analitica_kpis = await page.locator('.kpi .lbl').allTextContents();
  const [descarga] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Descargar Excel' }).click()]);
  const bytes = [...fs.readFileSync(await descarga.path())];
  R.excel = await page.evaluate(b => {
    const wb = XLSX.read(new Uint8Array(b), { type: 'array' });
    return { hojas: wb.SheetNames, despachos: XLSX.utils.sheet_to_json(wb.Sheets.Despachos).map(f => [f['ID cotización'], f['Estado'], f['Entrega'], f['Confirmación de pago'], f['Tipo factura']].join(' | ')),
      columnasCot: Object.keys(XLSX.utils.sheet_to_json(wb.Sheets.Cotizaciones)[0] || {}).filter(k => /factura|pago/i.test(k)) };
  }, bytes);
  R.errores = errores;
  console.log(JSON.stringify(R, null, 1));
  await browser.close();
})();
