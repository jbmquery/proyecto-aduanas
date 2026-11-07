/** Documentos del expediente: carga con versiones ligada al checklist (Drive) y generación de Aviso de llegada / hoja de control de DR. */
function esc_(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

/** Guarda un archivo en VUCE_SYSTEM_FILES/<operación>, crea versión y actualiza el checklist. (Sin lock: lo toma quien llama.) */
function saveDocument_(o) {
  const folder = opFolder_(o.operacion, true), stamp = Utilities.formatDate(new Date(), TZ, 'yyyyMMdd-HHmmss');
  const file = folder.createFile(Utilities.newBlob(o.bytes, o.mime, safeName_(o.tipo) + '_' + stamp + '_' + o.nombre));
  const all = readAll_('DOCUMENTOS'), same = all.filter(d => d.Operacion === o.operacion && d.Tipo_Documento === o.tipo);
  same.forEach(d => { if (d.Vigente !== 'No') updRow_('DOCUMENTOS', d, { Vigente: 'No' }); });
  const id = o.exp ? o.exp[K_ID] : '';
  const rec = { ID_Documento: nextId_(all, 'ID_Documento', 'DOC'), ID_Expediente: id, Operacion: o.operacion, Tipo_Documento: o.tipo, Nombre_Archivo: o.nombre,
    URL: file.getUrl(), File_ID: file.getId(), Version: String(same.length + 1), Vigente: 'Sí', Canal: o.canal || 'Carga manual',
    Generado: o.generado ? 'Sí' : 'No', Subido_Por: o.user, Fecha: Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd HH:mm') };
  appendObj_('DOCUMENTOS', rec);
  if (o.exp) {
    let slot = slotsOf_(id).find(c => c.Tipo_Documento === o.tipo);
    if (!slot) {
      appendObj_(CK, { ID_Expediente: id, Tipo_Documento: o.tipo, 'Condición': 'OPCIONAL', Obligatorio: 'No', Etapa: STAGES[0], Responsable: o.exp.Responsable || '',
        Estado: 'Pendiente', Fecha_Limite: '', Fecha_Vencimiento: '', 'Versión_Vigente': '', 'Observación': '', Actualizado_Por: o.user, 'Fecha_Actualización': nowStr_() });
      slot = slotsOf_(id).find(c => c.Tipo_Documento === o.tipo);
    }
    const ch = { Estado: /^(Observado|En subsanación)$/.test(slot.Estado) ? 'En subsanación' : 'Por revisar', 'Versión_Vigente': rec.Version,
      Actualizado_Por: o.user, 'Fecha_Actualización': nowStr_() };
    if (o.vencimiento) ch.Fecha_Vencimiento = o.vencimiento;
    updRow_(CK, slot, ch);
    obsOf_(id).filter(x => x.Tipo_Documento === o.tipo && x.Estado === 'Abierta').forEach(x => updRow_('OBSERVACIONES', x, { Estado: 'En subsanación' }));
    setExp_(o.exp, { 'Referencia (Google Drive URL/ID)': folder.getUrl() });
    hito_(id, 'Documento', '«' + o.tipo + '» v' + rec.Version + (o.generado ? ' (generado en el sistema)' : ' cargado') + ' · canal: ' + rec.Canal, o.user);
    expRecalc_(id);
  }
  audit_(o.user, o.generado ? 'GENERAR_DOCUMENTO' : 'SUBIR_DOCUMENTO', 'documentos', rec.ID_Documento, o.operacion + ' / ' + o.tipo + ' v' + rec.Version);
  return { documento: rec, folderUrl: folder.getUrl() };
}

function docsUpload_(p, s) {
  const exp = p.expediente ? expGet_(String(p.expediente)) : null, oper = exp ? exp[K_ID] : safeName_(p.operacion);
  if (!oper) fail_('Indique el expediente u operación / DAM', 'VALIDATION');
  const original = safeName_(p.nombre), ext = (original.split('.').pop() || '').toLowerCase();
  if (!CFG.ALLOWED_EXT[ext]) fail_('Tipo de archivo no permitido (.' + ext + ')', 'VALIDATION');
  if (!p.base64 || p.base64.length * 0.75 > CFG.MAX_FILE_BYTES) fail_('Archivo vacío o mayor a ' + (CFG.MAX_FILE_BYTES / 1048576) + ' MB', 'VALIDATION');
  let bytes;
  try { bytes = Utilities.base64Decode(p.base64); } catch (e) { fail_('Archivo corrupto', 'VALIDATION'); }
  if (!magicOk_(ext, bytes.map(x => x & 0xff))) fail_('El contenido no coincide con la extensión .' + ext, 'VALIDATION');
  const venc = String(p.vencimiento || '');
  if (venc && !isDate_(venc)) fail_('Fecha de vencimiento inválida', 'VALIDATION');
  return withLock_(() => saveDocument_({ exp: exp, operacion: oper, tipo: safeName_(p.tipoDoc || 'Otros sustentos'), nombre: original, bytes: bytes,
    mime: CFG.ALLOWED_EXT[ext], user: s.usuario, canal: String(p.canal || 'Carga manual').slice(0, 40), vencimiento: venc }));
}
function docsList_(p) {
  const id = String(p.expediente || ''), oper = id || safeName_(p.operacion), f = opFolder_(oper, false);
  return { folderUrl: f ? f.getUrl() : '',
    documentos: strip_(readAll_('DOCUMENTOS').filter(d => id ? d.ID_Expediente === id : d.Operacion === oper)).reverse() };
}

/* ---------- plantillas de documentos generados ---------- */
const CSS_DOC = '<style>body{font-family:Arial,Helvetica,sans-serif;font-size:11px;color:#111}h1{font-size:17px;text-align:center;font-style:italic;margin:14px 0 4px}' +
  'table{width:100%;border-collapse:collapse}td,th{padding:3px 5px;vertical-align:top}.b td,.b th{border:1px solid #888}.k{font-weight:bold;width:17%}th{background:#eee}.r{text-align:right}.s{font-size:9.5px;color:#555}</style>';

function tplAviso_(d) {
  const E = CFG.EMISOR, f = (k, v) => '<td class="k">' + k + '</td><td>' + esc_(v) + '</td>';
  const gastos = d.gastos.length ? d.gastos : [{ concepto: '—', moneda: 'US$', importe: 0 }];
  const tot = {}; gastos.forEach(g => { tot[g.moneda] = (tot[g.moneda] || 0) + g.importe; });
  return '<html><head><meta charset="utf-8">' + CSS_DOC + '</head><body>' +
    '<div style="font-size:16px;font-weight:bold;color:#1e3a8a">' + esc_(E.razon) + '</div><div class="s">' + esc_(E.direccion) + ' · RUC ' + esc_(E.ruc) + '</div>' +
    '<h1>AVISO DE LLEGADA</h1><p><i>Callao, ' + esc_(d.fecha) + '</i></p>' +
    '<table><tr>' + f('CONSIGNATARIO', d.consignatario) + f('PROVEEDOR', d.proveedor) + '</tr><tr>' + f('ATENCIÓN', d.atencion) + f('REFERENCIA', d.referencia) + '</tr><tr>' +
    f('EMAIL', d.email) + f('MBL', d.mbl) + '</tr></table><hr>' +
    '<p>Por medio de la presente nos es grato informarles del arribo de su mercadería, la misma que detallamos a continuación.</p><hr>' +
    '<table><tr>' + f('HOUSE B/L', d.hbl) + f('MERCANCÍA', d.mercancia) + '</tr><tr>' + f('F. LLEGADA', d.fllegada) + f('PESO', d.peso) + '</tr><tr>' +
    f('PUERTO EMB.', d.puerto) + f('TOTAL BULTOS', d.bultos) + '</tr><tr>' + f('NAVE', d.nave) + f('ALMACÉN', d.almacen) + '</tr><tr>' +
    f('Vo Bo', d.vobo) + f('F. ZARPE', d.fzarpe) + '</tr><tr>' + f('EXPRESS RELEASE', d.express) + f('OP. PORTUARIO', d.opportuario) + '</tr><tr>' +
    f('CONTENEDOR(ES)', d.contenedor) + '<td></td><td></td></tr></table>' +
    '<p>Sírvase encontrar líneas abajo detalles de los gastos que se generaron por el transporte de su carga.</p>' +
    '<table class="b"><tr><th>CONCEPTO</th><th>MONEDA</th><th class="r">IMPORTE</th></tr>' +
    gastos.map(g => '<tr><td>' + esc_(g.concepto) + '</td><td>' + esc_(g.moneda) + '</td><td class="r">' + g.importe.toFixed(2) + '</td></tr>').join('') +
    Object.keys(tot).map(m => '<tr><th>TOTAL</th><th>' + esc_(m) + '</th><th class="r">' + tot[m].toFixed(2) + '</th></tr>').join('') + '</table>' +
    '<p>Para el endose y pago de los cargos que corresponda, sírvanse indicar a su personal y/o agente de aduana dirigirse a nuestra oficina; portando el conocimiento de embarque original y aviso de llegada.</p>' +
    '<p>El flete y/o demás cargos deberán ser cancelados con cheques en nuestra oficina o abonar a nuestras cuentas:</p><p>' + CFG.BANCOS.map(esc_).join('<br>') + '</p>' +
    '<p>A la orden de <b>' + esc_(E.razon) + '</b></p><p class="s">Horario de atención ' + esc_(CFG.CONTACTO.horario) + '<br>Atentamente, ' + esc_(E.razon) + '<br>' + esc_(E.direccion) + '<br>E-Mail: ' + esc_(CFG.CONTACTO.email) + '</p>' +
    '</body></html>';
}
function tplDR_(x) {
  const row = (k, v) => '<tr><td class="k" style="width:30%">' + k + '</td><td>' + esc_(v || 'Información no disponible') + '</td></tr>';
  return '<html><head><meta charset="utf-8">' + CSS_DOC + '</head><body>' +
    '<h1 style="font-style:normal">HOJA DE CONTROL DE DOCUMENTO RESOLUTIVO</h1>' +
    '<p class="s" style="text-align:center"><b>Resumen interno de M&amp;V.</b> No reemplaza ni imita la «Hoja Resumen del Documento Resolutivo» oficial de la VUCE: el documento oficial debe cargarse en el expediente.</p>' +
    '<table class="b">' + row('Expediente interno', x.ID_Expediente) + row('N° de DR', x['N° de DR']) + row('Código de consulta', x['Código de Consulta']) + row('Entidad', x.Entidad) +
    row('Procedimiento (TUPA)', x['Procedimiento (TUPA)']) + row('SUCE', x.SUCE) + row('Expediente de la entidad', x['Expediente de Entidad']) +
    row('Fecha de emisión', x['Fecha de Emisión']) + row('Fecha de vencimiento', x['Fecha de Vencimiento']) + row('Solicitante (RUC)', x['Solicitante (RUC)']) +
    row('Solicitante', x.Solicitante) + row('Representante legal', x['Representante Legal']) + row('Estado', x.Estado) + row('Observación', x['Observación']) + '</table>' +
    '<p class="s">Generado el ' + esc_(nowStr_()) + ' por el sistema VUCE Demo.</p></body></html>';
}
function docsGenerar_(p, s) {
  const exp = expGet_(String(p.expediente || '')), id = exp[K_ID], tipo = String(p.tipo || ''), t = v => String(v == null ? '' : v).trim().slice(0, 200);
  let html, nombre, tipoGuardado = tipo;
  if (tipo === TIPO_AVISO) {
    const q = p.datos || {}, d = { gastos: [] };
    ['fecha', 'consignatario', 'proveedor', 'atencion', 'referencia', 'email', 'mbl', 'hbl', 'mercancia', 'fllegada', 'peso', 'bultos', 'puerto', 'nave', 'almacen', 'vobo', 'fzarpe', 'express', 'opportuario', 'contenedor']
      .forEach(k => (d[k] = t(q[k])));
    (Array.isArray(q.gastos) ? q.gastos : []).slice(0, 15).forEach(g => {
      const imp = Number(g.importe);
      if (t(g.concepto) && !isNaN(imp) && imp >= 0) d.gastos.push({ concepto: t(g.concepto), moneda: g.moneda === 'S/' ? 'S/' : 'US$', importe: imp });
    });
    html = tplAviso_(d); nombre = 'Aviso_de_llegada_' + id + '.pdf';
  } else if (tipo === 'Hoja de control de DR (resumen interno)') {
    const perm = readAll_('PERMISOS').find(x => x.ID_Permiso === p.permisoId && x.ID_Expediente === id);
    if (!perm) fail_('Registre primero los datos del Documento Resolutivo', 'VALIDATION');
    html = tplDR_(perm); nombre = 'Control_DR_' + t(perm['N° de DR']).replace(/\W/g, '') + '.pdf';
  } else fail_('Tipo de documento no generable', 'VALIDATION');
  if (!p.guardar) return { html: html };
  return withLock_(() => {
    const bytes = Utilities.newBlob(html, 'text/html', 'doc.html').getAs('application/pdf').getBytes();
    return Object.assign({ html: html }, saveDocument_({ exp: expGet_(id), operacion: id, tipo: tipoGuardado, nombre: nombre, bytes: bytes, mime: 'application/pdf',
      user: s.usuario, canal: 'Generado en sistema', generado: true }));
  });
}
