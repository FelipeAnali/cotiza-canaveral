// Prueba 2: 6 asesoras al mismo tiempo, OneDrive sincroniza cada ~2 s.
// - Cada una crea cotizaciones nuevas desde la ficha.
// - Todas usan "No contestó" en las MISMAS cotizaciones (choques a propósito).
// - Dos asesoras tienen las mismas iniciales (AG) para forzar IDs repetidos.
// Al final se revisa que no se haya perdido ninguna cotización ni ninguna nota.
const { chromium, nube, sembrarDatos, abrirPC, pick, r, SEDES, TIPOS } = require('./comun');
const NUEVAS = Number(process.argv[2] || 12), RAPIDAS = Number(process.argv[3] || 10);
const ASESORAS = [
  { pc: 'PC-ANA', nombre: 'Ana Gómez', iniciales: 'AG' },
  { pc: 'PC-ANDREA', nombre: 'Andrea García', iniciales: 'AG' },   // mismas iniciales
  { pc: 'PC-BEA', nombre: 'Beatriz Ríos', iniciales: 'BR' },
  { pc: 'PC-CARO', nombre: 'Carolina Díaz', iniciales: 'CD' },
  { pc: 'PC-DANI', nombre: 'Daniela Mesa', iniciales: 'DM' },
  { pc: 'PC-ELE', nombre: 'Elena Soto', iniciales: 'ES' },
];
const esperar = ms => new Promise(ok => setTimeout(ok, ms));

(async () => {
  sembrarDatos(200, { proximoHoy: 8 });   // 8 cotizaciones "para hoy": ahí chocan todas
  const browser = await chromium.launch();
  const pcs = [];
  for (const a of ASESORAS) pcs.push(await abrirPC(browser, a.pc, a));
  // OneDrive: cada PC sincroniza cada 1,5–2,5 s
  let conflictosOneDrive = 0, corriendo = true;
  const sync = (async () => { while (corriendo) { for (const a of ASESORAS) { conflictosOneDrive += nube.sincronizar(a.pc); } await esperar(1500 + r(1000)); } })();

  const creadas = [], notas = [], rechazos = [];
  await Promise.all(pcs.map(async (pc, n) => {
    const { page } = pc;
    for (let i = 0; i < Math.max(NUEVAS, RAPIDAS); i++) {
      // 1) Nueva cotización desde la ficha
      if (i < NUEVAS) {
        const cliente = `Prueba ${pc.nombrePC} ${i}`;
        await page.locator('aside .nav', { hasText: 'Cotizaciones' }).click();
        await page.getByRole('button', { name: 'Nueva cotización' }).click();
        const campo = t => page.locator('.modal label.campo', { hasText: t });
        await campo('Cliente / Empresa').locator('input').fill(cliente);
        await campo('Teléfono').locator('input').fill('31' + String(10000000 + n * 1000 + i));
        await campo(/^Sede/).locator('select').selectOption(pick(SEDES));
        const tipo = pick(TIPOS);
        await campo(/^Tipo \*/).locator('select').selectOption(tipo);
        if (tipo === 'Mercancía') await campo(/^Valor total/).locator('input').fill(String(500000 + i));
        else { await campo(/^Cantidad/).locator('input').fill(String(10 + i)); await campo(/^Valor unitario/).locator('input').fill('45000'); }
        for (let k = 0; k < 3 && await page.locator('.modal').count(); k++) {
          await page.locator('.modal-pie .btn.pri').click();
          await page.waitForFunction(() => !document.querySelector('.modal') || !document.querySelector('.modal-pie .btn.pri')?.disabled, null, { timeout: 15000 });
        }
        await page.waitForSelector('.toast', { state: 'detached', timeout: 15000 }).catch(() => {});
        if (await page.locator('.modal').count()) { rechazos.push(cliente + ': ' + await page.locator('.modal-pie span').first().textContent()); await page.locator('.modal-pie .btn', { hasText: 'Cancelar' }).click(); }
        else creadas.push(cliente);
      }
      // 2) "No contestó" sobre una de las cotizaciones de hoy (las mismas para todas)
      if (i < RAPIDAS) {
        await page.locator('aside .nav', { hasText: 'Inicio' }).click();
        const botones = page.locator('.alerta .rapida.r-nocontesto');
        const cuantos = await botones.count();
        if (cuantos) {
          const fila = botones.nth(r(Math.min(cuantos, 8))).locator('xpath=ancestor::div[contains(@class,"alerta")]');
          const cliente = await fila.locator('.cli').evaluate(e => e.firstChild.textContent.trim());
          await page.waitForSelector('.toast', { state: 'detached', timeout: 15000 }).catch(() => {});
          await fila.locator('.rapida.r-nocontesto').click();
          const t = await page.locator('.toast').textContent({ timeout: 10000 }).catch(() => '');
          if (/volver a contactar/.test(t)) notas.push({ por: pc.usuario.nombre, cliente });
          else rechazos.push('No contestó (' + cliente + '): ' + t);
          await page.waitForSelector('.toast', { state: 'detached', timeout: 10000 }).catch(() => {});
        }
      }
      await esperar(r(400));
    }
  }));

  // Dejar que todo se sincronice y que cada página lea la carpeta (resuelve copias en conflicto)
  for (let k = 0; k < 4; k++) {
    for (const a of ASESORAS) nube.sincronizar(a.pc);
    for (const pc of pcs) await pc.page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await esperar(2500);
  }
  corriendo = false; await sync;
  for (const a of ASESORAS) nube.sincronizar(a.pc);

  // ---- Verificación: lo que ve cada PC, con la misma lectura que usa la página ----
  const vistas = await Promise.all(pcs.map(pc => pc.page.evaluate(async () => {
    const raiz = await showDirectoryPicker();
    const { registros, conflictos } = await leerRegistros(raiz, new Map());
    const d = armarDatos(registros, {});
    return { conflictos, cots: d.cots.map(c => ({ id: c.id, cliente: c.cliente })), notas: d.segs.filter(s => s.comentario === 'No contestó').map(s => ({ por: s.por, idCot: s.idCot })), idCliente: Object.fromEntries(d.cots.map(c => [c.id, c.cliente])) };
  })));
  const firma = v => JSON.stringify(v.cots.map(c => c.id + c.cliente).sort());
  const v0 = vistas[0];
  const clientes = v0.cots.map(c => c.cliente);
  const notasVistas = v0.notas.map(n => ({ por: n.por, cliente: v0.idCliente[n.idCot] }));
  const notasPerdidas = notas.filter(nt => { const i = notasVistas.findIndex(x => x.por === nt.por && x.cliente === nt.cliente); if (i < 0) return true; notasVistas.splice(i, 1); return false; });
  const ids = v0.cots.map(c => c.id);
  console.log(JSON.stringify({
    asesoras: pcs.length,
    cotizaciones_creadas: creadas.length,
    cotizaciones_perdidas: creadas.filter(c => !clientes.includes(c)),
    cotizaciones_duplicadas: creadas.filter(c => clientes.filter(x => x === c).length > 1),
    ids_repetidos: ids.length - new Set(ids).size,
    notas_no_contesto_guardadas: notas.length,
    notas_perdidas: notasPerdidas,
    choques_avisados_a_la_asesora: rechazos.length,
    ejemplos_choque: rechazos.slice(0, 3),
    conflictos_onedrive: conflictosOneDrive,
    copias_pendientes_en_carpeta: v0.conflictos,
    ids_provisionales: ids.filter(x => !/^COT-(?:[A-Z]{2,4}-)?\d{4,}$/.test(x)),
    todas_los_pcs_ven_lo_mismo: vistas.every(v => firma(v) === firma(v0)),
    total_cotizaciones: v0.cots.length,
    errores_js: pcs.flatMap(pc => pc.errores),
  }, null, 1));
  await browser.close();
})();
