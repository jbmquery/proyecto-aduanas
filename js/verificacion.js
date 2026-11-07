/**
 * Módulo de verificación documentaria asistida por reglas (SIN IA).
 * El personal captura lo que lee en cada documento (valor + fuente: página/fragmento); el sistema aplica reglas
 * configurables y propone alertas. Nunca aprueba ni modifica documentos: toda decisión es humana y queda registrada.
 */
const Verif = (() => {
  const esc = UI.esc;
  async function mount(root, expId, opts = {}) {
    root.innerHTML = UI.skeleton(3);
    const canW = Auth.can('write'), openDocs = new Set();
    let S, R = null;
    try { S = await Api.call('verif.estado', { expediente: expId }); } catch (e) { root.innerHTML = `<p class="empty text-red-600">${esc(e.message)}</p>`; return; }

    const vals = () => { const m = {}; S.valores.forEach(v => (m[v.Documento + '|' + v.Campo] = v)); return m; };
    const changed = () => { if (opts.onChange) opts.onChange(); };

    function draw() {
      const V = vals(), pend = S.revisiones.filter(r => r['Decisión'] === 'Pendiente'), hist = S.revisiones.filter(r => r['Decisión'] !== 'Pendiente');
      const fp = hist.filter(r => r['Decisión'] === 'Falso positivo').length, conf = hist.filter(r => r['Decisión'] === 'Confirmada').length;
      root.innerHTML = `
        <div class="mb-3 rounded-lg border border-sky-200 bg-sky-50 p-3 text-xs text-sky-900">
          <b>Verificación asistida por reglas (sin IA).</b> Capture los datos tal como figuran en cada documento y su fuente. Las reglas comparan sin exigir coincidencia literal
          (ignoran mayúsculas, tildes y puntuación; admiten tolerancia numérica). <b>El sistema no aprueba ni modifica documentos</b>: usted decide cada alerta.</div>
        <div class="space-y-2">${Object.keys(S.catalogo).map(doc => {
          const cps = S.catalogo[doc], n = cps.filter(c => V[doc + '|' + c] && V[doc + '|' + c].Valor).length;
          return `<details class="rounded-lg border bg-white" data-doc="${esc(doc)}" ${openDocs.has(doc) ? 'open' : ''}>
            <summary class="flex items-center justify-between gap-2 px-3 py-2.5"><span class="font-medium">${esc(doc)}</span>
              <span class="text-xs ${n ? 'text-emerald-700' : 'text-slate-400'}">${n}/${cps.length} campos capturados ▾</span></summary>
            <div class="border-t px-3 py-3"><div class="grid grid-cols-1 gap-3 md:grid-cols-2">${cps.map(c => { const v = V[doc + '|' + c] || {};
              return `<div class="rounded-lg bg-slate-50 p-2"><label class="lbl">${esc(c)}</label>
                <input class="inp mb-1" data-campo="${esc(c)}" type="${c === 'Fecha' ? 'date' : 'text'}" value="${esc(v.Valor || '')}" ${canW ? '' : 'disabled'} placeholder="Tal como figura en el documento">
                <input class="inp" data-fuente="${esc(c)}" value="${esc(v.Fuente || '')}" ${canW ? '' : 'disabled'} placeholder="Fuente: página / fragmento"></div>`; }).join('')}</div>
              ${canW ? '<div class="mt-3 text-right"><button type="button" class="btn-primary" data-save>💾 Guardar captura</button></div>' : ''}</div></details>`; }).join('')}</div>
        <div class="my-4 flex flex-wrap items-center gap-3">${canW ? '<button type="button" class="btn-primary" data-run>▶ Ejecutar verificación</button>' : ''}
          <span class="text-xs text-slate-500">Falsos positivos descartados: <b>${fp}</b> · Confirmadas: <b>${conf}</b> (insumo para ajustar las reglas)</span></div>
        ${R ? `<div class="mb-3 flex flex-wrap gap-2 text-sm">${UI.pill(R.resumen.ok + ' reglas OK', 'ok')} ${UI.pill(R.resumen.alertas + ' alerta(s)', R.resumen.alertas ? 'bad' : 'ok')}
          ${UI.pill(R.resumen.noEvaluables + ' no evaluables', 'mute')}</div>
          ${R.noEvaluables.length ? `<details class="mb-3 text-xs text-slate-500"><summary>Reglas no evaluables (falta información: no se asumen valores)</summary><ul class="ml-4 mt-1 list-disc">${R.noEvaluables.map(x => `<li>${esc(x.regla)} — ${esc(x.motivo)}</li>`).join('')}</ul></details>` : ''}` : ''}
        <h4 class="mb-2 font-semibold">Alertas pendientes de decisión (${pend.length})</h4>
        ${pend.length ? `<div class="space-y-2">${pend.map(r => `<div class="card border-l-4 ${r.Severidad === 'Alta' ? 'border-l-red-500' : r.Severidad === 'Media' ? 'border-l-amber-400' : 'border-l-sky-400'}">
            <div class="flex flex-wrap items-center justify-between gap-2"><b class="text-sm">${esc(r.Regla)}</b>${UI.sevBadge(r.Severidad)}</div>
            <div class="mt-1 text-sm text-slate-700">${esc(r.Detalle)}</div>
            <div class="mt-1 text-xs text-slate-500">${esc(r.Documentos)} · campo «${esc(r.Campo)}» · valores: <b>${esc(r.Valor_A || 'sin dato')}</b> ↔ <b>${esc(r.Valor_B || '—')}</b></div>
            ${r.Propuesta ? `<div class="mt-1 text-xs text-emerald-800">💡 Propuesta: ${esc(r.Propuesta)}</div>` : ''}
            ${canW ? `<div class="mt-2 flex flex-wrap gap-2"><button type="button" class="icon-btn" data-dec="Confirmada" data-id="${esc(r.ID_Revision)}">✅ Confirmar y observar</button>
              <button type="button" class="icon-btn" data-dec="Falso positivo" data-id="${esc(r.ID_Revision)}">🚫 Falso positivo</button>
              <button type="button" class="icon-btn" data-dec="Corregida" data-id="${esc(r.ID_Revision)}">✔ Ya corregida</button></div>` : ''}</div>`).join('')}</div>`
          : '<p class="empty">Sin alertas pendientes. Capture los datos y ejecute la verificación.</p>'}
        ${hist.length ? `<details class="mt-4"><summary class="cursor-pointer text-sm font-semibold text-slate-600">Registro de revisiones (${hist.length}) ▾</summary>
          <div class="mt-2 space-y-1 text-xs">${hist.map(r => `<div class="card"><div class="flex flex-wrap items-center gap-2">${UI.badge(r['Decisión'])}<b>${esc(r.Regla)}</b></div>
            <div class="text-slate-500">${esc(r.Detalle)}</div><div class="text-slate-500">${r.Decidido_Por ? 'Por ' + esc(r.Decidido_Por) + ' · ' + esc(r['Fecha_Decisión']) : ''}${r['Motivo_Decisión'] ? ' · «' + esc(r['Motivo_Decisión']) + '»' : ''}${r.ID_Observacion ? ' · obs. ' + esc(r.ID_Observacion) : ''}</div></div>`).join('')}</div></details>` : ''}`;

      root.querySelectorAll('details[data-doc]').forEach(d => d.addEventListener('toggle', () => (d.open ? openDocs.add(d.dataset.doc) : openDocs.delete(d.dataset.doc))));
      root.querySelectorAll('[data-save]').forEach(b => (b.onclick = async () => {
        const det = b.closest('details'), doc = det.dataset.doc;
        const campos = [...det.querySelectorAll('[data-campo]')].map(i => ({ campo: i.dataset.campo, valor: i.value, fuente: det.querySelector(`[data-fuente="${CSS.escape(i.dataset.campo)}"]`).value }));
        b.disabled = true;
        try { const r = await Api.call('verif.guardar', { expediente: expId, documento: doc, campos }); UI.toast(r.actualizados ? r.actualizados + ' campo(s) guardados' : 'Sin cambios', 'ok');
          S = await Api.call('verif.estado', { expediente: expId }); changed(); draw(); } catch (e) { UI.toast(e.message, 'err'); b.disabled = false; }
      }));
      const run = root.querySelector('[data-run]');
      if (run) run.onclick = async () => { run.disabled = true; run.textContent = 'Verificando…';
        try { R = await Api.call('verif.ejecutar', { expediente: expId }); S.revisiones = R.revisiones; S.valores = (await Api.call('verif.estado', { expediente: expId })).valores; changed(); draw(); }
        catch (e) { UI.toast(e.message, 'err'); run.disabled = false; run.textContent = '▶ Ejecutar verificación'; } };
      root.querySelectorAll('[data-dec]').forEach(b => (b.onclick = async () => {
        let motivo = '';
        if (b.dataset.dec === 'Falso positivo') { motivo = await UI.prompt({ title: 'Descartar como falso positivo', label: '¿Por qué esta alerta no corresponde?', min: 5, confirmText: 'Descartar' }); if (!motivo) return; }
        if (b.dataset.dec === 'Confirmada' && !(await UI.confirm({ title: 'Crear observación', message: 'Se registrará una observación formal para el cliente/proveedor.', detail: 'El documento afectado quedará «Observado».', confirmText: 'Confirmar y observar', danger: false }))) return;
        try { const r = await Api.call('verif.decidir', { revision: b.dataset.id, decision: b.dataset.dec, motivo });
          UI.toast(b.dataset.dec === 'Confirmada' ? 'Observación ' + r.ID_Observacion + ' creada' : 'Decisión registrada', 'ok');
          S = await Api.call('verif.estado', { expediente: expId }); changed(); draw(); } catch (e) { UI.toast(e.message, 'err'); }
      }));
    }
    draw();
  }
  return { mount };
})();
