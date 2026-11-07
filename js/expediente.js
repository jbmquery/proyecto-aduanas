/** Ficha de operación: expediente único con flujo por etapas, checklist documental, observaciones, verificación, permisos y línea de tiempo. */
const Exp = (() => {
  const esc = UI.esc;
  const ND = '<span class="text-slate-400">información no disponible</span>';
  const val = v => (v ? esc(v) : ND);
  const DOT = { Rojo: 'bg-red-500', Amarillo: 'bg-amber-400', Verde: 'bg-emerald-500', Gris: 'bg-slate-400', Cerrado: 'bg-slate-300' };
  const RTXT = { Rojo: 'Crítico', Amarillo: 'Por vencer', Verde: 'Dentro de plazo', Gris: 'Info. no disponible', Cerrado: 'Cerrado' };
  const riskBadge = n => `<span class="inline-flex items-center gap-1 text-xs font-medium"><span class="dot ${DOT[n] || ''}"></span>${esc(RTXT[n] || n)}</span>`;
  const MOTIVOS = ['Dato faltante', 'Dato inconsistente entre documentos', 'Documento ilegible', 'Documento incompleto', 'Documento vencido', 'Formato no conforme', 'Otro'];
  const ICON = { Etapa: '🔀', Documento: '📄', 'Observación': '🚩', 'Verificación': '🔎', Permiso: '🛂', Comentario: '💬', Cambio: '✏️', CambioETA: '🕒' };
  const ESTADOS_REV = ['Recibido', 'Por revisar', 'En subsanación'];

  async function open(id, opts = {}) {
    const m = UI.modal({ title: 'Expediente ' + id, size: 'max-w-5xl', body: `<div data-root>${UI.skeleton(4)}</div>`, onClose: opts.onChange });
    const root = m.body.querySelector('[data-root]');
    let F = null, tab = opts.tab || 'resumen', usuarios = null;
    const canW = Auth.can('write');

    async function load() {
      try { F = await Api.call('exp.ficha', { id }); draw(); }
      catch (e) { root.innerHTML = `<p class="empty text-red-600">${esc(e.message)}</p>`; }
    }
    const act = async (fn, okMsg) => { try { await fn(); if (okMsg) UI.toast(okMsg, 'ok'); await load(); } catch (e) { UI.toast(e.message, 'err'); } };

    function header() {
      const e = F.expediente, c = F.etapaIdx;
      return `<div class="flex flex-wrap items-start justify-between gap-3">
        <div class="min-w-0"><div class="truncate text-lg font-semibold">${esc(e.Cliente)}</div>
          <div class="text-xs text-slate-500">${esc(e['N° de Ítem'])} · ${esc(e['Vía'] || '—')} · BL/AWB ${val(e['Conocimiento de Embarque (HBL/AWB)'])}</div>
          <div class="mt-1 flex flex-wrap items-center gap-2">${UI.badge(e.Etapa)} ${UI.badge(e.Estado)} ${riskBadge(F.riesgo.nivel)} ${UI.prioBadge(e.Prioridad)}</div></div>
        <div class="flex flex-wrap gap-2">${canW && c < 6 ? '<button type="button" class="btn-primary" data-adv>Avanzar etapa ▶</button>' : ''}
          ${canW && c > 0 ? '<button type="button" class="btn-secondary" data-ret>◀ Retroceder</button>' : ''}
          ${opts.onEdit && canW ? '<button type="button" class="btn-secondary" data-edit>✏️ Editar datos</button>' : ''}
          <button type="button" class="btn-secondary" data-exp>🖨 Exportar expediente</button></div></div>
        <div class="mt-3"><div class="stepper" role="list" aria-label="Etapas">${F.etapas.map((n, i) => `<div class="step ${i < c ? 'done' : i === c ? 'cur' : ''}" role="listitem" title="${esc(n)}"><i></i><span>${esc(n)}</span></div>`).join('')}</div>
          <div class="mt-1 text-xs font-medium text-slate-600 md:hidden">Etapa ${c + 1}/7 · ${esc(F.etapas[c])}</div></div>
        ${c < 6 ? `<div class="mt-2 rounded-lg px-3 py-2 text-xs ${F.gate ? 'bg-amber-50 text-amber-900' : 'bg-emerald-50 text-emerald-800'}">${F.gate ? '⛔ Para avanzar: ' + esc(F.gate) : '✅ Cumple las condiciones para pasar a la siguiente etapa.'}</div>` : '<div class="mt-2 rounded-lg bg-slate-100 px-3 py-2 text-xs text-slate-600">Operación cerrada el ' + esc(e['Fecha de Cierre'] || '') + '.</div>'}`;
    }

    function tabs() {
      const nObs = F.observaciones.filter(o => o.Estado === 'Abierta' || o.Estado === 'En subsanación').length;
      const pend = F.checklist.filter(s => s.Obligatorio === 'Sí' && !['Conforme', 'No aplica'].includes(s.Estado)).length;
      const T = [['resumen', 'Resumen'], ['docs', `Documentos${pend ? ' (' + pend + ' pend.)' : ''}`], ['obs', `Observaciones${nObs ? ' (' + nObs + ')' : ''}`], ['verif', 'Verificación'],
        ['permisos', `Permisos / DR (${F.permisos.length})`], ['linea', 'Línea de tiempo']];
      return `<div class="tabs mt-4" role="tablist">${T.map(([k, l]) => `<button type="button" role="tab" aria-selected="${k === tab}" class="tab ${k === tab ? 'on' : ''}" data-tab="${k}">${l}</button>`).join('')}</div>`;
    }

    /* ---------- pestañas ---------- */
    function tResumen() {
      const e = F.expediente, f = (l, v) => `<div><div class="text-xs text-slate-500">${l}</div><div class="text-sm">${val(v)}</div></div>`;
      return `<div class="grid grid-cols-2 gap-3 md:grid-cols-4">
        ${f('Proveedor', e.Proveedor)}${f('Régimen', e['Régimen'])}${f('Requiere permiso', e['Requiere permiso (Sí/No)'])}${f('Responsable', e.Responsable)}
        ${f('Contenedor', e.Contenedor)}${f('HBL / AWB', e['Conocimiento de Embarque (HBL/AWB)'])}${f('MBL', e.MBL)}${f('Nave', e['Nombre de la Nave'])}
        ${f('Naviera', e.Naviera)}${f('Puerto de embarque', e['Puerto de embarque'])}${f('Origen', e.Origen)}${f('Almacén de destino', e['Almacén de destino'])}
        ${f('ETD (zarpe)', e['Fecha de Zarpe (ETD)'])}${f('ETA (llegada prevista)', e['Fecha de Llegada (ETA)'])}${f('ATA (llegada real)', e['ATA (Llegada real)'])}${f('DAM', e.DAM)}
        ${f('Peso bruto (kg)', e['Peso Bruto'])}${f('Volumen (CBM)', e.CBM)}${f('Bultos', e.Bultos)}${f('Estatus de la carga', e['Estatus de la Carga (Entregado / No Entregado)'])}
        ${f('Fecha de recepción', e['Fecha de Recepción'])}${f('Plazo de atención', e['Fecha Límite de Atención'])}${f('Última actualización', e['Última Actualización'])}
        <div><div class="text-xs text-slate-500">Carpeta en Drive</div><div class="text-sm">${e['Referencia (Google Drive URL/ID)'] ? `<a class="text-blue-700 underline" target="_blank" rel="noopener" href="${esc(UI.safeUrl(e['Referencia (Google Drive URL/ID)']))}">Abrir carpeta</a>` : ND}</div></div></div>
        <h4 class="mb-2 mt-5 text-sm font-semibold">Semáforo de riesgo ${riskBadge(F.riesgo.nivel)}</h4>
        ${F.riesgo.motivos.length ? `<ul class="space-y-1 text-sm">${F.riesgo.motivos.map(x => `<li class="rounded-lg px-3 py-1.5 ${x.nivel === 'Rojo' ? 'bg-red-50 text-red-800' : 'bg-amber-50 text-amber-900'}">${x.nivel === 'Rojo' ? '🔴' : '🟡'} ${esc(x.texto)}</li>`).join('')}</ul>`
          : '<p class="text-sm text-slate-500">Sin alertas por reglas.</p>'}
        ${F.riesgo.faltantes && F.riesgo.faltantes.length ? `<p class="mt-2 text-xs text-slate-500">Datos no disponibles: ${F.riesgo.faltantes.map(esc).join(', ')} (no se muestran estados supuestos).</p>` : ''}`;
    }

    function tDocs() {
      const done = F.checklist.filter(s => s.Obligatorio === 'Sí' && ['Conforme', 'No aplica'].includes(s.Estado)).length, tot = F.checklist.filter(s => s.Obligatorio === 'Sí').length;
      return `<div class="mb-3 flex flex-wrap items-center justify-between gap-2"><p class="text-sm text-slate-600"><b>${done}/${tot}</b> documentos obligatorios en conformidad · Checklist según vía <b>${esc(F.expediente['Vía'])}</b></p>
        ${canW ? '<button type="button" class="btn-secondary" data-otro>+ Otro sustento</button>' : ''}</div>
        <div class="space-y-2">${F.checklist.map((s, i) => {
          const vig = F.documentos.find(d => d.Tipo_Documento === s.Tipo_Documento && d.Vigente === 'Sí'), nv = F.documentos.filter(d => d.Tipo_Documento === s.Tipo_Documento).length;
          const st = s.Estado, w = canW && st !== 'No aplica';
          const B = [];
          if (w) B.push(`<button type="button" class="icon-btn" data-a="up" data-i="${i}">⬆ ${nv ? 'Nueva versión' : 'Cargar'}</button>`);
          if (vig) B.push(`<button type="button" class="icon-btn" data-a="view" data-i="${i}">👁 Ver</button>`);
          if (nv > 1) B.push(`<button type="button" class="icon-btn" data-a="ver" data-i="${i}">🕘 ${nv} versiones</button>`);
          if (canW && ESTADOS_REV.includes(st)) B.push(`<button type="button" class="icon-btn" data-a="ok" data-i="${i}">✅ Conforme</button>`);
          if (canW && [...ESTADOS_REV, 'Conforme'].includes(st)) B.push(`<button type="button" class="icon-btn" data-a="obs" data-i="${i}">🚩 Observar</button>`);
          if (canW && st === 'Pendiente' && s['Condición'] !== 'SIEMPRE') B.push(`<button type="button" class="icon-btn" data-a="na" data-i="${i}">➖ No aplica</button>`);
          if (canW && st === 'No aplica' && s['Condición'] !== 'SIEMPRE') B.push(`<button type="button" class="icon-btn" data-a="pend" data-i="${i}">↩ Reactivar</button>`);
          if (canW && st !== 'No aplica') B.push(`<button type="button" class="icon-btn" data-a="meta" data-i="${i}">✏️ Plazos</button>`);
          if (canW && s.Tipo_Documento === 'Aviso de Llegada') B.push(`<button type="button" class="icon-btn" data-a="aviso" data-i="${i}">🖨 Generar aviso</button>`);
          if (s.Tipo_Documento.indexOf('Documento Resolutivo') >= 0) B.push(`<button type="button" class="icon-btn" data-a="dr" data-i="${i}">🛂 Datos del DR</button>`);
          return `<div class="card ${st === 'No aplica' ? 'opacity-60' : ''}"><div class="flex flex-wrap items-start justify-between gap-2">
            <div class="min-w-0"><div class="font-medium">${esc(s.Tipo_Documento)}</div><div class="mt-0.5 flex flex-wrap items-center gap-1.5">${UI.badge(st)}
              ${s.Obligatorio === 'Sí' ? UI.pill('obligatorio', 'bad') : UI.pill('cuando corresponda', 'mute')}${nv ? UI.pill('v' + s['Versión_Vigente'], 'info') : ''}</div></div>
            <div class="text-right text-xs text-slate-500"><div>👤 ${s.Responsable ? esc(s.Responsable) : ND}</div>${s.Fecha_Limite ? `<div>⏱ límite ${esc(s.Fecha_Limite)}</div>` : ''}${s.Fecha_Vencimiento ? `<div>⌛ vence ${esc(s.Fecha_Vencimiento)}</div>` : ''}</div></div>
            ${s['Observación'] ? `<p class="mt-1 text-xs text-slate-500">📝 ${esc(s['Observación'])}</p>` : ''}
            ${B.length ? `<div class="mt-2 flex flex-wrap gap-2">${B.join('')}</div>` : ''}</div>`; }).join('')}</div>`;
    }

    function obsCard(o) {
      const open = o.Estado === 'Abierta', sub = o.Estado === 'En subsanación', B = [];
      if (canW) {
        if (open) B.push(['subsanacion', '🔧 En subsanación']);
        if (open || sub) B.push(['subsanada', '✅ Subsanada']);
        if (open || sub) B.push(['descartar', '🚫 Descartar']);
        if (!open && !sub) B.push(['reabrir', '↩ Reabrir']); else if (sub) B.push(['reabrir', '↩ Reabrir']);
      }
      return `<div class="card border-l-4 ${open ? 'border-l-red-500' : sub ? 'border-l-amber-400' : 'border-l-emerald-400'}">
        <div class="flex flex-wrap items-center justify-between gap-2"><div class="flex flex-wrap items-center gap-1.5"><b class="text-sm">${esc(o.ID_Observacion)}</b>${UI.badge(o.Estado)}${UI.sevBadge(o.Severidad)}${UI.pill(o.Origen, 'mute')}</div>
          <span class="text-xs text-slate-500">→ ${esc(o.Destinatario)}</span></div>
        <div class="mt-1 text-sm"><b>${esc(o.Motivo)}</b>${o.Tipo_Documento ? ' · ' + esc(o.Tipo_Documento) : ''}${o.Campo ? ' · campo «' + esc(o.Campo) + '»' : ''}</div>
        <div class="text-sm text-slate-700">${esc(o.Detalle)}</div>${o.Propuesta_Correccion ? `<div class="mt-1 text-xs text-emerald-800">💡 ${esc(o.Propuesta_Correccion)}</div>` : ''}
        <div class="mt-1 text-xs text-slate-500">Creada ${esc(o.Fecha_Creacion)} por ${esc(o.Creada_Por)}${o.Fecha_Limite ? ' · límite ' + esc(o.Fecha_Limite) : ''}${o.Fecha_Resolucion ? ' · cerrada ' + esc(o.Fecha_Resolucion) + ' por ' + esc(o.Resuelta_Por) : ''}</div>
        ${B.length ? `<div class="mt-2 flex flex-wrap gap-2">${B.map(([a, l]) => `<button type="button" class="icon-btn" data-o="${a}" data-id="${esc(o.ID_Observacion)}">${l}</button>`).join('')}</div>` : ''}</div>`;
    }
    function tObs() {
      const abiertas = F.observaciones.filter(o => o.Estado === 'Abierta' || o.Estado === 'En subsanación').length;
      return `<div class="mb-3 flex flex-wrap items-center justify-between gap-2"><p class="text-sm text-slate-600"><b>${abiertas}</b> observación(es) vigente(s) de ${F.observaciones.length}</p>
        <div class="flex gap-2">${canW ? '<button type="button" class="btn-primary" data-nobs>+ Nueva observación</button>' : ''}<button type="button" class="btn-secondary" data-notif ${abiertas ? '' : 'disabled'}>🖨 Notificación</button></div></div>
        ${F.observaciones.length ? `<div class="space-y-2">${F.observaciones.map(obsCard).join('')}</div>` : '<p class="empty">Sin observaciones registradas.</p>'}`;
    }

    function tLinea() {
      return `${canW ? `<div class="mb-3 flex gap-2"><input class="inp" data-com placeholder="Agregar comentario o hito manual…" maxlength="500"><button type="button" class="btn-primary" data-addcom>Agregar</button></div>` : ''}
        ${F.hitos.length ? `<ol class="space-y-2 border-l-2 border-slate-200 pl-4">${F.hitos.map(h => `<li class="relative"><span class="absolute -left-[1.45rem] top-0.5 text-sm">${ICON[h.Tipo] || '•'}</span>
          <div class="text-sm">${esc(h['Descripción'])}</div><div class="text-xs text-slate-500">${esc(h.Fecha)} · ${esc(h.Usuario)} · ${esc(h.Tipo)}</div></li>`).join('')}</ol>` : '<p class="empty">Sin hitos.</p>'}`;
    }

    /* ---------- dibujo y eventos ---------- */
    function draw() {
      root.innerHTML = header() + tabs() + `<div class="pt-4" data-pane></div>`;
      const pane = root.querySelector('[data-pane]');
      if (tab === 'resumen') pane.innerHTML = tResumen();
      else if (tab === 'docs') pane.innerHTML = tDocs();
      else if (tab === 'obs') pane.innerHTML = tObs();
      else if (tab === 'linea') pane.innerHTML = tLinea();
      else if (tab === 'verif') Verif.mount(pane, id, { onChange: () => Api.call('exp.ficha', { id }).then(f => { F = f; }) });
      else if (tab === 'permisos') mountPermisos(pane);
      bind(pane);
    }
    function bind(pane) {
      root.querySelectorAll('[data-tab]').forEach(b => (b.onclick = () => { tab = b.dataset.tab; load(); }));
      const q = s => root.querySelector(s);
      if (q('[data-adv]')) q('[data-adv]').onclick = () => act(() => Api.call('exp.avanzar', { id }), 'Etapa actualizada');
      if (q('[data-ret]')) q('[data-ret]').onclick = async () => { const motivo = await UI.prompt({ title: 'Retroceder etapa', label: 'Motivo del retroceso (queda en la línea de tiempo)', min: 5, confirmText: 'Retroceder' }); if (motivo) act(() => Api.call('exp.retroceder', { id, motivo }), 'Etapa revertida'); };
      if (q('[data-edit]')) q('[data-edit]').onclick = () => { opts.onEdit(F.expediente); m.close(); };
      if (q('[data-exp]')) q('[data-exp]').onclick = exportar;
      pane.querySelectorAll('[data-a]').forEach(b => (b.onclick = () => docAction(b.dataset.a, F.checklist[+b.dataset.i])));
      if (pane.querySelector('[data-otro]')) pane.querySelector('[data-otro]').onclick = () => Docs.uploadDialog({ expediente: id, tipo: 'Otros sustentos', onDone: load });
      pane.querySelectorAll('[data-o]').forEach(b => (b.onclick = async () => {
        let nota = '';
        if (b.dataset.o === 'descartar') { nota = await UI.prompt({ title: 'Descartar observación', label: 'Motivo (queda registrado)', min: 5, confirmText: 'Descartar' }); if (!nota) return; }
        act(() => Api.call('obs.actualizar', { id: b.dataset.id, accion: b.dataset.o, nota }), 'Observación actualizada');
      }));
      if (pane.querySelector('[data-nobs]')) pane.querySelector('[data-nobs]').onclick = () => obsForm('');
      if (pane.querySelector('[data-notif]')) pane.querySelector('[data-notif]').onclick = notificacion;
      if (pane.querySelector('[data-addcom]')) pane.querySelector('[data-addcom]').onclick = () => { const i = pane.querySelector('[data-com]'); if (i.value.trim()) act(() => Api.call('exp.comentar', { id, texto: i.value }), 'Comentario agregado'); };
    }

    async function docAction(a, s) {
      const t = s.Tipo_Documento, vig = F.documentos.find(d => d.Tipo_Documento === t && d.Vigente === 'Sí');
      if (a === 'up') Docs.uploadDialog({ expediente: id, tipo: t, onDone: load });
      else if (a === 'view') Docs.preview(vig);
      else if (a === 'ver') Docs.versiones(t, F.documentos);
      else if (a === 'ok') act(() => Api.call('exp.docEstado', { id, tipo: t, estado: 'Conforme' }), 'Documento conforme');
      else if (a === 'obs') obsForm(t);
      else if (a === 'na') act(() => Api.call('exp.docEstado', { id, tipo: t, estado: 'No aplica' }), 'Marcado «No aplica»');
      else if (a === 'pend') act(() => Api.call('exp.docEstado', { id, tipo: t, estado: 'Pendiente' }), 'Documento reactivado');
      else if (a === 'meta') metaForm(s);
      else if (a === 'aviso') { const cli = (await Api.list('clientes').catch(() => [])).find(c => c['Nombre / Empresa'] === F.expediente.Cliente); Docs.generarAviso({ exp: F.expediente, cliente: cli, onDone: load }); }
      else if (a === 'dr') { tab = 'permisos'; draw(); }
    }

    async function metaForm(s) {
      if (!usuarios) usuarios = await Api.list('usuarios').catch(() => []);
      const mm = UI.modal({ title: 'Responsable y plazos · ' + s.Tipo_Documento, size: 'max-w-md',
        body: `<div class="space-y-3"><div><label class="lbl">Responsable</label><select class="inp" data-r><option value="">— Sin asignar —</option>${usuarios.map(u => `<option ${u.Usuario === s.Responsable ? 'selected' : ''} value="${esc(u.Usuario)}">${esc(u.Usuario)} · ${esc(u.Rol)}</option>`).join('')}</select></div>
          <div><label class="lbl">Fecha límite de conformidad</label><input type="date" class="inp" data-l value="${esc(s.Fecha_Limite)}"></div>
          <div><label class="lbl">Fecha de vencimiento del documento (permisos, pólizas…)</label><input type="date" class="inp" data-v value="${esc(s.Fecha_Vencimiento)}"></div>
          <div><label class="lbl">Nota</label><input class="inp" data-n maxlength="300" value="${esc(s['Observación'])}"></div></div>`,
        footer: '<button type="button" data-close class="btn-secondary">Cancelar</button><button type="button" data-ok class="btn-primary">Guardar</button>' });
      mm.footer.querySelector('[data-close]').onclick = mm.close;
      mm.footer.querySelector('[data-ok]').onclick = () => { const b = mm.body; mm.close();
        act(() => Api.call('exp.docEstado', { id, tipo: s.Tipo_Documento, estado: s.Estado, responsable: b.querySelector('[data-r]').value, fechalimite: b.querySelector('[data-l]').value,
          fechavencimiento: b.querySelector('[data-v]').value, observacion: b.querySelector('[data-n]').value }), 'Datos actualizados'); };
    }

    function obsForm(tipo) {
      const tipos = F.checklist.map(s => s.Tipo_Documento);
      const mm = UI.modal({ title: 'Nueva observación', size: 'max-w-xl',
        body: `<div class="space-y-3"><div class="grid gap-3 sm:grid-cols-2">
          <div><label class="lbl">Documento</label><select class="inp" data-t><option value="">— General —</option>${tipos.map(t => `<option ${t === tipo ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></div>
          <div><label class="lbl">Campo / sección</label><input class="inp" data-c placeholder="Ej. Incoterm, Peso bruto" maxlength="100"></div>
          <div><label class="lbl">Motivo *</label><select class="inp" data-m>${MOTIVOS.map(x => `<option>${esc(x)}</option>`).join('')}</select></div>
          <div><label class="lbl">Dirigida a</label><select class="inp" data-d><option>Cliente</option><option>Proveedor</option><option>Agente de aduana</option><option>Interno</option></select></div>
          <div><label class="lbl">Severidad</label><select class="inp" data-s><option>Media</option><option>Alta</option><option>Baja</option></select></div>
          <div><label class="lbl">Fecha límite de respuesta</label><input type="date" class="inp" data-f></div></div>
          <div><label class="lbl">Detalle *</label><textarea class="inp" rows="3" data-x maxlength="1000" placeholder="Qué se observa, con referencia al documento"></textarea></div>
          <div><label class="lbl">Propuesta de corrección</label><textarea class="inp" rows="2" data-p maxlength="500" placeholder="Qué debe enviar o corregir el destinatario"></textarea></div>
          <p data-e class="hidden rounded bg-red-50 px-2 py-1 text-xs text-red-700"></p></div>`,
        footer: '<button type="button" data-close class="btn-secondary">Cancelar</button><button type="button" data-ok class="btn-primary">Registrar observación</button>' });
      mm.footer.querySelector('[data-close]').onclick = mm.close;
      mm.footer.querySelector('[data-ok]').onclick = async () => {
        const b = mm.body, g = s => b.querySelector(s).value.trim(), btn = mm.footer.querySelector('[data-ok]');
        if (!g('[data-x]')) { const e = b.querySelector('[data-e]'); e.textContent = 'Indique el detalle de la observación.'; e.classList.remove('hidden'); return; }
        btn.disabled = true;
        try { await Api.call('obs.crear', { id, tipo: g('[data-t]'), campo: g('[data-c]'), motivo: g('[data-m]'), destinatario: g('[data-d]'), severidad: g('[data-s]'), fechaLimite: g('[data-f]'), detalle: g('[data-x]'), propuesta: g('[data-p]') });
          mm.close(); UI.toast('Observación registrada', 'ok'); tab = 'obs'; await load(); } catch (e) { btn.disabled = false; const x = b.querySelector('[data-e]'); x.textContent = e.message; x.classList.remove('hidden'); }
      };
    }

    function mountPermisos(pane) {
      pane.innerHTML = `<p class="mb-3 rounded-lg bg-sky-50 p-2 text-xs text-sky-800">Registre aquí los datos del <b>Documento Resolutivo (DR)</b> emitido por la entidad vía VUCE (DIGESA, SENASA, etc.) y cargue el original como «${esc('Hoja Resumen del Documento Resolutivo (DR)')}» en la pestaña Documentos.
        La <b>hoja de control</b> es un resumen interno de M&amp;V y no reemplaza el documento oficial. La fecha de vencimiento alimenta las alertas de vigencia.</p><div data-p></div>`;
      CRUD.mount({ root: pane.querySelector('[data-p]'), entity: 'permisos', title: 'Documentos Resolutivos del expediente', idKey: 'ID_Permiso',
        filter: r => r.ID_Expediente === id, onBeforeSave: d => { d.ID_Expediente = id; }, onChange: () => Api.call('exp.ficha', { id }).then(f => { F = f; }),
        actions: [{ label: 'Hoja de control', icon: '📄', write: true, onClick: row => Docs.generarDR({ exp: F.expediente, permiso: row, onDone: load }) }],
        fields: [
          { k: 'ID_Permiso', l: 'ID', ro: 1, tb: 1, g: 'Documento Resolutivo' }, { k: 'N° de DR', r: 1, tb: 1 }, { k: 'Entidad', tb: 1, o: ['DIGESA', 'SENASA', 'DIGEMID', 'PRODUCE', 'MTC', 'SUCAMEC', 'Otra'] },
          { k: 'Procedimiento (TUPA)', ph: 'Ej. TUPA 41 · Autorización Sanitaria…' }, { k: 'Código de Consulta' }, { k: 'SUCE', tb: 1 }, { k: 'Expediente de Entidad' },
          { k: 'Fecha de Emisión', t: 'date' }, { k: 'Fecha de Vencimiento', t: 'date', tb: 1, help: 'Ej. DIGESA: 2 años desde la notificación (confirmar fecha exacta)' },
          { k: 'Solicitante (RUC)', g: 'Solicitante' }, { k: 'Solicitante' }, { k: 'Representante Legal' }, { k: 'Estado', o: ['Vigente', 'En trámite', 'Vencido', 'Denegado'], fmt: 'badge', tb: 1 },
          { k: 'Observación', t: 'textarea' }] });
    }

    /* ---------- notificación unificada y exportación ---------- */
    function notificacion() {
      const E = F.expediente, abiertas = F.observaciones.filter(o => o.Estado === 'Abierta' || o.Estado === 'En subsanación');
      UI.print(`<h2 style="margin:0">NOTIFICACIÓN DE OBSERVACIONES</h2><p style="margin:2px 0 10px;color:#555">M &amp; V GRUPO LOGISTICO S.A.C. · ${esc(new Date().toLocaleDateString('es-PE'))}</p>
        <table><tr><td><b>Cliente:</b> ${esc(E.Cliente)}</td><td><b>Expediente:</b> ${esc(E['N° de Ítem'])}</td></tr><tr><td><b>HBL/AWB:</b> ${esc(E['Conocimiento de Embarque (HBL/AWB)'] || '—')}</td><td><b>Contenedor:</b> ${esc(E.Contenedor || '—')}</td></tr></table>
        <p>Para continuar con el trámite, agradeceremos remitir la subsanación de lo siguiente:</p>
        <table><thead><tr><th>N°</th><th>Documento</th><th>Campo</th><th>Observación</th><th>Corrección solicitada</th><th>Dirigida a</th><th>Límite</th></tr></thead><tbody>
        ${abiertas.map(o => `<tr><td>${esc(o.ID_Observacion)}</td><td>${esc(o.Tipo_Documento || 'General')}</td><td>${esc(o.Campo || '—')}</td><td><b>${esc(o.Motivo)}</b><br>${esc(o.Detalle)}</td><td>${esc(o.Propuesta_Correccion || '—')}</td><td>${esc(o.Destinatario)}</td><td>${esc(o.Fecha_Limite || '—')}</td></tr>`).join('')}</tbody></table>
        <p style="margin-top:14px;font-size:11px;color:#555">Enviar los documentos corregidos indicando el número de observación. Gracias.</p>`);
    }
    function exportar() {
      const E = F.expediente, rows = (a, f) => a.map(f).join('');
      UI.print(`<h2 style="margin:0">EXPEDIENTE ${esc(E['N° de Ítem'])} — ${esc(E.Cliente)}</h2><p style="color:#555;margin:2px 0 8px">Exportado el ${esc(new Date().toLocaleString('es-PE'))} · Etapa: ${esc(E.Etapa)} · Estado: ${esc(E.Estado)} · Riesgo: ${esc(RTXT[F.riesgo.nivel])}</p>
        <h3>Datos generales</h3><table>${[['Vía', E['Vía']], ['Proveedor', E.Proveedor], ['Régimen', E['Régimen']], ['HBL/AWB', E['Conocimiento de Embarque (HBL/AWB)']], ['MBL', E.MBL], ['Contenedor', E.Contenedor], ['Nave', E['Nombre de la Nave']],
          ['ETD', E['Fecha de Zarpe (ETD)']], ['ETA', E['Fecha de Llegada (ETA)']], ['ATA', E['ATA (Llegada real)']], ['DAM', E.DAM], ['Responsable', E.Responsable], ['Peso bruto', E['Peso Bruto']], ['CBM', E.CBM], ['Bultos', E.Bultos]]
          .map(([k, v]) => `<tr><td style="width:25%"><b>${k}</b></td><td>${esc(v || 'información no disponible')}</td></tr>`).join('')}</table>
        <h3>Checklist documental</h3><table><thead><tr><th>Documento</th><th>Obligatorio</th><th>Estado</th><th>Versión</th><th>Responsable</th><th>Límite</th><th>Vence</th></tr></thead><tbody>
        ${rows(F.checklist, s => `<tr><td>${esc(s.Tipo_Documento)}</td><td>${esc(s.Obligatorio)}</td><td>${esc(s.Estado)}</td><td>${esc(s['Versión_Vigente'] || '—')}</td><td>${esc(s.Responsable || '—')}</td><td>${esc(s.Fecha_Limite || '—')}</td><td>${esc(s.Fecha_Vencimiento || '—')}</td></tr>`)}</tbody></table>
        <h3>Historial de versiones</h3><table><thead><tr><th>Documento</th><th>v</th><th>Archivo</th><th>Fecha</th><th>Por</th><th>Canal</th><th>Vigente</th></tr></thead><tbody>
        ${rows(F.documentos, d => `<tr><td>${esc(d.Tipo_Documento)}</td><td>${esc(d.Version)}</td><td>${esc(d.Nombre_Archivo)}</td><td>${esc(d.Fecha)}</td><td>${esc(d.Subido_Por)}</td><td>${esc(d.Canal)}</td><td>${esc(d.Vigente)}</td></tr>`) || '<tr><td colspan="7">Sin documentos</td></tr>'}</tbody></table>
        <h3>Documentos Resolutivos</h3><table><thead><tr><th>DR</th><th>Entidad</th><th>SUCE</th><th>Emisión</th><th>Vence</th><th>Estado</th></tr></thead><tbody>
        ${rows(F.permisos, p => `<tr><td>${esc(p['N° de DR'])}</td><td>${esc(p.Entidad)}</td><td>${esc(p.SUCE)}</td><td>${esc(p['Fecha de Emisión'])}</td><td>${esc(p['Fecha de Vencimiento'])}</td><td>${esc(p.Estado)}</td></tr>`) || '<tr><td colspan="6">Sin permisos registrados</td></tr>'}</tbody></table>
        <h3>Observaciones</h3><table><thead><tr><th>N°</th><th>Documento</th><th>Motivo / detalle</th><th>Estado</th><th>Creada</th><th>Cierre</th></tr></thead><tbody>
        ${rows(F.observaciones, o => `<tr><td>${esc(o.ID_Observacion)}</td><td>${esc(o.Tipo_Documento || 'General')}</td><td><b>${esc(o.Motivo)}</b> ${esc(o.Detalle)}</td><td>${esc(o.Estado)}</td><td>${esc(o.Fecha_Creacion)} ${esc(o.Creada_Por)}</td><td>${esc(o.Fecha_Resolucion || '—')}</td></tr>`) || '<tr><td colspan="6">Sin observaciones</td></tr>'}</tbody></table>
        <h3>Verificación por reglas (decisiones del personal)</h3><table><thead><tr><th>Regla</th><th>Detalle</th><th>Decisión</th><th>Motivo / por</th></tr></thead><tbody>
        ${rows(F.revisiones, r => `<tr><td>${esc(r.Regla)}</td><td>${esc(r.Detalle)}</td><td>${esc(r['Decisión'])}</td><td>${esc(r['Motivo_Decisión'] || '')} ${esc(r.Decidido_Por || '')}</td></tr>`) || '<tr><td colspan="4">Sin revisiones</td></tr>'}</tbody></table>
        <h3>Línea de tiempo</h3><table><tbody>${rows(F.hitos.slice().reverse(), h => `<tr><td style="width:22%">${esc(h.Fecha)}</td><td style="width:12%">${esc(h.Tipo)}</td><td>${esc(h['Descripción'])}</td><td style="width:12%">${esc(h.Usuario)}</td></tr>`)}</tbody></table>`);
    }
    await load();
  }
  return { open };
})();
