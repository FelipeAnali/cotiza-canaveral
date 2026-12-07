// Se inyecta en la página: imita la API de carpetas del navegador usando el simulador de Node.
(() => {
  const llamar = (accion, ruta, data) => window.__fs(accion, ruta, data);
  class Archivo {
    constructor(ruta, name) { this.kind = 'file'; this.ruta = ruta; this.name = name; }
    async getFile() {
      const r = await llamar('read', this.ruta);
      if (!r) throw new DOMException('no existe', 'NotFoundError');
      return { lastModified: r.mod, size: r.size, text: async () => r.content };
    }
    async createWritable() {
      let buf = '';
      return {
        write: async c => { buf = typeof c === 'string' ? c : `[binario ${c.byteLength || c.length} bytes]`; },
        close: async () => { await llamar('write', this.ruta, buf); },
      };
    }
  }
  class Carpeta {
    constructor(ruta, name) { this.kind = 'directory'; this.ruta = ruta; this.name = name; }
    p(n) { return this.ruta ? this.ruta + '/' + n : n; }
    async queryPermission() { return 'granted'; }
    async requestPermission() { return 'granted'; }
    async getDirectoryHandle(n) { return new Carpeta(this.p(n), n); }
    async getFileHandle(n, o = {}) {
      if (!o.create && !(await llamar('read', this.p(n)))) throw new DOMException('no existe', 'NotFoundError');
      return new Archivo(this.p(n), n);
    }
    async removeEntry(n) { if (!(await llamar('remove', this.p(n)))) throw new DOMException('no existe', 'NotFoundError'); }
    async *entries() {
      for (const [n, info] of await llamar('list', this.ruta)) yield [n, info.kind === 'file' ? new Archivo(this.p(n), n) : new Carpeta(this.p(n), n)];
    }
  }
  window.showDirectoryPicker = async () => new Carpeta('', 'Cotizaciones');
})();
