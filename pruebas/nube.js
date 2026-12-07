// Simulador de OneDrive: una "nube" y una carpeta local por PC, con sincronización retrasada.
// Si dos PCs cambian el mismo archivo antes de sincronizar, se crea una copia en conflicto
// "<nombre>-<PC>.json", como hace OneDrive.
let ver = 0;
const nube = new Map(); // ruta -> { content, ver }
const pcs = new Map();  // nombre -> Map(ruta -> { content, mod, baseVer, dirty, deleted })
const now = () => Date.now();

function pc(nombre) { if (!pcs.has(nombre)) pcs.set(nombre, new Map()); return pcs.get(nombre); }
function sembrar(ruta, content) { nube.set(ruta, { content, ver: ++ver }); }

function op(nombre, accion, ruta, data) {
  const f = pc(nombre);
  if (accion === 'list') {
    const pref = ruta ? ruta + '/' : '';
    const out = new Map();
    for (const [r, v] of f) {
      if (v.deleted || !r.startsWith(pref)) continue;
      const resto = r.slice(pref.length);
      const i = resto.indexOf('/');
      if (i < 0) out.set(resto, { kind: 'file', mod: v.mod, size: v.content.length });
      else out.set(resto.slice(0, i), { kind: 'directory' });
    }
    return [...out.entries()];
  }
  if (accion === 'read') { const v = f.get(ruta); return v && !v.deleted ? { content: v.content, mod: v.mod, size: v.content.length } : null; }
  if (accion === 'write') { const v = f.get(ruta); f.set(ruta, { content: data, mod: now(), baseVer: v ? v.baseVer : null, dirty: true }); return true; }
  if (accion === 'remove') { const v = f.get(ruta); if (!v || v.deleted) return false; f.set(ruta, { ...v, deleted: true, dirty: true }); return true; }
}

// Sube los cambios de un PC (detecta conflictos) y baja lo que hay en la nube
function sincronizar(nombre) {
  const f = pc(nombre);
  let conflictos = 0;
  for (const [ruta, v] of [...f]) {
    if (!v.dirty) continue;
    const enNube = nube.get(ruta);
    if (v.deleted) { if (enNube && enNube.ver === v.baseVer) nube.delete(ruta); f.delete(ruta); continue; }
    if (enNube && enNube.ver !== v.baseVer) {
      // Conflicto: la versión local se guarda aparte con el nombre del PC
      const copia = ruta.replace(/\.json$/, `-${nombre}.json`);
      nube.set(copia, { content: v.content, ver: ++ver });
      f.delete(ruta);
      conflictos++;
    } else {
      const nv = ++ver;
      nube.set(ruta, { content: v.content, ver: nv });
      f.set(ruta, { ...v, baseVer: nv, dirty: false });
    }
  }
  for (const [ruta, n] of nube) {
    const v = f.get(ruta);
    if (v && v.dirty) continue;
    if (!v || v.baseVer !== n.ver) f.set(ruta, { content: n.content, mod: now(), baseVer: n.ver, dirty: false });
  }
  for (const [ruta, v] of [...f]) if (!v.dirty && !nube.has(ruta)) f.delete(ruta);
  return conflictos;
}

module.exports = { op, sincronizar, sembrar, nube, pcs, pc };
