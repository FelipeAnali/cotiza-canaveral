// Prueba: datos con formato raro en la carpeta (números en vez de texto, fechas de Excel, productos vacíos…). Ninguna pantalla debe caerse.
const { chromium } = require('playwright');
const fs = require('fs');
const nube = require('./nube');
const MOCK = fs.readFileSync(require('path').join(__dirname, 'mock-fs.js'), 'utf8');
const URL = 'file://' + require('path').resolve(process.argv[2] || require('path').join(__dirname, '..', 'index.html'));
const hoy = new Date().toISOString().slice(0, 10);
// Datos raros: como pueden quedar si alguien edita a mano, si los dejó una versión vieja o si vienen de un Excel extraño
const raros = [
  { id: 'COT-XX-0001', cliente: 12345, contacto: 987, fecha: 46005, sede: { codigo: '006', nombre: 'SC LA PRIMERA' }, estado: 'Ganada', valorFactura: '1.500.000', tipo: 'Armada', cantidad: '5', valorUnit: '1000' },
  { id: 'COT-XX-0002', cliente: 'Fecha texto', fecha: '15/12/2026', proximo: '2026-12-20T00:00:00.000Z', sede: '[object Object]', estado: 'Por despachar', items: null, despacho: { entregas: null, factura: 'pos' } },
  { id: 'COT-XX-0003', cliente: 'Items raros', fecha: hoy, items: [{ tipo: null, cantidad: '3', valorUnit: '2.000' }, null], estado: 'Pendiente', respuesta: { a: 1 }, asesora: 55 },
  { id: 'COT-XX-0004', cliente: null, fecha: '', estado: 'En proceso', sede: 6, motivo: 7, despacho: 'x' },
  { id: 'COT-XX-0005', cliente: 'Entrega rara', fecha: hoy, estado: 'Entregada', valorFactura: 100, despacho: { pago: 'PAGAS', entregas: [null, { cantidad: '2', fecha: 46010, entregada: 'si' }] } },
];
(async () => {
  nube.sembrar('listas.json', JSON.stringify({ Sedes: ['006 - SC LA PRIMERA', { codigo: 7, nombre: 'SC LOS PINOS' }], Asesoras: ['Ana', 3], Motivos: ['Precio'], Medios: ['Llamada'], Presupuestos: { '006': '1000' } }));
  raros.forEach(c => nube.sembrar(`datos/${c.id}.json`, JSON.stringify({ id: c.id, cot: c, segs: [{ fecha: 46000, comentario: 5 }, null].filter(Boolean), ts: '2026-12-01T00:00:00Z', por: 'Ana', eliminado: false })));
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1400, height: 900 } });
  await ctx.addInitScript(([mock, yo]) => { localStorage.setItem('cot_yo', yo); eval(mock); }, [MOCK, JSON.stringify({ nombre: 'Ana', iniciales: 'AN', perfil: 'maestro' })]);
  const page = await ctx.newPage();
  const err = []; page.on('pageerror', e => err.push(e.message.slice(0, 200))); page.on('console', m => m.type() === 'error' && err.push(m.text().slice(0, 200)));
  await page.exposeFunction('__fs', (a, r, d) => nube.op('PC1', a, r, d));
  nube.sincronizar('PC1');
  await page.goto(URL);
  await page.getByRole('button', { name: /Escoger la carpeta compartida/ }).click();
  await page.waitForTimeout(3000);
  for (const t of ['Inicio', 'Cotizaciones', 'Tablero', 'Despachos', 'Analítica']) {
    const n = page.locator('aside .nav', { hasText: t });
    if (!(await n.count())) { console.log(t, ': no se ve el menú (pantalla caída)'); continue; }
    await n.click(); await page.waitForTimeout(400);
    const fallo = await page.locator('h2', { hasText: 'Esta pantalla tuvo un error' }).count();
    console.log(t, ':', fallo ? 'ERROR → ' + (await page.locator('pre').first().textContent()).slice(0, 160) : 'ok');
  }
  // abrir cada ficha
  await page.locator('aside .nav', { hasText: 'Cotizaciones' }).click().catch(() => {});
  const filas = await page.locator('tbody tr.clic').count();
  for (let i = 0; i < filas; i++) {
    await page.locator('tbody tr.clic').nth(i).click(); await page.waitForTimeout(300);
    const ok = await page.locator('.modal').count();
    console.log('ficha', i, ok ? 'ok' : 'FALLÓ');
    if (ok) await page.locator('.modal-pie .btn', { hasText: 'Cancelar' }).click();
  }
  console.log('errores:', [...new Set(err)].slice(0, 4));
  await b.close();
})();
