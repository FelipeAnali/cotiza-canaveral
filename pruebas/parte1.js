// Prueba de la Parte 1: carpeta nueva (sin listas.json) + una cotización antigua tipo "Armada"
const { chromium, nube, abrirPC } = require('./comun');
const hoy = new Date().toISOString().slice(0, 10);
(async () => {
  const vieja = { id: 'COT-BR-0001', huella: 'v1', asesora: 'Beatriz Ríos', creadoPor: 'Beatriz Ríos', sede: 'Tulua', fecha: hoy, cliente: 'Cliente Viejo SAS', contacto: 'Pedro Gil', documento: '900123456', telefono: '3001112233', tipo: 'Armada', cantidad: 4, valorUnit: 25000, total: 100000, estado: 'En proceso', proximo: hoy, segs: [] };
  nube.sembrar('datos/COT-BR-0001.json', JSON.stringify({ id: vieja.id, cot: vieja, segs: [], ts: '2026-12-01T00:00:00Z', por: 'Beatriz Ríos', eliminado: false }));
  const browser = await chromium.launch();
  const { page, errores } = await abrirPC(browser, 'PC1', { nombre: 'Ana Gómez', iniciales: 'AG', perfil: 'maestro' });
  const R = {};
  const toast = async () => { const t = await page.locator('.toast').textContent(); await page.waitForSelector('.toast', { state: 'detached' }); return t; };
  await page.waitForSelector('.toast', { state: 'detached' });
  const tab = n => page.locator('aside .nav', { hasText: n }).click();

  // 1) Cotización antigua "Armada" se ve como Ancheta personalizada, con su sede reconocida
  await tab('Cotizaciones');
  const fila = page.locator('tbody tr', { hasText: 'Cliente Viejo' });
  R.vieja_tipo = (await fila.locator('td').nth(5).textContent()).trim();
  R.vieja_sede = (await fila.locator('td').nth(4).textContent()).trim();

  // 2) Nueva cotización con dos productos
  await page.getByRole('button', { name: 'Nueva cotización' }).click();
  const m = page.locator('.modal');
  R.nueva_sin_botones_estado = await m.locator('.seg').count() === 0;
  await m.locator('label.campo', { hasText: 'Cliente / Empresa' }).locator('input').fill('Empresa Prueba Productos');
  await m.locator('label.campo', { hasText: 'Contacto' }).first().locator('input').fill('Laura Méndez');
  await m.locator('label.campo', { hasText: 'Cédula / NIT' }).locator('input').fill('901.222.333-4');
  // Sede: se escribe el código "6" y el nombre se llena solo
  await m.locator('label.campo', { hasText: 'Código sede' }).locator('input').fill('6');
  R.codigo_6_llena_nombre = await m.locator('label.campo', { hasText: /^Sede/ }).locator('input').inputValue();
  // …y al revés: se escribe el nombre y se llena el código
  await m.locator('label.campo', { hasText: 'Código sede' }).locator('input').fill('');
  await m.locator('label.campo', { hasText: /^Sede/ }).locator('input').fill('sc tulua');
  R.nombre_llena_codigo = await m.locator('label.campo', { hasText: 'Código sede' }).locator('input').inputValue();
  await m.locator('label.campo', { hasText: 'Código sede' }).locator('input').fill('999');
  R.codigo_inexistente = await m.locator('label.campo', { hasText: /^Sede/ }).locator('span').first().textContent().catch(() => '');
  await m.locator('label.campo', { hasText: 'Código sede' }).locator('input').fill('006');
  await m.locator('label.campo', { hasText: /^Sede/ }).locator('input').focus();
  R.sedes_en_lista = await m.locator('.combo-op').count();
  await page.keyboard.press('Escape');
  const prod = i => m.locator('.producto').nth(i);
  await prod(0).locator('select').selectOption('Ancheta personalizada');
  await prod(0).locator('label.campo', { hasText: 'Producto' }).locator('input').fill('Farolito');
  await prod(0).locator('label.campo', { hasText: 'Cantidad' }).locator('input').fill('10');
  // Validación: falta el valor unitario
  await m.locator('.modal-pie .btn.pri').click();
  R.error_sin_valor = await m.locator('.modal-pie span').first().textContent();
  await prod(0).locator('label.campo', { hasText: 'Valor unitario' }).locator('input').fill('50000');
  await m.getByRole('button', { name: 'Agregar producto' }).click();
  await prod(1).locator('select').selectOption('Mercancía');
  R.mercancia_pide_cantidad = await prod(1).locator('label.campo', { hasText: 'Cantidad' }).count() > 0;
  await prod(1).locator('label.campo', { hasText: 'Valor total' }).locator('input').fill('300000');
  R.total_en_ficha = (await m.locator('.fila .total-box').last().textContent()).trim();
  await m.locator('.modal-pie .btn.pri').click();
  R.guardar = await toast();
  const archivo = [...nube.pc('PC1').keys()].find(k => k.startsWith('datos/COT-AG-'));
  const guardada = JSON.parse(nube.pc('PC1').get(archivo).content).cot;
  R.archivo = { id: guardada.id, estado: guardada.estado, tipo: guardada.tipo, sede: guardada.sede, total: guardada.total, items: guardada.items };

  // 3) Los estados solo avanzan: en la ficha de una "En proceso", "Pendiente" está deshabilitado
  await tab('Cotizaciones');
  await page.locator('tbody tr', { hasText: 'Cliente Viejo' }).click();
  R.pendiente_deshabilitado = await page.locator('.modal .seg button', { hasText: 'Pendiente' }).isDisabled();
  R.ganada_habilitada = await page.locator('.modal .seg button', { hasText: 'Por despachar' }).isEnabled();
  await page.locator('.modal-pie .btn', { hasText: 'Cancelar' }).click();
  // …y en el tablero no deja devolverla
  await tab('Tablero');
  await page.locator('.tarjeta', { hasText: 'Cliente Viejo' }).dragTo(page.locator('.col').first());
  R.tablero_devolver = await toast();

  // 4) Filtros
  await tab('Cotizaciones');
  const filas = () => page.locator('tbody tr.clic').count();
  R.filas_sin_filtro = await filas();
  await page.getByPlaceholder('Empresa').fill('prueba productos');
  R.filtro_empresa = await filas();
  await page.getByPlaceholder('Empresa').fill('');
  await page.getByPlaceholder('NIT / Cédula').fill('900123');
  R.filtro_nit = await page.locator('tbody tr.clic').allTextContents().then(t => t.map(x => x.slice(0, 30)));
  await page.getByRole('button', { name: /Quitar filtros/ }).click();
  await page.locator('.filtros select').nth(2).selectOption('Mercancía');
  R.filtro_tipo_mercancia = await filas();
  await page.getByRole('button', { name: /Quitar filtros/ }).click();
  await page.locator('.filtros select').nth(1).selectOption('004');
  R.filtro_sede_tulua = await filas();
  await page.getByRole('button', { name: /Quitar filtros/ }).click();

  // 5) Ajustes: agregar una sede
  await page.getByRole('button', { name: 'Ajustes' }).click();
  R.ajustes_sedes = await page.locator('.sedes-fila:not(.cab):not(.reps)').count();
  await page.getByRole('button', { name: 'Agregar sede' }).click();
  const nueva = page.locator('.sedes-fila:not(.reps)').last();
  await nueva.locator('input').nth(0).fill('999'); await nueva.locator('input').nth(1).fill('sc sede de prueba'); await nueva.locator('input').nth(2).fill('20000000');
  await page.getByRole('button', { name: 'Guardar ajustes' }).click();
  R.ajustes = await toast();
  const ls = JSON.parse(nube.pc('PC1').get('listas.json').content);
  R.listas_json = { sedes: ls.Sedes.length, ultima: ls.Sedes[ls.Sedes.length - 1], presupuestos: ls.Presupuestos, tipos: ls.Tipos };

  // 6) Importar el Excel real "COTIZACIONES PENDIENTES"
  await page.locator('input[type=file]').setInputFiles(process.env.EXCEL_COTIZACIONES);
  R.importar = await page.locator('.toast').textContent({ timeout: 120000 });
  await page.waitForSelector('.toast', { state: 'detached' });
  const regs = [...nube.pc('PC1')].filter(([k]) => k.startsWith('datos/')).map(([, v]) => JSON.parse(v.content).cot).filter(c => c.creadoPor && !/Viejo|Prueba/.test(c.cliente));
  const cuenta = (arr) => arr.reduce((o, x) => (o[x] = (o[x] || 0) + 1, o), {});
  R.importadas = { n: regs.length, tipos: cuenta(regs.map(c => (c.items || []).map(i => i.tipo).join('+') || c.tipo)), sedes: cuenta(regs.map(c => c.sede)), ejemplo: regs.find(c => /Coorporacion Plural/i.test(c.cliente)) };
  await tab('Analítica');
  R.analitica_por_tipo = await page.locator('.card', { has: page.locator('h2', { hasText: /^Por tipo$/ }) }).locator('tbody tr').allTextContents().then(t => t.map(x => x.slice(0, 60)));
  R.errores = errores;
  console.log(JSON.stringify(R, null, 1));
  await browser.close();
})();
