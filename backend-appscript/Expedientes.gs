/**
 * Expediente único por operación (A1): flujo por etapas con compuertas, checklist documental
 * configurable por vía, observaciones con ciclo de vida, línea de tiempo y ficha de operación.
 * Regla de oro: el sistema ALERTA y REGISTRA; nunca aprueba ni modifica documentos por su cuenta.
 */
const STAGES = ['Solicitud y recepción', 'Revisión', 'Observaciones y correcciones', 'Conformidad',
  'Preparación de declaración / DAM', 'Seguimiento del despacho', 'Cierre de operación'];
const DOC_STATES = ['Pendiente', 'Recibido', 'Por revisar', 'Observado', 'En subsanación', 'Conforme', 'No aplica'];
const TIPO_DR = 'Hoja Resumen del Documento Resolutivo (DR)';
const TIPO_AVISO = 'Aviso de Llegada';
const K_ID = 'N° de Ítem';
const K_EST = 'Estatus de la Carga (Entregado / No Entregado)';
const CK = 'CHECKLIST_EXPEDIENTE';

/* ---------- utilidades ---------- */
function stageIdx_(name) { const i = STAGES.indexOf(name); return i < 0 ? 0 : i; }
function nowStr_() { return Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd HH:mm:ss'); }
function addDays_(d, n) { const x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); }
function updRow_(name, row, changes) {
  const sh = sheet_(name), h = headersOf_(sh), m = Object.assign({}, row, changes);
  sh.getRange(row._row, 1, 1, h.length).setValues([h.map(c => m[c] !== undefined ? String(m[c]) : '')]);
}
function expGet_(id) {
  const e = readAll_('SERVICIO_INTEGRAL').find(x => x[K_ID] === String(id));
  if (!e) fail_('Expediente no encontrado', 'NOT_FOUND');
  return e;
}
function setExp_(exp, ch) { updRow_('SERVICIO_INTEGRAL', exp, ch); Object.assign(exp, ch); }
function slotsOf_(id) { return readAll_(CK).filter(c => c.ID_Expediente === id); }
function obsOf_(id) { return readAll_('OBSERVACIONES').filter(o => o.ID_Expediente === id); }
function isOpenObs_(o) { return o.Estado === 'Abierta' || o.Estado === 'En subsanación'; }
function hito_(exp, tipo, desc, user, etapa) {
  appendObj_('HITOS', { Fecha: nowStr_(), ID_Expediente: exp, Tipo: tipo, 'Descripción': desc, Etapa: etapa || '', Usuario: user });
}

/* ---------- checklist por vía (plantillas configurables) ---------- */
function expSyncChecklist_(id, user) {
  const exp = expGet_(id), via = exp['Vía'] || 'Marítima';
  const plant = readAll_('PLANTILLAS_DOC');
  let rows = plant.filter(t => t['Vía'] === via);
  if (!rows.length) rows = plant.filter(t => t['Vía'] === 'Todas');
  const have = slotsOf_(id), permiso = /^s[ií]$/i.test(exp['Requiere permiso (Sí/No)']);
  const base = exp['Fecha de Recepción'] || todayStr_();
  rows.forEach(t => {
    const ex = have.find(h => h.Tipo_Documento === t.Tipo_Documento), cond = t['Condición'];
    if (!ex) {
      const oblig = cond === 'SIEMPRE' || (cond === 'PERMISO' && permiso), plazo = Number(t['Plazo_Días']) || 0;
      appendObj_(CK, { ID_Expediente: id, Tipo_Documento: t.Tipo_Documento, 'Condición': cond, Obligatorio: oblig ? 'Sí' : 'No', Etapa: t.Etapa,
        Responsable: exp.Responsable || '', Estado: (cond === 'PERMISO' && !permiso) ? 'No aplica' : 'Pendiente',
        Fecha_Limite: plazo ? addDays_(base, plazo) : '', Fecha_Vencimiento: '', 'Versión_Vigente': '', 'Observación': '',
        Actualizado_Por: user || '', 'Fecha_Actualización': nowStr_() });
    } else if (cond === 'PERMISO') { // sincroniza si cambió «Requiere permiso»
      const want = permiso ? 'Sí' : 'No', ch = {};
      if (ex.Obligatorio !== want) ch.Obligatorio = want;
      if (!permiso && ex.Estado === 'Pendiente') ch.Estado = 'No aplica';
      if (permiso && ex.Estado === 'No aplica') ch.Estado = 'Pendiente';
      if (Object.keys(ch).length) updRow_(CK, ex, ch);
    }
  });
}

/* ---------- compuertas de etapa y estado general (A1) ---------- */
function faltantes_(slots, maxIdx) {
  return slots.filter(s => s.Obligatorio === 'Sí' && stageIdx_(s.Etapa) <= maxIdx && ['Conforme', 'No aplica'].indexOf(s.Estado) < 0).map(s => s.Tipo_Documento);
}
/** '' si puede pasar de la etapa c a la siguiente; si no, el motivo. */
function gateMsg_(exp, slots, open, c) {
  const falt = m => { const f = faltantes_(slots, m); return f.length ? 'Documentos obligatorios sin conformidad: ' + f.join(', ') : ''; };
  if (c === 0) {
    if (!exp.Responsable) return 'Asigne un responsable de la operación';
    return slots.some(s => ['Pendiente', 'No aplica'].indexOf(s.Estado) < 0) ? '' : 'Registre al menos un documento recibido';
  }
  if (c === 1) return open.length ? '' : falt(2);
  if (c === 2) return open.length ? 'Hay ' + open.length + ' observación(es) sin subsanar' : falt(2);
  if (c === 3) return falt(3);
  if (c === 4) return !exp.DAM ? 'Registre el N° de DAM numerada' : falt(4);
  if (c === 5) {
    if (!/^entregado$/i.test(exp[K_EST])) return 'Registre el estatus de la carga como «Entregado»';
    return open.length ? 'Hay observaciones sin cerrar' : falt(5);
  }
  return 'La operación ya está cerrada';
}
function expRecalc_(id) {
  const exp = expGet_(id), c = stageIdx_(exp.Etapa), slots = slotsOf_(id), open = obsOf_(id).filter(isOpenObs_);
  let est;
  if (c === 6) est = 'Cerrado';
  else if (open.some(o => o.Estado === 'Abierta')) est = 'Observado';
  else if (open.length) est = 'En subsanación';
  else if (c === 0) est = 'Recibido';
  else if (c <= 2) est = 'Por revisar';
  else if (c === 3) est = 'Conforme';
  else est = gateMsg_(exp, slots, open, c) === '' ? 'Listo para siguiente etapa' : 'Conforme';
  setExp_(exp, { Estado: est, 'Última Actualización': nowStr_() });
  return est;
}

function expAvanzar_(p, s) {
  return withLock_(() => {
    const id = String(p.id || ''), exp = expGet_(id), c = stageIdx_(exp.Etapa);
    if (c >= 6) fail_('La operación ya está cerrada', 'GATE');
    const slots = slotsOf_(id), open = obsOf_(id).filter(isOpenObs_), msg = gateMsg_(exp, slots, open, c);
    if (msg) fail_(msg, 'GATE');
    let n = c + 1;
    if (c === 1 && !open.length) n = 3; // sin observaciones se omite «Observaciones y correcciones»
    const ch = { Etapa: STAGES[n] };
    if (n === 6) ch['Fecha de Cierre'] = todayStr_();
    setExp_(exp, ch);
    hito_(id, 'Etapa', 'Avanza a «' + STAGES[n] + '»' + (p.nota ? ' — ' + p.nota : ''), s.usuario, STAGES[n]);
    audit_(s.usuario, 'AVANZAR_ETAPA', 'servicio', id, STAGES[c] + ' → ' + STAGES[n]);
    expRecalc_(id);
    return { etapa: STAGES[n] };
  });
}
function expRetroceder_(p, s) {
  return withLock_(() => {
    const id = String(p.id || ''), exp = expGet_(id), c = stageIdx_(exp.Etapa), motivo = String(p.motivo || '').trim();
    if (c === 0) fail_('Ya está en la primera etapa', 'GATE');
    if (motivo.length < 5) fail_('Indique el motivo del retroceso (mín. 5 caracteres)', 'VALIDATION');
    if (c === 6 && s.rol !== 'ADMIN') fail_('Solo el administrador puede reabrir una operación cerrada', 'FORBIDDEN');
    let t = p.destino !== undefined && p.destino !== null && p.destino !== '' ? Number(p.destino) : c - 1;
    if (!(t >= 0 && t < c)) t = c - 1;
    const ch = { Etapa: STAGES[t] };
    if (c === 6) ch['Fecha de Cierre'] = '';
    setExp_(exp, ch);
    hito_(id, 'Etapa', 'Retrocede a «' + STAGES[t] + '». Motivo: ' + motivo, s.usuario, STAGES[t]);
    audit_(s.usuario, 'RETROCEDER_ETAPA', 'servicio', id, STAGES[c] + ' → ' + STAGES[t] + ' | ' + motivo);
    expRecalc_(id);
    return { etapa: STAGES[t] };
  });
}

/* ---------- estado por documento ---------- */
function expDocEstado_(p, s) {
  return withLock_(() => {
    const id = String(p.id || ''), tipo = String(p.tipo || ''), estado = String(p.estado || '');
    if (DOC_STATES.indexOf(estado) < 0) fail_('Estado inválido', 'VALIDATION');
    expGet_(id);
    const slot = slotsOf_(id).find(x => x.Tipo_Documento === tipo);
    if (!slot) fail_('El documento no forma parte del expediente', 'NOT_FOUND');
    const igual = slot.Estado === estado; // misma situación: solo se editan responsable/plazos
    if (!igual) {
      if (estado === 'Observado') fail_('Para observar un documento use «Observar» y registre el motivo', 'VALIDATION');
      if (estado === 'Conforme' && !slot['Versión_Vigente'] && !/^(Recibido|Por revisar|En subsanación)$/.test(slot.Estado)) fail_('No hay documento cargado para dar conformidad', 'VALIDATION');
      if (estado === 'No aplica' && slot['Condición'] === 'SIEMPRE') fail_('Es un documento obligatorio: no puede marcarse «No aplica»', 'VALIDATION');
      if (estado === 'Pendiente' && slot['Versión_Vigente']) fail_('Ya tiene versiones cargadas', 'VALIDATION');
    }
    const ch = { Estado: estado, Actualizado_Por: s.usuario, 'Fecha_Actualización': nowStr_() };
    ['Responsable', 'Fecha_Limite', 'Fecha_Vencimiento', 'Observación'].forEach(k => {
      const v = p[k === 'Observación' ? 'observacion' : k.toLowerCase().replace('fecha_', 'fecha')];
      if (v !== undefined) ch[k] = String(v).trim().slice(0, 300);
    });
    ['Fecha_Limite', 'Fecha_Vencimiento'].forEach(k => { if (ch[k] && !isDate_(ch[k])) fail_('Fecha inválida en ' + k, 'VALIDATION'); });
    updRow_(CK, slot, ch);
    if (estado === 'Conforme' && !igual) { // cierra las observaciones vigentes de ese documento
      obsOf_(id).filter(o => o.Tipo_Documento === tipo && isOpenObs_(o)).forEach(o => updRow_('OBSERVACIONES', o, { Estado: 'Subsanada', Resuelta_Por: s.usuario, Fecha_Resolucion: nowStr_() }));
    }
    hito_(id, 'Documento', igual ? '«' + tipo + '»: datos actualizados (responsable/plazos)' : '«' + tipo + '»: ' + slot.Estado + ' → ' + estado, s.usuario);
    audit_(s.usuario, 'ESTADO_DOC', 'servicio', id, tipo + ' → ' + estado);
    expRecalc_(id);
    return { estado: estado };
  });
}

/* ---------- observaciones (formato unificado) ---------- */
function obsCrearInterno_(exp, d, user) {
  const id = exp[K_ID], all = readAll_('OBSERVACIONES');
  const o = { ID_Observacion: nextId_(all, 'ID_Observacion', 'OBS'), ID_Expediente: id, Tipo_Documento: d.tipo || '', Campo: d.campo || '',
    Motivo: String(d.motivo).slice(0, 200), Detalle: String(d.detalle).slice(0, 1000), Propuesta_Correccion: String(d.propuesta || '').slice(0, 500),
    Destinatario: d.destinatario || 'Cliente', Severidad: d.severidad || 'Media', Estado: 'Abierta', Origen: d.origen || 'Revisión',
    Fecha_Limite: d.fechaLimite || '', Creada_Por: user, Fecha_Creacion: nowStr_(), Resuelta_Por: '', Fecha_Resolucion: '' };
  if (o.Fecha_Limite && !isDate_(o.Fecha_Limite)) fail_('Fecha límite inválida', 'VALIDATION');
  appendObj_('OBSERVACIONES', o);
  const slot = d.tipo ? slotsOf_(id).find(x => x.Tipo_Documento === d.tipo) : null;
  if (slot) updRow_(CK, slot, { Estado: 'Observado', Actualizado_Por: user, 'Fecha_Actualización': nowStr_() });
  if ([1, 3, 4].indexOf(stageIdx_(exp.Etapa)) >= 0) {
    setExp_(exp, { Etapa: STAGES[2] });
    hito_(id, 'Etapa', 'Retorna a «' + STAGES[2] + '» por la observación ' + o.ID_Observacion, user, STAGES[2]);
  }
  hito_(id, 'Observación', o.ID_Observacion + ': ' + o.Motivo + (d.tipo ? ' (' + d.tipo + ')' : ''), user);
  audit_(user, 'OBSERVAR', 'servicio', id, o.ID_Observacion);
  expRecalc_(id);
  return o;
}
function obsCrear_(p, s) {
  if (!String(p.motivo || '').trim() || !String(p.detalle || '').trim()) fail_('Indique el motivo y el detalle de la observación', 'VALIDATION');
  return withLock_(() => obsCrearInterno_(expGet_(String(p.id || '')), p, s.usuario));
}
function obsActualizar_(p, s) {
  return withLock_(() => {
    const o = readAll_('OBSERVACIONES').find(x => x.ID_Observacion === p.id);
    if (!o) fail_('Observación no encontrada', 'NOT_FOUND');
    const map = { subsanacion: 'En subsanación', subsanada: 'Subsanada', descartar: 'Descartada', reabrir: 'Abierta' }, est = map[p.accion];
    if (!est) fail_('Acción inválida', 'VALIDATION');
    if (est === 'Descartada' && String(p.nota || '').trim().length < 5) fail_('Indique el motivo (mín. 5 caracteres)', 'VALIDATION');
    const fin = est === 'Subsanada' || est === 'Descartada';
    updRow_('OBSERVACIONES', o, { Estado: est, Resuelta_Por: fin ? s.usuario : '', Fecha_Resolucion: fin ? nowStr_() : '' });
    if (o.Tipo_Documento) {
      const slot = slotsOf_(o.ID_Expediente).find(x => x.Tipo_Documento === o.Tipo_Documento);
      if (slot) {
        const rest = obsOf_(o.ID_Expediente).filter(x => x.Tipo_Documento === o.Tipo_Documento && isOpenObs_(x));
        let ns = null;
        if (est === 'En subsanación') ns = 'En subsanación';
        else if (est === 'Abierta') ns = 'Observado';
        else if (!rest.length && /^(Observado|En subsanación)$/.test(slot.Estado)) ns = 'Por revisar';
        if (ns) updRow_(CK, slot, { Estado: ns, Actualizado_Por: s.usuario, 'Fecha_Actualización': nowStr_() });
      }
    }
    hito_(o.ID_Expediente, 'Observación', o.ID_Observacion + ' → ' + est + (p.nota ? ': ' + p.nota : ''), s.usuario);
    audit_(s.usuario, 'OBS_' + est.toUpperCase(), 'servicio', o.ID_Expediente, o.ID_Observacion);
    expRecalc_(o.ID_Expediente);
    return { estado: est };
  });
}
function expComentar_(p, s) {
  const t = String(p.texto || '').trim();
  if (t.length < 2) fail_('Escriba un comentario', 'VALIDATION');
  return withLock_(() => { expGet_(String(p.id)); hito_(String(p.id), 'Comentario', t.slice(0, 500), s.usuario); return { ok: true }; });
}

/* ---------- permisos / Documento Resolutivo ---------- */
function permisoSync_(perm, user) {
  const id = perm.ID_Expediente;
  if (!id) return;
  const slot = slotsOf_(id).find(c => c.Tipo_Documento === TIPO_DR);
  if (slot) {
    const ch = {};
    if (perm['Fecha de Vencimiento']) ch.Fecha_Vencimiento = perm['Fecha de Vencimiento'];
    if (slot.Estado === 'Pendiente') ch.Estado = 'Recibido';
    if (Object.keys(ch).length) updRow_(CK, slot, ch);
  }
  hito_(id, 'Permiso', 'DR ' + perm['N° de DR'] + ' (' + (perm.Entidad || 's/entidad') + ') registrado', user);
  expRecalc_(id);
}

/* ---------- ficha de operación ---------- */
function expFicha_(p) {
  const id = String(p.id || ''), exp = expGet_(id), slots = slotsOf_(id), ob = obsOf_(id), open = ob.filter(isOpenObs_), c = stageIdx_(exp.Etapa);
  return {
    expediente: strip_([exp])[0], etapas: STAGES, etapaIdx: c, gate: c < 6 ? gateMsg_(exp, slots, open, c) : '',
    riesgo: riesgo_(exp, slots, open, todayStr_()), checklist: strip_(slots),
    documentos: strip_(readAll_('DOCUMENTOS').filter(d => d.ID_Expediente === id)).reverse(),
    observaciones: strip_(ob).reverse(), permisos: strip_(readAll_('PERMISOS').filter(x => x.ID_Expediente === id)),
    hitos: strip_(readAll_('HITOS').filter(h => h.ID_Expediente === id)).reverse(),
    revisiones: strip_(readAll_('REVISIONES').filter(r => r.ID_Expediente === id)).reverse()
  };
}
