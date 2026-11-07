/**
 * Módulo de verificación documentaria asistida por reglas (A3 SIN inteligencia artificial).
 * El personal captura lo que lee en cada documento (con su fuente: página/fragmento); el sistema aplica reglas
 * configurables y propone alertas. NUNCA aprueba ni modifica documentos: la decisión es siempre humana.
 */
const VD = { F: 'Factura Comercial', T: 'Documento de Transporte (BL/AWB/CRT)', P: 'Packing List', C: 'Comprobante de Pago' };
const VERIF_DOCS = (() => {
  const o = {};
  o[VD.F] = ['Emisor', 'Consignatario', 'Fecha', 'Número', 'Descripción', 'Cantidad', 'Unidad', 'Bultos', 'Peso Bruto', 'Volumen (CBM)', 'Incoterm', 'Importe Total', 'Moneda', 'Referencia de Transporte'];
  o[VD.T] = ['Emisor', 'Consignatario', 'Fecha', 'Número', 'Descripción', 'Bultos', 'Peso Bruto', 'Volumen (CBM)', 'Referencia de Transporte'];
  o[VD.P] = ['Emisor', 'Consignatario', 'Fecha', 'Número', 'Descripción', 'Cantidad', 'Unidad', 'Bultos', 'Peso Bruto', 'Volumen (CBM)', 'Referencia de Transporte'];
  o[VD.C] = ['Fecha', 'Número', 'Importe Total', 'Moneda', 'Referencia'];
  return o;
})();

/* ---------- normalización y comparación tolerante (no exige coincidencia literal) ---------- */
function norm_(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9 ]/g, '').replace(/\s+/g, ' ').trim(); }
function similar_(a, b) {
  const x = norm_(a), y = norm_(b);
  if (!x || !y) return false;
  if (x === y) return true;
  const A = x.split(' '), B = y.split(' '), inter = A.filter(t => B.indexOf(t) >= 0).length, uni = new Set(A.concat(B)).size;
  if (inter / uni >= 0.8) return true;
  const small = A.length <= B.length ? A : B, big = A.length <= B.length ? B : A;
  return small.length >= 2 && small.every(t => big.indexOf(t) >= 0);
}
function parseNum_(v) {
  let t = String(v || '').replace(/[^0-9.,-]/g, '');
  if (!/\d/.test(t)) return NaN;
  const lc = t.lastIndexOf(','), ld = t.lastIndexOf('.');
  if (lc >= 0 && ld >= 0) t = lc > ld ? t.replace(/\./g, '').replace(',', '.') : t.replace(/,/g, '');
  else if (lc >= 0) t = /,\d{1,2}$/.test(t) ? t.replace(',', '.') : t.replace(/,/g, '');
  else if ((t.match(/\./g) || []).length > 1) t = t.replace(/\./g, '');
  return Number(t);
}
function parseDate_(v) {
  const t = String(v || '').trim();
  let m = t.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return m[1] + '-' + m[2] + '-' + m[3];
  m = t.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})$/);
  return m ? m[3] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[1]).slice(-2) : '';
}

function evalRegla_(r, V) {
  const A = V[r.Documento_A] || {}, B = V[r.Documento_B] || {}, cB = r.Campo_B || r.Campo;
  const a = (A[r.Campo] && A[r.Campo].Valor) || '', b = (B[cB] && B[cB].Valor) || '', tol = Number(r.Tolerancia) || 0;
  const res = (estado, detalle) => ({ estado: estado, detalle: detalle, valA: a, valB: b });
  if (r.Tipo === 'OBLIGATORIO') {
    if (!Object.keys(A).length) return res('NO_EVALUABLE', 'Documento «' + r.Documento_A + '» sin captura');
    return a ? res('OK', '') : res('ALERTA', 'Campo obligatorio «' + r.Campo + '» sin dato en ' + r.Documento_A);
  }
  if (!Object.keys(A).length || !Object.keys(B).length) return res('NO_EVALUABLE', 'Falta captura de ' + (!Object.keys(A).length ? r.Documento_A : r.Documento_B));
  if (!a || !b) return res('NO_EVALUABLE', 'Información no disponible: ' + (!a ? r.Campo + ' en ' + r.Documento_A : cB + ' en ' + r.Documento_B));
  if (r.Tipo === 'IGUAL') return similar_(a, b) ? res('OK', '') : res('ALERTA', '«' + a + '» (' + r.Documento_A + ') difiere de «' + b + '» (' + r.Documento_B + ')');
  if (r.Tipo === 'CONTIENE') { const x = norm_(a), y = norm_(b); return (x && y && (x.indexOf(y) >= 0 || y.indexOf(x) >= 0)) ? res('OK', '') : res('ALERTA', '«' + a + '» no guarda relación con «' + b + '»'); }
  if (r.Tipo === 'NUMERICO') {
    const x = parseNum_(a), y = parseNum_(b);
    if (isNaN(x) || isNaN(y)) return res('NO_EVALUABLE', 'Valor no numérico en ' + r.Campo);
    const diff = Math.max(Math.abs(x), Math.abs(y)) === 0 ? 0 : Math.abs(x - y) / Math.max(Math.abs(x), Math.abs(y)) * 100;
    return diff <= tol + 1e-9 ? res('OK', '') : res('ALERTA', a + ' vs ' + b + ': diferencia de ' + round2_(diff) + '% (tolerancia ' + tol + '%)');
  }
  if (r.Tipo === 'FECHA_MENOR_IGUAL') {
    const x = parseDate_(a), y = parseDate_(b);
    if (!x || !y) return res('NO_EVALUABLE', 'Fecha no interpretable');
    return x <= y ? res('OK', '') : res('ALERTA', x + ' (' + r.Documento_A + ') es posterior a ' + y + ' (' + r.Documento_B + ')');
  }
  return res('NO_EVALUABLE', 'Tipo de regla desconocido');
}

/* ---------- acciones ---------- */
function verifEstado_(p) {
  const id = String(p.expediente || ''); expGet_(id);
  return { catalogo: VERIF_DOCS, valores: strip_(readAll_('VERIFICACION_CAMPOS').filter(v => v.ID_Expediente === id)),
    revisiones: strip_(readAll_('REVISIONES').filter(r => r.ID_Expediente === id)).reverse() };
}
function verifGuardar_(p, s) {
  const id = String(p.expediente || ''), doc = String(p.documento || ''), cat = VERIF_DOCS[doc];
  if (!cat) fail_('Documento no reconocido para verificación', 'VALIDATION');
  return withLock_(() => {
    expGet_(id);
    const ex = readAll_('VERIFICACION_CAMPOS').filter(v => v.ID_Expediente === id && v.Documento === doc);
    let n = 0;
    (Array.isArray(p.campos) ? p.campos : []).forEach(c => {
      if (cat.indexOf(c.campo) < 0) return;
      const valor = String(c.valor || '').trim().slice(0, 300), fuente = String(c.fuente || '').trim().slice(0, 200), cur = ex.find(v => v.Campo === c.campo);
      if (cur) { if (cur.Valor !== valor || cur.Fuente !== fuente) { updRow_('VERIFICACION_CAMPOS', cur, { Valor: valor, Fuente: fuente, Verificado_Por: s.usuario, Fecha: nowStr_() }); n++; } }
      else if (valor || fuente) { appendObj_('VERIFICACION_CAMPOS', { ID_Expediente: id, Documento: doc, Campo: c.campo, Valor: valor, Fuente: fuente, Verificado_Por: s.usuario, Fecha: nowStr_() }); n++; }
    });
    if (n) { hito_(id, 'Verificación', 'Captura de «' + doc + '»: ' + n + ' campo(s) actualizados', s.usuario); audit_(s.usuario, 'VERIF_CAPTURA', 'servicio', id, doc); }
    return { actualizados: n };
  });
}
function verifEjecutar_(p, s) {
  const id = String(p.expediente || '');
  return withLock_(() => {
    expGet_(id);
    const V = {};
    readAll_('VERIFICACION_CAMPOS').filter(v => v.ID_Expediente === id).forEach(v => ((V[v.Documento] = V[v.Documento] || {})[v.Campo] = v));
    const out = { ok: 0, alertas: [], noEvaluables: [] };
    readAll_('REGLAS_VALIDACION').filter(r => /^s[ií]$/i.test(r.Activa)).forEach(r => {
      const x = evalRegla_(r, V);
      if (x.estado === 'OK') out.ok++;
      else if (x.estado === 'NO_EVALUABLE') out.noEvaluables.push({ regla: r.Nombre, motivo: x.detalle });
      else out.alertas.push({ r: r, x: x });
    });
    const all = readAll_('REVISIONES'), mine = all.filter(x => x.ID_Expediente === id), vivas = {};
    out.alertas.forEach(a => {
      vivas[a.r.ID_Regla + '|' + a.x.valA + '|' + a.x.valB] = 1;
      if (!mine.some(m => m.ID_Regla === a.r.ID_Regla && m.Valor_A === a.x.valA && m.Valor_B === a.x.valB)) {
        const rec = { ID_Revision: nextId_(all, 'ID_Revision', 'REV'), ID_Expediente: id, ID_Regla: a.r.ID_Regla, Regla: a.r.Nombre, Campo: a.r.Campo,
          Documentos: a.r.Documento_A + (a.r.Documento_B ? ' ↔ ' + a.r.Documento_B : ''), Valor_A: a.x.valA, Valor_B: a.x.valB, Detalle: a.x.detalle,
          Severidad: a.r.Severidad || 'Media', Propuesta: a.r.Propuesta_Correccion || '', 'Decisión': 'Pendiente', 'Motivo_Decisión': '', Decidido_Por: '',
          'Fecha_Decisión': '', 'Fecha_Detección': nowStr_(), ID_Observacion: '' };
        appendObj_('REVISIONES', rec); all.push(rec);
      }
    });
    mine.forEach(m => { if (m['Decisión'] === 'Pendiente' && !vivas[m.ID_Regla + '|' + m.Valor_A + '|' + m.Valor_B])
      updRow_('REVISIONES', m, { 'Decisión': 'Obsoleta', 'Motivo_Decisión': 'Los valores capturados cambiaron', 'Fecha_Decisión': nowStr_() }); });
    const sinCaptura = Object.keys(VERIF_DOCS).filter(d => !V[d]);
    hito_(id, 'Verificación', 'Verificación por reglas ejecutada: ' + out.alertas.length + ' alerta(s), ' + out.ok + ' OK', s.usuario);
    audit_(s.usuario, 'VERIF_EJECUTAR', 'servicio', id, out.alertas.length + ' alertas');
    return { resumen: { ok: out.ok, alertas: out.alertas.length, noEvaluables: out.noEvaluables.length }, noEvaluables: out.noEvaluables, sinCaptura: sinCaptura,
      revisiones: strip_(readAll_('REVISIONES').filter(r => r.ID_Expediente === id)).reverse() };
  });
}
function verifDecidir_(p, s) {
  const dec = String(p.decision || ''), motivo = String(p.motivo || '').trim();
  if (['Confirmada', 'Falso positivo', 'Corregida'].indexOf(dec) < 0) fail_('Decisión inválida', 'VALIDATION');
  if (dec === 'Falso positivo' && motivo.length < 5) fail_('Indique por qué es un falso positivo (mín. 5 caracteres)', 'VALIDATION');
  return withLock_(() => {
    const rev = readAll_('REVISIONES').find(r => r.ID_Revision === p.revision);
    if (!rev) fail_('Revisión no encontrada', 'NOT_FOUND');
    if (rev['Decisión'] !== 'Pendiente') fail_('La alerta ya fue resuelta (' + rev['Decisión'] + ')', 'VALIDATION');
    const ch = { 'Decisión': dec, 'Motivo_Decisión': motivo, Decidido_Por: s.usuario, 'Fecha_Decisión': nowStr_() };
    if (dec === 'Confirmada') {
      const regla = readAll_('REGLAS_VALIDACION').find(r => r.ID_Regla === rev.ID_Regla) || {}, docA = regla.Documento_A || '';
      const o = obsCrearInterno_(expGet_(rev.ID_Expediente), { tipo: docA === VD.C ? '' : docA, campo: rev.Campo, motivo: rev.Regla, detalle: rev.Detalle,
        propuesta: rev.Propuesta, destinatario: (docA === VD.F || docA === VD.P) ? 'Proveedor' : 'Cliente', severidad: rev.Severidad, origen: 'Verificación' }, s.usuario);
      ch.ID_Observacion = o.ID_Observacion;
    }
    updRow_('REVISIONES', rev, ch);
    audit_(s.usuario, 'VERIF_' + dec.toUpperCase().replace(' ', '_'), 'servicio', rev.ID_Expediente, rev.ID_Revision);
    return Object.assign({}, rev, ch);
  });
}
