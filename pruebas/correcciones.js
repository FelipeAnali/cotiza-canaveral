// Prueba de las 7 correcciones de la revisión de errores
const fs = require('fs');
const { chromium, nube, abrirPC } = require('./comun');
const hoy = new Date().toISOString().slice(0, 10);
const ayer = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
const MAESTRO = { nombre: 'Gabriela', iniciales: 'GA', perfil: 'maestro' };
const LISTAS = { Motivos: ['Precio'], Medios: ['Llamada'], Sedes: [{ codigo: '006', nombre: 'SC LA PRIMERA' }], Asesoras: ['Ana', 'Gabriela'], Presupuestos: { '006': 1000 },
  Repartidores: [{ nombre: 'Carlos', correo: 'c@x.com', tel: '3001112233' }], Futuro: ['dato de una versión nueva'], VersionApp: 5 };
const reg = (c, extra = {}) => ({ id: c.id, cot: c, segs: [], ts: '2026-12-01T00:00:00Z', por: 'Ana', eliminado: false, ...extra });
const cot = (id, cliente, extra = {}) => ({ id, huella: id, asesora: 'Ana', creadoPor: 'Ana', sede: '006', fecha: hoy, cliente, contacto: 'Laura Ríos', documento: '900111222', telefono: '3001234567',
  items: [{ tipo: 'Ancheta personalizada', desc: 'Farolito', cantidad: 10, valorUnit: 10000 }], estado: 'Por despachar', valorFactura: 100000, ...extra });
const ent = (id, fecha, hora, extra = {}) => ({ id, cantidad: 5, fecha, hora, ciudad: 'Cali', direccion: 'Calle 10 # 20-' + hora.slice(0, 2) + ' apartamento 501 torre B conjunto residencial Los Almendros', barrio: 'San Fernando', recibe: 'Marta Gil', telRecibe: '3157778899', entregada: false, ...extra });
const leer = (pc, ruta) => { const v = nube.pc(pc).get(ruta); return v && !v.deleted ? v.content : null; };
(async () => {
  const R = {};
  const browser = await chromium.launch();

  // ---------- 1. listas.json a medio sincronizar: no se reemplaza
  const ROTO = '{"Motivos": ["Precio"], "Sedes": [{"codigo": "006", "nom';
  nube.sembrar('listas.json', ROTO);
  nube.sembrar('datos/COT-AN-0001.json', JSON.stringify(reg(cot('COT-AN-0001', 'Uno SAS', { despacho: { pago: 'Pendiente pago', notas: '', bar: 'campo nuevo', entregas: [ent('a', ayer, '09:00', { entregada: true }), ent('b', hoy, '10:00', { foo: 'campo nuevo' })] } }))));
  {
    const { page, errores } = await abrirPC(browser, 'PCA', MAESTRO);
    await page.waitForTimeout(3000);
    R.listas_rota_sigue_igual = leer('PCA', 'listas.json') === ROTO;
    R.aviso = (await page.locator('.toast').textContent().catch(() => '')).slice(0, 90);
    R.cotizaciones_visibles = await page.locator('aside .nav', { hasText: 'Despachos' }).count();
    // Ajustes con las listas sin leer: no deja guardar
    await page.waitForSelector('.toast', { state: 'detached' });
    await page.getByRole('button', { name: 'Ajustes' }).click();
    await page.getByRole('button', { name: 'Guardar ajustes' }).click();
    await page.waitForTimeout(300);
    R.ajustes_sin_listas = (await page.locator('.modal-pie span').first().textContent()).slice(0, 60);
    R.listas_rota_tras_ajustes = leer('PCA', 'listas.json') === ROTO;
    R.errores_1 = errores.filter(e => !/listas/.test(e));
    await page.context().close();
  }

  // ---------- 2..7 con listas buenas
  nube.sembrar('listas.json', JSON.stringify({ ...LISTAS, ClaveMaestro: 'actual' }));
  const largas = Array.from({ length: 40 }, (_, i) => reg(cot('COT-AN-' + String(100 + i).padStart(4, '0'), 'Cliente ' + i + ' Distribuciones y Eventos SAS', { despacho: { pago: 'Pago confirmado', notas: 'Llamar 30 minutos antes de llegar y preguntar por portería', entregas: [ent('x' + i, hoy, String(8 + (i % 10)).padStart(2, '0') + ':' + String(i % 60).padStart(2, '0'))] } })));
  largas.forEach(r => nube.sembrar(`datos/${r.id}.json`, JSON.stringify(r)));
  nube.sembrar('datos/COT-AN-0002.json', JSON.stringify(reg(cot('COT-AN-0002', 'Dos SAS', { despacho: { pago: 'Pago confirmado', notas: '', entregas: [ent('c', '2026-12-30', '11:00')] } }))));
  nube.sembrar('datos/COT-AN-0003.json', JSON.stringify(reg(cot('COT-AN-0003', 'Nueva Después', { estado: 'Pendiente' }))));
  // Respaldo viejo: con una copia en conflicto aparte (ID provisional) y sin COT-AN-0003
  nube.sembrar('respaldos/2026-12-01.json', JSON.stringify({ fecha: '2026-12-01', listas: { ...LISTAS, ClaveMaestro: 'vieja' }, registros: [
    { ...reg(cot('COT-AN-0001', 'Uno SAS')), _copias: ['COT-AN-0001.json'], _tsArchivo: 'x' },
    { ...reg(cot('COT-AN-0009-PC-X', 'Copia Aparte SAS', { estado: 'Pendiente' })), id: 'COT-AN-0009-PC-X', _copias: ['COT-AN-0009-PC-X.json'] },
    ...largas, reg(cot('COT-AN-0002', 'Dos SAS')),
  ] }));
  const { page, ctx, errores } = await abrirPC(browser, 'PCB', MAESTRO);
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write']);
  page.on('dialog', d => d.accept());
  await page.waitForSelector('.toast', { state: 'detached' });
  R.listas_conservan_desconocido = JSON.parse(leer('PCB', 'listas.json')).Futuro;

  // 6. Cobrar en la entrega que falta (la 1 ya se entregó)
  await page.locator('aside .nav', { hasText: 'Despachos' }).click();
  const ruta = page.locator('.ruta');
  R.cobrar_en_entrega_2 = await ruta.locator('label.ruta-item', { hasText: 'Uno SAS' }).locator('.pago.pend').textContent().catch(() => 'NO SALE');

  // 2b. Marcar la entrega conserva campos que esta versión no conoce
  await ruta.locator('label.ruta-item', { hasText: 'Uno SAS' }).getByRole('button', { name: 'Entregada' }).click();
  await page.waitForTimeout(500);
  const u = JSON.parse(leer('PCB', 'datos/COT-AN-0001.json')).cot.despacho;
  R.conserva_campos = { despacho_bar: u.bar, entrega_foo: u.entregas[1].foo, entregada: u.entregas[1].entregada };

  // 4. Ruta larga (40 entregas): la dirección que se abre es corta y el mensaje completo queda copiado
  await page.evaluate(() => { window.__abierta = []; window.open = u => { window.__abierta.push(u); return null; }; });
  await ruta.getByPlaceholder('Correo de quien entrega').fill('reparto@ejemplo.com');
  for (const app of ['gmail', 'outlook']) {
    await ruta.locator('select[title="Dónde abrir el correo"]').selectOption(app);
    await Promise.all([page.waitForEvent('download'), ruta.getByRole('button', { name: 'Crear correo' }).click()]);
  }
  await ruta.getByRole('button', { name: /WhatsApp/ }).click();
  const abiertas = await page.evaluate(() => window.__abierta);
  R.largo_urls = abiertas.map(x => x.length);
  R.copiado_completo = (await page.evaluate(() => navigator.clipboard.readText())).split('\n').filter(l => l.startsWith('Mapa:')).length;
  R.aviso_largo = (await ruta.locator('.aviso').textContent()).slice(0, 80);

  // 5. Marcar como entregada desde la ficha: la entrega queda entregada
  await page.locator('.seg button', { hasText: 'Todas las ganadas' }).click();
  await page.locator('tbody tr', { hasText: 'Dos SAS' }).first().click();
  await page.getByRole('button', { name: 'Marcar como entregada' }).click();
  await page.getByRole('button', { name: /Guardar cambios/ }).click();
  await page.waitForTimeout(500);
  const d2 = JSON.parse(leer('PCB', 'datos/COT-AN-0002.json')).cot;
  R.ficha_entregada = { estado: d2.estado, entregada: d2.despacho.entregas[0].entregada, recibio: d2.despacho.entregas[0].recibio, fechaReal: d2.despacho.entregas[0].fechaReal === new Date().toLocaleDateString('sv') };

  // 3. Importar Excel con IDs raros
  const bytes = await page.evaluate(() => {
    const ws = XLSX.utils.aoa_to_sheet([['ID', 'Cliente / Empresa', 'Cantidad', 'Valor unitario', 'Estado'], ['15', 'Quince SAS', 2, 1000, 'Pendiente'], ['cot-an-0002', 'Pisaria a Dos', 1, 1000, 'Pendiente'], ['A/B 7', 'Barra SAS', 1, 1000, 'Pendiente']]);
    const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Cotizaciones');
    return [...new Uint8Array(XLSX.write(wb, { bookType: 'xlsx', type: 'array' }))];
  });
  await page.locator('input[type=file]').setInputFiles({ name: 'raros.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer: Buffer.from(bytes) });
  await page.waitForFunction(() => /Importad|No se pudo/.test(document.querySelector('.toast')?.textContent || ''), null, { timeout: 30000 });
  R.importar_aviso = await page.locator('.toast').textContent();
  const archivos = [...nube.pc('PCB').keys()].filter(k => k.startsWith('datos/') && !nube.pc('PCB').get(k).deleted);
  R.archivos_raros = archivos.filter(k => !/^datos\/COT-(?:[A-Z]{2,4}-)?\d{4,}\.json$/.test(k));
  const imp = archivos.map(k => JSON.parse(leer('PCB', k)).cot).filter(c => /Quince|Barra/.test(c.cliente));
  R.importadas = imp.map(c => c.id + ' | ' + c.cliente + ' | ' + c.obs);
  R.dos_no_se_piso = JSON.parse(leer('PCB', 'datos/COT-AN-0002.json')).cot.cliente;

  // 7. Restaurar el respaldo del 01/12
  await page.waitForSelector('.toast', { state: 'detached' });
  await page.getByRole('button', { name: 'Respaldos' }).click();
  const fila = page.locator('.respaldo', { hasText: '01/12/2026' });
  await fila.getByRole('button', { name: 'Restaurar' }).click();
  await fila.getByRole('button', { name: /Seguro/ }).click();
  await page.waitForFunction(() => /restauraron/.test(document.querySelector('.toast')?.textContent || ''), null, { timeout: 60000 });
  R.restaurar_aviso = await page.locator('.toast').textContent();
  const tras = [...nube.pc('PCB').keys()].filter(k => k.startsWith('datos/') && !nube.pc('PCB').get(k).deleted);
  R.restaurar_sin_copias = tras.filter(k => /-PC-/.test(k));
  const regs = tras.map(k => JSON.parse(leer('PCB', k)));
  R.copia_aparte = regs.filter(r => r.cot.cliente === 'Copia Aparte SAS').map(r => r.id);
  R.nueva_a_papelera = regs.find(r => r.id === 'COT-AN-0003').eliminado;
  R.sin_campos_internos = regs.every(r => !('_copias' in r) && !('_tsArchivo' in r));
  R.clave_se_mantiene = JSON.parse(leer('PCB', 'listas.json')).ClaveMaestro === 'actual';
  R.errores = errores;
  await ctx.close();

  // ---------- 2. Copia vieja: una versión más nueva usa la carpeta → no deja guardar
  nube.sincronizar('PCB');
  nube.sembrar('listas.json', JSON.stringify({ ...LISTAS, VersionApp: 99 }));
  {
    const { page, errores } = await abrirPC(browser, 'PCC', { nombre: 'Ana', iniciales: 'AN', perfil: 'cotizaciones' });
    await page.waitForSelector('.toast', { state: 'detached' });
    R.vieja_banner = (await page.locator('.aviso', { hasText: 'vieja' }).first().textContent()).slice(0, 60);
    const antes = leer('PCC', 'datos/COT-AN-0002.json');
    await page.locator('aside .nav', { hasText: 'Cotizaciones' }).click();
    await page.locator('tbody tr', { hasText: 'Dos SAS' }).first().click();
    await page.locator('.modal').getByPlaceholder('Ej: confirma el viernes').fill('nota');
    await page.locator('.modal').getByRole('button', { name: 'Agregar', exact: true }).click();
    await page.getByRole('button', { name: /Guardar/ }).last().click();
    await page.waitForTimeout(500);
    R.vieja_no_escribe = leer('PCC', 'datos/COT-AN-0002.json') === antes;
    R.vieja_error = (await page.locator('.modal-pie').textContent()).slice(0, 60);
    R.errores_vieja = errores;
  }
  console.log(JSON.stringify(R, null, 1));
  await browser.close();
})();
