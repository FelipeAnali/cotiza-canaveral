// Prueba 1: cuánto aguanta la página con muchas cotizaciones
const { chromium, nube, sembrarDatos, abrirPC } = require('./comun');
const N = Number(process.argv[2] || 1000);
(async () => {
  sembrarDatos(N);
  const browser = await chromium.launch();
  const t0 = Date.now();
  const pc = await abrirPC(browser, 'PC1', { nombre: 'Ana Gómez', iniciales: 'AG' });
  const { page } = pc;
  const res = { cotizaciones: N, conectar_ms: Date.now() - t0 };
  // Medir un ciclo de lectura de la carpeta (lo que pasa cada 20 s) y el bloqueo de la pantalla
  res.lectura_ms = await page.evaluate(async () => {
    const t = performance.now();
    document.dispatchEvent(new Event('visibilitychange'));
    await new Promise(ok => { const mira = () => document.querySelector('.estado-arch')?.textContent.includes('Sincronizando') ? setTimeout(mira, 10) : ok(); setTimeout(mira, 30); });
    return Math.round(performance.now() - t);
  });
  for (const tab of ['Cotizaciones', 'Tablero', 'Analítica', 'Inicio']) {
    const t = Date.now();
    await page.locator('aside .nav', { hasText: tab }).click();
    await page.waitForFunction(t => document.querySelector('.barra-sup h1')?.textContent === t, tab);
    await page.evaluate(() => new Promise(requestAnimationFrame));
    res['pestaña_' + tab + '_ms'] = Date.now() - t;
  }
  // Buscar en el listado
  await page.locator('aside .nav', { hasText: 'Cotizaciones' }).click();
  let t = Date.now();
  await page.getByPlaceholder(/Buscar cliente, ID/).pressSequentially('gomez', { delay: 0 });
  await page.evaluate(() => new Promise(requestAnimationFrame));
  res.buscar_5_letras_ms = Date.now() - t;
  // Escribir en una cotización nueva (busca clientes parecidos en cada tecla)
  await page.getByRole('button', { name: 'Nueva cotización' }).click();
  t = Date.now();
  await page.locator('label.campo', { hasText: 'Cliente / Empresa' }).locator('input').pressSequentially('Constructora Rojas', { delay: 0 });
  await page.evaluate(() => new Promise(requestAnimationFrame));
  res.escribir_18_letras_ms = Date.now() - t;
  res.errores = pc.errores;
  console.log(JSON.stringify(res));
  await browser.close();
})();
