# Prueba de estrés

Simula la carpeta de OneDrive con varios PCs (sincronización con retraso y copias
en conflicto) y maneja la página real con Playwright.

```bash
node pruebas/volumen.js 3000          # rapidez con 3000 cotizaciones
node pruebas/concurrencia.js 20 15    # 6 asesoras a la vez: 20 nuevas y 15 "No contestó" cada una
node pruebas/guardar-copias.js        # copias en conflicto: se unen o reciben número nuevo
```

Requiere Node y Playwright con Chromium. La ruta de la página está en `comun.js` (URL).

```bash
EXCEL_COTIZACIONES=/ruta/COTIZACIONES_PENDIENTES.xlsx node pruebas/parte1.js   # productos, sedes, estados, filtros, ajustes e importar (como Maestro)
node pruebas/parte2.js     # perfiles (Cotizaciones / Maestro con clave), despachos, entregas, pago, POS/Estándar, Excel
node pruebas/combo.js      # listas desplegables de sede, código y asesora
node pruebas/datos-raros.js # datos con formato raro: ninguna pantalla debe caerse
node pruebas/ruta.js       # ruta del día: orden por hora, Excel, WhatsApp, mensaje del correo
node pruebas/entregas.js   # personas que entregan, mapa, entregada / no entregada de un clic, todas de una vez, deshacer
node pruebas/correcciones.js # revisión de errores: listas.json a medio sincronizar, copia vieja, importar IDs raros, ruta larga, entregada desde la ficha, cobro, restaurar
node pruebas/revision2.js   # ruta sin filtros, Ajustes sin pisar cambios de otra persona, cerrar ficha con cambios, fechas imposibles
```
