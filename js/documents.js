/** Documentos del expediente: carga con versiones (Drive: VUCE_SYSTEM_FILES/<expediente>), vista previa y generación de documentos. */
const Docs = (() => {
  const esc = UI.esc;
  const EXT = ['pdf', 'png', 'jpg', 'jpeg', 'xlsx', 'xls', 'csv', 'docx', 'doc'], MAX = 8 * 1024 * 1024;
  const TIPOS = ['Factura Comercial', 'Bill of Lading (BL/HBL)', 'Air Waybill (AWB)', 'Carta Porte (CRT)', 'Packing List', 'Póliza de Seguro', 'Comprobante de Pago',
    'Certificado de Origen', 'Hoja Resumen del Documento Resolutivo (DR)', 'Aviso de Llegada', 'DAM', 'Otros sustentos'];
  const CANALES = ['Carga manual', 'Correo', 'WhatsApp', 'Portal del cliente', 'Portal del proveedor', 'Presencial', 'VUCE / Portal oficial'];
  const toB64 = file => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.onerror = () => rej(new Error('No se pudo leer el archivo')); r.readAsDataURL(file); });
  const extOf = n => (String(n).split('.').pop() || '').toLowerCase();

  /** Vista previa de un documento de Drive (PDF/imagen) o enlace. */
  function preview(d) {
    const ext = extOf(d.Nombre_Archivo), ok = ['pdf', 'png', 'jpg', 'jpeg'].includes(ext) && /^[\w-]+$/.test(d.File_ID);
    UI.modal({ title: `${d.Tipo_Documento} · v${d.Version}`, size: 'max-w-4xl',
      body: ok ? `<iframe class="h-[70vh] w-full rounded border" src="https://drive.google.com/file/d/${d.File_ID}/preview" title="Vista previa"></iframe>
          <p class="mt-2 text-xs text-slate-500">Si no se muestra, verifique que su cuenta de Google tenga acceso a la carpeta. <a class="text-blue-700 underline" target="_blank" rel="noopener" href="${esc(UI.safeUrl(d.URL))}">Abrir en Drive</a></p>`
        : `<p class="empty">Sin vista previa para .${esc(ext)}.<br><a class="text-blue-700 underline" target="_blank" rel="noopener" href="${esc(UI.safeUrl(d.URL))}">Abrir en Drive</a></p>` });
  }

  /** Lista de versiones de un tipo de documento. */
  function versiones(tipo, docs) {
    const v = docs.filter(d => d.Tipo_Documento === tipo);
    const m = UI.modal({ title: 'Versiones · ' + tipo, size: 'max-w-3xl',
      body: v.length ? `<div class="space-y-2">${v.map((d, i) => `<div class="card flex flex-wrap items-center justify-between gap-2 text-sm">
        <div><b>v${esc(d.Version)}</b> ${d.Vigente === 'Sí' ? UI.pill('vigente', 'ok') : UI.pill('anterior', 'mute')} ${d.Generado === 'Sí' ? UI.pill('generado', 'info') : ''}
        <div class="text-xs text-slate-500">${esc(d.Nombre_Archivo)} · ${esc(d.Fecha)} · ${esc(d.Subido_Por)} · canal: ${esc(d.Canal || '—')}</div></div>
        <button type="button" class="icon-btn" data-i="${i}">👁 Ver</button></div>`).join('')}</div>` : '<p class="empty">Sin versiones.</p>' });
    m.body.querySelectorAll('[data-i]').forEach(b => (b.onclick = () => preview(v[+b.dataset.i])));
  }

  /** Cargar un archivo. Si hay expediente, crea una nueva versión ligada al checklist. */
  function uploadDialog({ expediente, operacion, tipo, tipos, onDone }) {
    const m = UI.modal({ title: 'Cargar documento', size: 'max-w-lg',
      body: `<div class="space-y-3">
        <div><label class="lbl">Tipo de documento</label>${tipo ? `<input class="inp" data-tipo value="${esc(tipo)}" disabled>` : `<select class="inp" data-tipo>${(tipos || TIPOS).map(t => `<option>${esc(t)}</option>`).join('')}</select>`}</div>
        <div><label class="lbl">Archivo (${EXT.join(', ')} · máx. 8 MB)</label><input type="file" data-file class="inp" accept=".${EXT.join(',.')}"></div>
        <div class="grid gap-3 sm:grid-cols-2"><div><label class="lbl">Canal de recepción</label><select class="inp" data-canal>${CANALES.map(c => `<option>${esc(c)}</option>`).join('')}</select></div>
        <div><label class="lbl">Vence el (opcional)</label><input type="date" class="inp" data-venc></div></div>
        <p class="text-xs text-slate-500">Cada carga crea una <b>nueva versión</b>; la anterior se conserva en el historial. Un documento ya observado pasa a «En subsanación».</p></div>`,
      footer: '<button type="button" data-close class="btn-secondary">Cancelar</button><button type="button" data-up class="btn-primary">⬆ Subir a Drive</button>' });
    m.footer.querySelector('[data-close]').onclick = m.close;
    const up = m.footer.querySelector('[data-up]');
    up.onclick = async () => {
      const f = m.body.querySelector('[data-file]').files[0];
      if (!f) return UI.toast('Seleccione un archivo', 'warn');
      if (!EXT.includes(extOf(f.name))) return UI.toast('Tipo de archivo no permitido', 'err');
      if (f.size > MAX) return UI.toast('El archivo supera 8 MB', 'err');
      up.disabled = true; up.textContent = 'Subiendo…';
      try {
        const r = await Api.docsUpload({ expediente, operacion, tipoDoc: m.body.querySelector('[data-tipo]').value, nombre: f.name, base64: await toB64(f),
          canal: m.body.querySelector('[data-canal]').value, vencimiento: m.body.querySelector('[data-venc]').value });
        UI.toast('Documento cargado (v' + r.documento.Version + ')', 'ok'); m.close(); if (onDone) onDone(r);
      } catch (e) { UI.toast(e.message, 'err'); up.disabled = false; up.textContent = '⬆ Subir a Drive'; }
    };
  }

  /** Gestor genérico por operación (usado en Despachos). */
  async function open({ operacion }) {
    if (!operacion) return UI.toast('El registro necesita DAM o N° de orden para crear su carpeta.', 'warn');
    const m = UI.modal({ title: 'Documentos · ' + operacion, size: 'max-w-3xl', body: UI.skeleton(2), footer: '<button type="button" data-close class="btn-secondary">Cerrar</button>' });
    m.footer.querySelector('[data-close]').onclick = m.close;
    async function refresh() {
      try {
        const r = await Api.docsList(operacion), docs = r.documentos;
        m.body.innerHTML = `${Auth.can('write') ? '<button type="button" data-up class="btn-primary mb-3">⬆ Cargar documento</button>' : ''}
          ${docs.length ? `<div class="space-y-2">${docs.map((d, i) => `<div class="card flex flex-wrap items-center justify-between gap-2 text-sm"><div><b>${esc(d.Tipo_Documento)}</b> · v${esc(d.Version)}
            <div class="text-xs text-slate-500">${esc(d.Nombre_Archivo)} · ${esc(d.Fecha)} · ${esc(d.Subido_Por)}</div></div><button type="button" class="icon-btn" data-v="${i}">👁 Ver</button></div>`).join('')}</div>` : '<p class="empty">Aún no hay documentos.</p>'}
          ${r.folderUrl ? `<p class="mt-3 text-xs">📁 <a class="text-blue-700 underline" target="_blank" rel="noopener" href="${esc(UI.safeUrl(r.folderUrl))}">Abrir carpeta en Drive</a></p>` : ''}`;
        m.body.querySelectorAll('[data-v]').forEach(b => (b.onclick = () => preview(docs[+b.dataset.v])));
        const u = m.body.querySelector('[data-up]'); if (u) u.onclick = () => uploadDialog({ operacion, onDone: refresh });
      } catch (e) { m.body.innerHTML = `<p class="empty text-red-600">${esc(e.message)}</p>`; }
    }
    refresh();
  }

  /** Aviso de llegada: formulario precargado con el expediente → vista previa / PDF guardado en el checklist. */
  function generarAviso({ exp, cliente, onDone }) {
    const today = new Date().toISOString().slice(0, 10), E = exp, g = k => E[k] || '';
    const F = [['fecha', 'Fecha de emisión', 'date', today], ['consignatario', 'Consignatario', 'text', g('Cliente')], ['atencion', 'Atención', 'text', g('Cliente')],
      ['email', 'Email', 'email', (cliente && cliente.Correo) || ''], ['proveedor', 'Proveedor del servicio', 'text', 'M & V GRUPO LOGISTICO SAC'], ['referencia', 'Referencia', 'text', g('Referencia del Partner')],
      ['mbl', 'MBL', 'text', g('MBL')], ['hbl', 'House B/L (HBL / AWB)', 'text', g('Conocimiento de Embarque (HBL/AWB)')], ['mercancia', 'Mercancía', 'text', 'GENERAL'],
      ['fllegada', 'F. llegada (ETA)', 'date', g('Fecha de Llegada (ETA)')], ['peso', 'Peso', 'text', g('Peso Bruto') ? g('Peso Bruto') + ' Kgs' : ''], ['bultos', 'Total bultos', 'text', g('Bultos')],
      ['puerto', 'Puerto de embarque', 'text', g('Puerto de embarque')], ['nave', 'Nave', 'text', g('Nombre de la Nave')], ['almacen', 'Almacén', 'text', g('Almacén de destino')],
      ['vobo', 'Vo Bo', 'text', 'M & V GRUPO LOGISTICO SAC'], ['fzarpe', 'F. zarpe (ETD)', 'date', g('Fecha de Zarpe (ETD)')], ['express', 'Express release', 'text', g('Express Release') || 'NO'],
      ['opportuario', 'Operador portuario', 'text', g('Operador portuario') || g('Naviera')], ['contenedor', 'Contenedor(es)', 'text', [g('Contenedor'), g('Tipo que se está utilizando')].filter(Boolean).join(' · ')]];
    const m = UI.modal({ title: 'Generar Aviso de llegada', size: 'max-w-4xl',
      body: `<p class="mb-3 rounded-lg bg-sky-50 p-2 text-xs text-sky-800">Documento emitido por M&V al arribo de la nave. Sirve para el <b>endose del BL y el pago de cargos</b>; se requiere antes de numerar la DAM. Revise los datos precargados del expediente.</p>
        <div class="grid grid-cols-1 gap-3 md:grid-cols-2">${F.map(([k, l, t, v]) => `<div><label class="lbl">${l}</label><input class="inp" data-k="${k}" type="${t}" value="${esc(v)}"></div>`).join('')}</div>
        <h4 class="mb-2 mt-4 border-b pb-1 text-xs font-bold uppercase text-blue-900">Gastos de origen / transporte</h4>
        <div data-gastos class="space-y-2"></div><button type="button" data-addg class="btn-secondary mt-2">+ Concepto</button>`,
      footer: '<button type="button" data-close class="btn-secondary">Cancelar</button><button type="button" data-prev class="btn-secondary">👁 Vista previa</button><button type="button" data-save class="btn-primary">💾 Guardar en expediente (PDF)</button>' });
    const box = m.body.querySelector('[data-gastos]');
    const addG = (c = '', mo = 'US$', i = '') => { const d = document.createElement('div'); d.className = 'grid grid-cols-12 gap-2';
      d.innerHTML = `<input class="inp col-span-6" data-c placeholder="Concepto (p. ej. OCEAN FREIGHT)" value="${esc(c)}"><select class="inp col-span-3" data-m><option>US$</option><option>S/</option></select>
        <input class="inp col-span-2" data-i type="number" step="any" min="0" placeholder="Importe" value="${esc(i)}"><button type="button" class="icon-btn col-span-1" aria-label="Quitar">✕</button>`;
      d.querySelector('[data-m]').value = mo; d.querySelector('button').onclick = () => d.remove(); box.appendChild(d); };
    addG('OCEAN FREIGHT'); m.body.querySelector('[data-addg]').onclick = () => addG();
    m.footer.querySelector('[data-close]').onclick = m.close;
    const datos = () => { const o = { gastos: [] }; m.body.querySelectorAll('[data-k]').forEach(i => { o[i.dataset.k] = ['fecha', 'fllegada', 'fzarpe'].includes(i.dataset.k) ? UI.fmtDMY(i.value) : i.value; });
      box.querySelectorAll('.grid').forEach(r => o.gastos.push({ concepto: r.querySelector('[data-c]').value, moneda: r.querySelector('[data-m]').value, importe: r.querySelector('[data-i]').value || 0 })); return o; };
    const call = async guardar => Api.call('docs.generar', { expediente: E['N° de Ítem'], tipo: 'Aviso de Llegada', datos: datos(), guardar }, { timeout: 120000 });
    m.footer.querySelector('[data-prev]').onclick = async () => { try { showHtml('Vista previa · Aviso de llegada', (await call(false)).html); } catch (e) { UI.toast(e.message, 'err'); } };
    const sv = m.footer.querySelector('[data-save]');
    sv.onclick = async () => { sv.disabled = true; sv.textContent = 'Generando PDF…'; try { await call(true); UI.toast('Aviso de llegada guardado en el expediente', 'ok'); m.close(); if (onDone) onDone(); } catch (e) { UI.toast(e.message, 'err'); sv.disabled = false; sv.textContent = '💾 Guardar en expediente (PDF)'; } };
  }
  /** Hoja de control (resumen interno) de un Documento Resolutivo registrado. */
  async function generarDR({ exp, permiso, onDone }) {
    try {
      const html = (await Api.call('docs.generar', { expediente: exp['N° de Ítem'], tipo: 'Hoja de control de DR (resumen interno)', permisoId: permiso.ID_Permiso, guardar: false })).html;
      const m = showHtml('Hoja de control de DR (resumen interno)', html, '<button type="button" data-save class="btn-primary">💾 Guardar en expediente (PDF)</button>');
      const sv = m.footer.querySelector('[data-save]');
      sv.onclick = async () => { sv.disabled = true; try { await Api.call('docs.generar', { expediente: exp['N° de Ítem'], tipo: 'Hoja de control de DR (resumen interno)', permisoId: permiso.ID_Permiso, guardar: true }, { timeout: 120000 }); UI.toast('Hoja de control guardada', 'ok'); m.close(); if (onDone) onDone(); } catch (e) { UI.toast(e.message, 'err'); sv.disabled = false; } };
    } catch (e) { UI.toast(e.message, 'err'); }
  }
  function showHtml(title, html, extraFooter = '') {
    const m = UI.modal({ title, size: 'max-w-4xl', body: '<iframe class="h-[70vh] w-full rounded border bg-white" title="Vista previa"></iframe>',
      footer: `<button type="button" data-close class="btn-secondary">Cerrar</button><button type="button" data-print class="btn-secondary">🖨 Imprimir</button>${extraFooter}` });
    const fr = m.body.querySelector('iframe'); fr.srcdoc = html;
    m.footer.querySelector('[data-close]').onclick = m.close;
    m.footer.querySelector('[data-print]').onclick = () => { try { fr.contentWindow.focus(); fr.contentWindow.print(); } catch (e) { UI.toast('No se pudo imprimir desde la vista previa', 'err'); } };
    return m;
  }
  return { open, preview, versiones, uploadDialog, generarAviso, generarDR, TIPOS };
})();

/** Comprobante electrónico SIMULADO: vista previa lista para imprimir con QR. */
const Comprobante = (() => {
  const esc = UI.esc, fmt = n => Number(n).toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  function html(c) {
    const mon = c.moneda === 'PEN' ? 'S/' : 'US$';
    return `<div class="comp"><div class="wm">SIMULADO</div>
      <div style="display:flex;justify-content:space-between;gap:16px;align-items:flex-start">
        <div><div style="font-size:16px;font-weight:700">${esc(c.emisor.razon)}</div><div>${esc(c.emisor.direccion)}</div></div>
        <div class="box"><div>R.U.C. ${esc(c.emisor.ruc)}</div><div style="font-weight:700;margin:4px 0">${esc(c.tipo)} ELECTRÓNICA</div><div>${esc(c.serie)}-${esc(c.numero)}</div></div>
      </div>
      <table style="margin:12px 0"><tr><td><b>Cliente:</b> ${esc(c.cliente.nombre)}</td><td><b>${esc(c.cliente.tipoDoc)}:</b> ${esc(c.cliente.doc)}</td></tr>
        <tr><td><b>Dirección:</b> ${esc(c.cliente.direccion || '—')}</td><td><b>Fecha de emisión:</b> ${esc(c.fecha)}</td></tr>
        <tr><td><b>Operación / Orden:</b> ${esc(c.orden || '—')}</td><td><b>Moneda:</b> ${esc(c.moneda)}</td></tr></table>
      <table><thead><tr><th>Cant.</th><th>Descripción</th><th>P. Unit.</th><th>Importe</th></tr></thead><tbody>
        ${c.items.map(i => `<tr><td class="r">${esc(i.cantidad)}</td><td>${esc(i.descripcion)}</td><td class="r">${fmt(i.precio)}</td><td class="r">${fmt(i.total)}</td></tr>`).join('')}</tbody></table>
      <div style="display:flex;justify-content:space-between;align-items:flex-end;margin-top:12px">
        <div><div data-qr style="width:112px;height:112px"></div><div style="font-size:9px;margin-top:4px;max-width:260px;word-break:break-all">Hash (simulado): ${esc(c.hash)}</div></div>
        <table style="width:240px"><tr><td>Op. gravada</td><td class="r">${mon} ${fmt(c.subtotal)}</td></tr><tr><td>IGV (18%)</td><td class="r">${mon} ${fmt(c.igv)}</td></tr>
          <tr><th>TOTAL</th><th class="r">${mon} ${fmt(c.total)}</th></tr></table></div>
      <p style="margin-top:10px;font-size:10px;color:#666">Estado: ${esc(c.estado)} · Representación impresa de demostración. No tiene validez tributaria ante SUNAT.</p></div>`;
  }
  function drawQr(el, text) {
    el.innerHTML = '';
    if (window.QRCode) new QRCode(el, { text, width: 112, height: 112, correctLevel: QRCode.CorrectLevel.M });
    else el.textContent = '[QR]';
  }
  function print(c) {
    const pa = document.getElementById('print-area');
    pa.innerHTML = html(c); drawQr(pa.querySelector('[data-qr]'), c.qr);
    window.onafterprint = () => { pa.innerHTML = ''; window.onafterprint = null; };
    setTimeout(() => window.print(), 300); // espera a que el QR se dibuje
  }
  function preview(c) {
    const m = UI.modal({
      title: `${c.tipo} electrónica ${c.serie}-${c.numero}`, size: 'max-w-3xl', body: html(c),
      footer: '<button type="button" data-close class="btn-secondary">Cerrar</button><button type="button" data-print class="btn-primary">🖨️ Imprimir</button>'
    });
    drawQr(m.body.querySelector('[data-qr]'), c.qr);
    m.footer.querySelector('[data-close]').onclick = m.close;
    m.footer.querySelector('[data-print]').onclick = () => print(c);
  }
  return { preview, print };
})();
