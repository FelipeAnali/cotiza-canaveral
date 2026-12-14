const { chromium, nube, sembrarDatos, abrirPC } = require('./comun');
(async () => {
  sembrarDatos(30);
  const ls = JSON.parse(nube.nube.get('listas.json').content); delete ls.Sedes; nube.sembrar('listas.json', JSON.stringify(ls));
  const browser = await chromium.launch();
  const { page, errores } = await abrirPC(browser, 'PC1', { nombre: 'Ana Gómez', iniciales: 'AG' });
  await page.waitForSelector('.toast', { state: 'detached' });
  const R = {};
  await page.locator('aside .nav', { hasText: 'Cotizaciones' }).click();
  await page.getByRole('button', { name: 'Nueva cotización' }).click();
  const m = page.locator('.modal');
  const cod = m.locator('label.campo', { hasText: 'Código sede' }).locator('input');
  const nom = m.locator('label.campo', { hasText: /^Sede/ }).locator('input');
  // Al entrar al campo se ven todas
  await cod.click();
  R.al_entrar = await m.locator('.combo-op').count();
  await page.screenshot({ path: require('os').tmpdir() + '/4-lista-codigo.png' });
  // Teclado: escribir "pal" en Sede, bajar con la flecha y Enter
  await nom.click(); await nom.pressSequentially('pal');
  R.filtradas_pal = await m.locator('.combo-op b').allTextContents();
  await page.screenshot({ path: require('os').tmpdir() + '/5-lista-sede.png' });
  await page.keyboard.press('ArrowDown'); await page.keyboard.press('Enter');
  R.teclado = { sede: await nom.inputValue(), codigo: await cod.inputValue(), lista_cerrada: await m.locator('.combo-lista').count() === 0 };
  // Mouse: escoger desde la flecha del código
  await cod.fill(''); await page.keyboard.press('Escape'); await m.locator('label.campo', { hasText: 'Código sede' }).locator('.combo-flecha').click();
  await m.locator('.combo-op', { hasText: 'SC PANCE' }).click();
  R.mouse = { codigo: await cod.inputValue(), sede: await nom.inputValue() };
  // Clic por fuera cierra la lista
  await cod.click(); await m.locator('.modal-cab .titulo').click();
  R.clic_fuera_cierra = await m.locator('.combo-lista').count() === 0;
  // Asesora
  const ase = m.locator('label.campo', { hasText: 'Asesor(a)' }).locator('input');
  await ase.fill(''); await ase.pressSequentially('dan');
  R.asesoras_dan = await m.locator('.combo-op b').allTextContents();
  await page.keyboard.press('Enter');
  R.asesora = await ase.inputValue();
  R.errores = errores;
  console.log(JSON.stringify(R, null, 1));
  await browser.close();
})();
