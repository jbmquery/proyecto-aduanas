/** Torre de control (A4): semáforo de riesgo por reglas, alertas con evidencia de atención e indicadores. */
function params_() {
  if (!params_.c) {
    params_.c = { DIAS_POR_VENCER: 3, DIAS_ETA_PROXIMA: 7, DIAS_VIGENCIA_DOC: 30 };
    readAll_('PARAMETROS').forEach(r => { const n = Number(r.Valor); if (r.Clave && !isNaN(n)) params_.c[r.Clave] = n; });
  }
  return params_.c;
}

/** Devuelve { nivel: Rojo|Amarillo|Verde|Gris|Cerrado, motivos[], faltantes[] }. «Gris» = información no disponible (no se inventan estados). */
function riesgo_(exp, slots, open, hoy) {
  if (stageIdx_(exp.Etapa) === 6) return { nivel: 'Cerrado', motivos: [], faltantes: [] };
  const P = params_(), M = [], id = exp[K_ID];
  const add = (nivel, cod, texto, extra) => M.push({ nivel: nivel, clave: id + '|' + cod + (extra ? '|' + extra : ''), texto: texto });
  const dd = f => (isDate_(f) ? diffDays_(hoy, f) : null);
  slots.forEach(s => {
    const done = ['Conforme', 'No aplica'].indexOf(s.Estado) >= 0, t = '«' + s.Tipo_Documento + '»';
    if (s.Obligatorio === 'Sí' && !done) {
      const d = dd(s.Fecha_Limite);
      if (d !== null && d < 0) add('Rojo', 'DOCVENC', t + ' pendiente: plazo vencido hace ' + (-d) + ' día(s)', s.Tipo_Documento);
      else if (d !== null && d <= P.DIAS_POR_VENCER) add('Amarillo', 'DOCPLAZO', t + ' debe conformarse en ' + d + ' día(s)', s.Tipo_Documento);
    }
    const v = dd(s.Fecha_Vencimiento);
    if (v !== null && s.Estado !== 'No aplica') {
      if (v < 0) add('Rojo', 'VIGVENC', t + ' vencido hace ' + (-v) + ' día(s)', s.Tipo_Documento);
      else if (v <= P.DIAS_VIGENCIA_DOC) add('Amarillo', 'VIGPROX', t + ' vence en ' + v + ' día(s)', s.Tipo_Documento);
    }
  });
  open.forEach(o => {
    const d = dd(o.Fecha_Limite);
    if (d !== null && d < 0) add('Rojo', 'OBSVENC', 'Observación ' + o.ID_Observacion + ' vencida hace ' + (-d) + ' día(s)', o.ID_Observacion);
    else if (d !== null && d <= P.DIAS_POR_VENCER) add('Amarillo', 'OBSPLAZO', 'Observación ' + o.ID_Observacion + ' vence en ' + d + ' día(s)', o.ID_Observacion);
  });
  const lim = dd(exp['Fecha Límite de Atención']);
  if (lim !== null && lim < 0) add('Rojo', 'PLAZOEXP', 'Plazo de atención de la operación vencido hace ' + (-lim) + ' día(s)');
  else if (lim !== null && lim <= P.DIAS_POR_VENCER) add('Amarillo', 'PLAZOEXP', 'Plazo de atención vence en ' + lim + ' día(s)');
  const eta = dd(exp['Fecha de Llegada (ETA)']), ata = exp['ATA (Llegada real)'];
  if (!/^entregado$/i.test(exp[K_EST]) && eta !== null && !ata) {
    if (eta < 0) add('Rojo', 'ETAVENC', 'ETA vencida hace ' + (-eta) + ' día(s) y no hay ATA registrada');
    else if (eta <= P.DIAS_ETA_PROXIMA) add('Amarillo', 'ETAPROX', eta === 0 ? 'Arriba hoy' : 'Arribo en ' + eta + ' día(s)');
  }
  if (!exp.Responsable) add('Amarillo', 'SINRESP', 'Operación sin responsable asignado');
  const faltantes = [];
  if (!isDate_(exp['Fecha de Llegada (ETA)']) && !ata) faltantes.push('ETA');
  if (!exp.Responsable) faltantes.push('Responsable');
  const nivel = M.some(m => m.nivel === 'Rojo') ? 'Rojo' : M.some(m => m.nivel === 'Amarillo') ? 'Amarillo' : (faltantes.indexOf('ETA') >= 0 ? 'Gris' : 'Verde');
  return { nivel: nivel, motivos: M, faltantes: faltantes };
}

function parseTs_(s) { return new Date(String(s).replace(' ', 'T') + '-05:00'); }
function avg_(a) { return a.length ? round2_(a.reduce((x, y) => x + y, 0) / a.length) : null; }
function tiempoPorEtapa_(hitos) {
  const by = {}, acc = {}, now = new Date();
  hitos.filter(h => h.Tipo === 'Etapa' && h.Etapa).forEach(h => (by[h.ID_Expediente] = by[h.ID_Expediente] || []).push(h));
  Object.keys(by).forEach(id => {
    const l = by[id].sort((a, b) => a.Fecha.localeCompare(b.Fecha));
    l.forEach((h, i) => {
      if (i === l.length - 1 && h.Etapa === STAGES[6]) return;
      const t1 = i < l.length - 1 ? parseTs_(l[i + 1].Fecha) : now;
      (acc[h.Etapa] = acc[h.Etapa] || []).push((t1 - parseTs_(h.Fecha)) / 864e5);
    });
  });
  return STAGES.map(e => ({ etapa: e, promedioDias: avg_(acc[e] || []), muestras: (acc[e] || []).length }));
}

function torreStats_() {
  const hoy = todayStr_(), exps = readAll_('SERVICIO_INTEGRAL'), slots = readAll_(CK), obs = readAll_('OBSERVACIONES'), hitos = readAll_('HITOS');
  const docs = readAll_('DOCUMENTOS'), ventas = readAll_('REPORTE_VENTAS'), cal = readAll_('CALENDARIO_LLEGADAS');
  const acks = {};
  readAll_('ALERTAS').forEach(a => (acks[a.Clave] = a));
  const alertas = [], filas = [], porEtapa = {}, cnt = { Rojo: 0, Amarillo: 0, Verde: 0, Gris: 0 };
  let docsPend = 0, activas = 0;
  STAGES.forEach(e => (porEtapa[e] = 0));
  exps.forEach(e => {
    const id = e[K_ID], sl = slots.filter(x => x.ID_Expediente === id), ob = obs.filter(x => x.ID_Expediente === id && isOpenObs_(x));
    const r = riesgo_(e, sl, ob, hoy), etapa = e.Etapa || STAGES[0];
    porEtapa[etapa] = (porEtapa[etapa] || 0) + 1;
    const pend = sl.filter(x => x.Obligatorio === 'Sí' && ['Conforme', 'No aplica'].indexOf(x.Estado) < 0).length;
    if (etapa !== STAGES[6]) {
      activas++; cnt[r.nivel]++; docsPend += pend;
      r.motivos.forEach(m => alertas.push({ clave: m.clave, nivel: m.nivel === 'Rojo' ? 'critico' : 'atencion', tipo: 'Expediente', ref: id + ' · ' + e.Cliente, mensaje: m.texto, expediente: id }));
    }
    filas.push({ id: id, cliente: e.Cliente, via: e['Vía'], etapa: etapa, estado: e.Estado, prioridad: e.Prioridad, responsable: e.Responsable,
      bl: e['Conocimiento de Embarque (HBL/AWB)'], contenedor: e.Contenedor, proveedor: e.Proveedor, dam: e.DAM, eta: e['Fecha de Llegada (ETA)'],
      ata: e['ATA (Llegada real)'], riesgo: r.nivel, faltantes: r.faltantes, obsAbiertas: ob.length, docsPend: pend, actualizado: e['Última Actualización'] || '' });
  });
  hitos.filter(h => h.Tipo === 'CambioETA' && diffDays_(hoy, h.Fecha.slice(0, 10)) >= -3).forEach(h =>
    alertas.push({ clave: 'ETA|' + h.ID_Expediente + '|' + h.Fecha, nivel: 'atencion', tipo: 'Cambio de ETA', ref: h.ID_Expediente, mensaje: h['Descripción'], expediente: h.ID_Expediente }));
  ventas.forEach(v => {
    if (/^s[ií]$/i.test(v['¿Regularizado? Sí / No'])) return;
    const f = v['Fecha Límite de Regularización'];
    if (!isDate_(f)) return;
    const d = diffDays_(hoy, f);
    if (d <= 5) alertas.push({ clave: 'VENTA|' + v['N° de Orden'] + '|REG', nivel: d < 0 ? 'critico' : 'atencion', tipo: 'Regularización',
      ref: v['N° de Orden'] + (v.DAM ? ' · DAM ' + v.DAM : ''), mensaje: d < 0 ? 'Plazo vencido hace ' + (-d) + ' día(s)' : (d === 0 ? 'Vence hoy' : 'Vence en ' + d + ' día(s)') });
  });
  alertas.forEach(a => { const k = acks[a.clave]; a.ack = k ? { estado: k.Estado, por: k.Atendida_Por, fecha: k.Fecha, nota: k.Nota } : null; });
  const rank = { critico: 0, atencion: 1 };
  alertas.sort((a, b) => rank[a.nivel] - rank[b.nivel]);
  const arribos = cal.filter(c => isDate_(c['Fecha de Llegada']) && diffDays_(hoy, c['Fecha de Llegada']) >= 0 && diffDays_(hoy, c['Fecha de Llegada']) <= 14)
    .sort((a, b) => a['Fecha de Llegada'].localeCompare(b['Fecha de Llegada']))
    .map(c => ({ fecha: c['Fecha de Llegada'], cliente: c.Cliente, puerto: c.Puerto, estado: c.Estado, ref: c.Referencia_Operacion }));
  const abiertas = obs.filter(isOpenObs_), resueltas = obs.filter(o => o.Fecha_Resolucion);
  const dias = (a, b) => Math.max(0, (parseTs_(b) - parseTs_(a)) / 864e5);
  return {
    actualizado: nowStr_(), etapas: STAGES,
    kpis: { operacionesActivas: activas, rojos: cnt.Rojo, amarillos: cnt.Amarillo, verdes: cnt.Verde, grises: cnt.Gris, obsAbiertas: abiertas.length,
      docsPendientes: docsPend, arribos14d: arribos.length, clientes: readAll_('CLIENTES').length },
    porEtapa: porEtapa, expedientes: filas, alertas: alertas.slice(0, 60), proximosArribos: arribos,
    indicadores: {
      antiguedadObsDias: avg_(abiertas.map(o => dias(o.Fecha_Creacion, nowStr_()))), resolucionObsDias: avg_(resueltas.map(o => dias(o.Fecha_Creacion, o.Fecha_Resolucion))),
      observacionesTotal: obs.length, versionesAdicionales: docs.filter(d => Number(d.Version) > 1).length, tiempoPorEtapa: tiempoPorEtapa_(hitos)
    }
  };
}

function alertasAtender_(p, s) {
  const clave = String(p.clave || '').slice(0, 200), estado = ['Atendida', 'Cerrada', 'Abierta'].indexOf(p.estado) >= 0 ? p.estado : 'Atendida';
  if (!clave) fail_('Alerta no válida', 'VALIDATION');
  if (estado !== 'Abierta' && String(p.nota || '').trim().length < 3) fail_('Registre una nota de atención (evidencia)', 'VALIDATION');
  return withLock_(() => {
    const ex = readAll_('ALERTAS').find(a => a.Clave === clave);
    const rec = { Clave: clave, Estado: estado, Atendida_Por: s.usuario, Fecha: nowStr_(), Nota: String(p.nota || '').slice(0, 300) };
    if (ex) updRow_('ALERTAS', ex, rec); else appendObj_('ALERTAS', rec);
    audit_(s.usuario, 'ALERTA_' + estado.toUpperCase(), 'alertas', clave, rec.Nota);
    return rec;
  });
}
