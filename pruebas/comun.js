const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const nube = require('./nube');
const MOCK = fs.readFileSync(path.join(__dirname, 'mock-fs.js'), 'utf8');
const URL = 'file://' + path.resolve(__dirname, '..', 'index.html');

const NOMBRES = ['Gabriela','Carlos','Luisa','Andrés','María','Jorge','Paola','Felipe','Diana','Juan','Sandra','Camilo','Natalia','Óscar','Valentina'];
const APELLIDOS = ['Ruiz','Pérez','Gómez','López','Martínez','Rodríguez','Vargas','Castro','Moreno','Rojas','Herrera','Torres'];
const EMPRESAS = ['Constructora','Inversiones','Distribuidora','Clínica','Colegio','Transportes','Agroindustrias','Laboratorios','Hotel','Fundación'];
const SEDES = ['SC GUADALUPE','SC TRIALTO','SC PASOANCHO','SC VALLE DEL LILI','SC CIUDAD JARDÍN'];
const TIPOS = ['Ancheta personalizada','Mercancía'];
const TIPOS_VIEJOS = ['Ancheta personalizada','Mercancía','Armada'];
const r = n => Math.floor(Math.random() * n);
const pick = a => a[r(a.length)];
const iso = d => d.toISOString().slice(0, 10);
const dias = n => { const d = new Date(); d.setDate(d.getDate() + n); return iso(d); };

function sembrarDatos(n, { proximoHoy = 0 } = {}) {
  const ases = ['Ana Gómez', 'Beatriz Ríos', 'Carolina Díaz', 'Daniela Mesa'];
  const ini = ['AG', 'BR', 'CD', 'DM'];
  nube.sembrar('listas.json', JSON.stringify({ Tipos: TIPOS, Estados: ['Pendiente','En proceso','Ganada','Perdida'], Motivos: ['Precio','Competencia','No respondió','Otro'], Medios: ['Llamada','WhatsApp','Correo','Visita'], Sedes: SEDES, Asesoras: ases, Presupuestos: { 'SC GUADALUPE': 50000000 } }));
  const cont = [0, 0, 0, 0];
  for (let i = 0; i < n; i++) {
    const a = r(4); const id = `COT-${ini[a]}-${String(++cont[a]).padStart(4, '0')}`;
    const estado = pick(['Pendiente','Pendiente','En proceso','En proceso','Ganada','Perdida']);
    const abierta = estado === 'Pendiente' || estado === 'En proceso';
    const cant = 5 + r(200), vu = 30000 + r(300) * 1000;
    const cot = {
      id, huella: 'seed-' + i, asesora: ases[a], creadoPor: ases[a], sede: pick(SEDES), fecha: dias(-r(150)),
      cliente: `${pick(EMPRESAS)} ${pick(APELLIDOS)} ${pick(['SAS','Ltda',''])}`.trim(),
      contacto: `${pick(NOMBRES)} ${pick(APELLIDOS)}`, telefono: '3' + String(100000000 + r(899999999)),
      tipo: pick(TIPOS_VIEJOS), cantidad: cant, valorUnit: vu, total: cant * vu, estado,
      proximo: abierta ? (i < proximoHoy ? dias(0) : (r(3) ? dias(r(20) - 5) : null)) : null,
      valorFactura: estado === 'Ganada' ? cant * vu : null, fechaFactura: estado === 'Ganada' ? dias(-r(30)) : null,
      motivo: estado === 'Perdida' ? 'Precio' : null, respuesta: 'Se envió la cotización', actualizado: dias(-r(10)),
    };
    const segs = Array.from({ length: r(5) }, (_, k) => ({ idCot: id, fecha: dias(-r(60)), medio: 'Llamada', comentario: 'Nota ' + k, proximo: null, por: ases[a], _k: id + '-' + k }));
    nube.sembrar(`datos/${id}.json`, JSON.stringify({ id, cot, segs, ts: new Date(Date.now() - r(1e9)).toISOString(), por: ases[a], eliminado: false }));
  }
}

// Abre la página como un PC: con su carpeta simulada y su usuario
async function abrirPC(browser, nombrePC, usuario) {
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 }, deviceScaleFactor: 2 });
  await ctx.addInitScript(([mock, yo]) => { localStorage.setItem('cot_yo', yo); eval(mock); }, [MOCK, JSON.stringify(usuario)]);
  const page = await ctx.newPage();
  const errores = [];
  page.on('pageerror', e => errores.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errores.push(m.text()); });
  await page.exposeFunction('__fs', (accion, ruta, data) => nube.op(nombrePC, accion, ruta, data));
  nube.sincronizar(nombrePC);
  await page.goto(URL);
  await page.getByRole('button', { name: /Escoger la carpeta compartida/ }).click();
  await page.waitForSelector('.lateral', { timeout: 120000 });
  await page.waitForFunction(() => /Conectado/.test(document.querySelector('.toast')?.textContent || ''), null, { timeout: 120000 });
  return { page, ctx, errores, nombrePC, usuario };
}

module.exports = { chromium, nube, sembrarDatos, abrirPC, pick, r, SEDES, TIPOS };
