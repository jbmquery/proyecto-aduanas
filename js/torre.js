/** Torre de control: visión consolidada, semáforo de riesgo, tablero visual por etapa, alertas con evidencia de atención e indicadores. */
const Torre = (() => {
  const esc = UI.esc;
  let timer = null;
  const DOT = { Rojo: 'bg-red-500', Amarillo: 'bg-amber-400', Verde: 'bg-emerald-500', Gris: 'bg-slate-400', Cerrado: 'bg-slate-300' };
  const RTXT = { Rojo: 'Crítico', Amarillo: 'Por vencer', Verde: 'Dentro de plazo', Gris: 'Info. no disponible', Cerrado: 'Cerrado' };
  const nd = '<span class="text-slate-400">no disponible</span>';
  const dot = r => `<span class="dot ${DOT[r] || ''}" title="${esc(RTXT[r] || r)}" aria-label="${esc(RTXT[r] || r)}"></span>`;

  async function mount(root) {
    clearInterval(timer);
    root.innerHTML = `<div class="skel mb-3 h-8 w-64"></div><div class="grid grid-cols-2 gap-3 md:grid-cols-4">${'<div class="skel h-20"></div>'.repeat(4)}</div>`;
    const flt = { q: '', cliente: '', via: '', etapa: '', estado: '', riesgo: '', responsable: '', desde: '', hasta: '', atendidas: false };
    let D, view = sessionStorage.getItem('torre_view') || 'tablero';
    const canW = Auth.can('write');

    async function load() {
      try { D = await Api.stats(); draw(); }
      catch (e) { root.innerHTML = `<div class="rounded-lg bg-red-50 p-4 text-red-700">${esc(e.message)} <button type="button" class="icon-btn ml-2" id="rt">Reintentar</button></div>`; root.querySelector('#rt').onclick = load; }
    }
    timer = setInterval(() => { if (!root.isConnected) return clearInterval(timer); load(); }, 300000); // actualización automática cada 5 min

    const lista = () => D.expedientes.filter(e => {
      if (flt.q && ![e.id, e.cliente, e.bl, e.contenedor, e.proveedor, e.dam].join(' ').toLowerCase().includes(flt.q.toLowerCase())) return false;
      if (flt.cliente && e.cliente !== flt.cliente) return false;
      if (flt.via && e.via !== flt.via) return false;
      if (flt.etapa && e.etapa !== flt.etapa) return false;
      if (flt.estado && e.estado !== flt.estado) return false;
      if (flt.riesgo && e.riesgo !== flt.riesgo) return false;
      if (flt.responsable && (e.responsable || '(sin responsable)') !== flt.responsable) return false;
      if (flt.desde && (!e.eta || e.eta < flt.desde)) return false;
      if (flt.hasta && (!e.eta || e.eta > flt.hasta)) return false;
      return true;
    });
    const uniq = k => [...new Set(D.expedientes.map(e => e[k] || (k === 'responsable' ? '(sin responsable)' : '')).filter(Boolean))].sort();
    const sel = (k, label, opts) => `<div><label class="lbl">${label}</label><select class="inp" data-f="${k}"><option value="">Todos</option>${opts.map(o => `<option ${flt[k] === o ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select></div>`;
    const kpi = (n, label, cls, riesgo) => `<button type="button" class="card text-left hover:border-blue-400 ${flt.riesgo === riesgo && riesgo ? 'ring-2 ring-blue-500' : ''}" ${riesgo ? `data-r="${riesgo}"` : ''}>
      <div class="text-xs uppercase tracking-wide text-slate-500">${label}</div><div class="text-2xl font-bold ${cls}">${n}</div></button>`;

    function card(e) {
      return `<button type="button" class="kcard" data-open="${esc(e.id)}"><div class="flex items-center justify-between gap-2"><b class="text-sm">${esc(e.id)}</b>${dot(e.riesgo)}</div>
        <div class="truncate text-sm font-medium">${esc(e.cliente)}</div><div class="truncate text-xs text-slate-500">${esc(e.via || '—')} · ${esc(e.bl || e.contenedor || 'sin BL/contenedor')}</div>
        <div class="text-xs">ETA: ${e.eta ? esc(e.eta) : nd}${e.ata ? ' · ATA ' + esc(e.ata) : ''}</div>
        <div class="mt-1 flex flex-wrap items-center gap-1">${UI.prioBadge(e.prioridad)}${e.obsAbiertas ? UI.pill('🚩 ' + e.obsAbiertas, 'bad') : ''}${e.docsPend ? UI.pill('📄 ' + e.docsPend, 'warn') : ''}</div>
        <div class="mt-1 truncate text-xs text-slate-500">👤 ${e.responsable ? esc(e.responsable) : 'Sin responsable'}</div></button>`;
    }
    function tablero(rows) {
      return `<div class="kanban">${D.etapas.map(et => { const c = rows.filter(r => r.etapa === et), cerrado = et === D.etapas[6], shown = cerrado ? c.slice(0, 8) : c;
        return `<div class="kcol"><div class="mb-2 flex items-center justify-between px-1 text-xs font-semibold text-slate-700"><span>${esc(et)}</span><span class="rounded-full bg-white px-2 py-0.5">${c.length}</span></div>
          ${shown.map(card).join('') || '<p class="px-1 py-3 text-center text-xs text-slate-400">Sin operaciones</p>'}${cerrado && c.length > 8 ? `<p class="text-center text-xs text-slate-500">+${c.length - 8} más (use la vista Lista)</p>` : ''}</div>`; }).join('')}</div>`;
    }
    function tabla(rows) {
      return `<div class="tbl-wrap overflow-x-auto rounded-xl border bg-white shadow-sm"><table class="tbl tbl-stack min-w-full text-sm"><thead><tr><th></th><th>Expediente</th><th>Cliente</th><th>Vía</th><th>Etapa</th><th>Estado</th><th>ETA</th><th>Responsable</th><th>Actualizado</th></tr></thead><tbody>
        ${rows.map(e => `<tr class="cursor-row" data-open="${esc(e.id)}"><td data-label="Riesgo">${dot(e.riesgo)} <span class="md:hidden text-xs">${esc(RTXT[e.riesgo])}</span></td><td data-label="Expediente"><b>${esc(e.id)}</b></td><td data-label="Cliente">${esc(e.cliente)}</td>
          <td data-label="Vía">${esc(e.via || '—')}</td><td data-label="Etapa">${esc(e.etapa)}</td><td data-label="Estado">${UI.badge(e.estado)}</td><td data-label="ETA">${e.eta ? esc(e.eta) : nd}</td>
          <td data-label="Responsable">${e.responsable ? esc(e.responsable) : nd}</td><td data-label="Actualizado" class="text-xs text-slate-500">${esc(e.actualizado || '—')}</td></tr>`).join('') || `<tr><td colspan="9" class="empty">Sin resultados</td></tr>`}</tbody></table></div>`;
    }
    function alertas() {
      const A = D.alertas.filter(a => flt.atendidas || !a.ack || a.ack.estado === 'Abierta');
      return `<div class="mb-2 flex items-center justify-between"><h3 class="font-semibold">Alertas (${A.length})</h3>
          <label class="flex items-center gap-1 text-xs text-slate-500"><input type="checkbox" data-atend ${flt.atendidas ? 'checked' : ''}> ver atendidas</label></div>
        ${A.length ? `<div class="space-y-2">${A.map((a, i) => `<div class="rounded-lg border px-3 py-2 text-sm ${a.nivel === 'critico' ? 'border-red-300 bg-red-50 text-red-900' : 'border-amber-300 bg-amber-50 text-amber-900'} ${a.ack && a.ack.estado !== 'Abierta' ? 'opacity-60' : ''}">
          <div class="flex justify-between gap-2"><b>${esc(a.tipo)}</b>${a.ack && a.ack.estado !== 'Abierta' ? UI.badge(a.ack.estado) : ''}</div><div class="text-xs">${esc(a.ref)}</div><div class="text-xs opacity-90">${esc(a.mensaje)}</div>
          ${a.ack && a.ack.estado !== 'Abierta' ? `<div class="mt-1 text-xs italic">«${esc(a.ack.nota)}» — ${esc(a.ack.por)}, ${esc(a.ack.fecha)}</div>` : ''}
          <div class="mt-1.5 flex flex-wrap gap-2">${a.expediente ? `<button type="button" class="icon-btn" data-open="${esc(a.expediente)}">Abrir</button>` : ''}
            ${canW && (!a.ack || a.ack.estado === 'Abierta') ? `<button type="button" class="icon-btn" data-ack="${i}" data-e="Atendida">✔ Atender</button>` : ''}
            ${canW && a.ack && a.ack.estado === 'Atendida' ? `<button type="button" class="icon-btn" data-ack="${i}" data-e="Cerrada">🔒 Cerrar</button><button type="button" class="icon-btn" data-ack="${i}" data-e="Abierta">↩ Reabrir</button>` : ''}</div></div>`).join('')}</div>` : '<p class="empty">Sin alertas ✅</p>'}`;
    }
    function indicadores() {
      const I = D.indicadores, n = v => (v === null || v === undefined ? 'sin datos' : v);
      return `<h3 class="mb-2 font-semibold">Indicadores</h3><div class="card text-sm"><div class="grid grid-cols-2 gap-2">
        <div><div class="text-xs text-slate-500">Antigüedad prom. de observaciones abiertas</div><b>${n(I.antiguedadObsDias)}${I.antiguedadObsDias !== null ? ' d' : ''}</b></div>
        <div><div class="text-xs text-slate-500">Tiempo prom. de subsanación</div><b>${n(I.resolucionObsDias)}${I.resolucionObsDias !== null ? ' d' : ''}</b></div>
        <div><div class="text-xs text-slate-500">Observaciones registradas</div><b>${I.observacionesTotal}</b></div>
        <div><div class="text-xs text-slate-500">Versiones adicionales (reprocesos)</div><b>${I.versionesAdicionales}</b></div></div>
        <div class="mt-3 text-xs font-semibold text-slate-600">Tiempo promedio por etapa (días)</div>
        <table class="mt-1 w-full text-xs"><tbody>${I.tiempoPorEtapa.map(t => `<tr><td class="py-0.5">${esc(t.etapa)}</td><td class="text-right">${t.promedioDias === null ? '<span class="text-slate-400">sin datos</span>' : '<b>' + t.promedioDias + '</b> <span class="text-slate-400">(n=' + t.muestras + ')</span>'}</td></tr>`).join('')}</tbody></table>
        <p class="mt-2 text-[11px] text-slate-400">Base para comparar el piloto con la línea de base. No garantiza ahorros no medidos.</p></div>`;
    }
    function arribos() {
      return `<h3 class="mb-2 mt-4 font-semibold">Próximos arribos (14 días)</h3>${D.proximosArribos.length ? `<div class="space-y-1">${D.proximosArribos.map(a => `<div class="card flex items-center justify-between gap-2 text-sm"><div><b>${esc(a.fecha)}</b> · ${esc(a.puerto)}<div class="text-xs text-slate-500">${esc(a.cliente)} · ${esc(a.ref)}</div></div>${UI.badge(a.estado)}</div>`).join('')}</div>` : '<p class="empty">Sin arribos programados</p>'}`;
    }

    function draw() {
      const rows = lista(), K = D.kpis;
      root.innerHTML = `
        <div class="mb-4 flex flex-wrap items-end justify-between gap-2"><div><h2 class="text-lg font-semibold md:text-xl">🗼 Prevalidación Documentaria</h2>
          <p class="text-xs text-slate-500">Última actualización: <b>${esc(D.actualizado)}</b> · se refresca cada 5 min. Los datos sin fuente se muestran como «no disponible».</p></div>
          <div class="flex gap-2"><button type="button" class="btn-secondary" data-refresh>↻ Actualizar</button><button type="button" class="btn-secondary" data-csv>⬇ CSV</button></div></div>
        <div class="mb-4 grid grid-cols-2 gap-2 md:grid-cols-4 lg:grid-cols-7">
          ${kpi(K.operacionesActivas, 'Activas', 'text-blue-900', '')}${kpi(K.rojos, '🔴 Críticas', 'text-red-600', 'Rojo')}${kpi(K.amarillos, '🟡 Por vencer', 'text-amber-600', 'Amarillo')}
          ${kpi(K.verdes, '🟢 En plazo', 'text-emerald-600', 'Verde')}${kpi(K.grises, '⚪ Sin info', 'text-slate-500', 'Gris')}${kpi(K.obsAbiertas, 'Observaciones', 'text-red-700', '')}${kpi(K.docsPendientes, 'Docs pendientes', 'text-amber-700', '')}</div>
        <details class="mb-3 rounded-xl border bg-white p-3 shadow-sm" ${window.matchMedia('(min-width:768px)').matches ? 'open' : ''}><summary class="text-sm font-semibold text-slate-700">🔎 Búsqueda y filtros ▾</summary>
          <div class="mt-3 grid grid-cols-2 gap-3 md:grid-cols-4"><div class="col-span-2"><label class="lbl">Buscar (cliente, operación, contenedor, BL/AWB, proveedor, DAM)</label><input class="inp" data-q value="${esc(flt.q)}" placeholder="Ej. TMSE3585286"></div>
            ${sel('cliente', 'Cliente', uniq('cliente'))}${sel('via', 'Medio de transporte', ['Marítima', 'Aérea', 'Terrestre'])}${sel('etapa', 'Etapa', D.etapas)}
            ${sel('estado', 'Estado', ['Recibido', 'Por revisar', 'Observado', 'En subsanación', 'Conforme', 'Listo para siguiente etapa', 'Cerrado'])}${sel('riesgo', 'Riesgo', ['Rojo', 'Amarillo', 'Verde', 'Gris'])}${sel('responsable', 'Responsable', uniq('responsable'))}
            <div><label class="lbl">ETA desde</label><input type="date" class="inp" data-f="desde" value="${esc(flt.desde)}"></div><div><label class="lbl">ETA hasta</label><input type="date" class="inp" data-f="hasta" value="${esc(flt.hasta)}"></div>
            <div class="flex items-end"><button type="button" class="btn-secondary w-full" data-clear>Limpiar</button></div></div></details>
        <div class="grid gap-5 lg:grid-cols-3"><section class="lg:col-span-2 min-w-0">
          <div class="mb-2 flex items-center justify-between"><h3 class="font-semibold">Operaciones (${rows.length})</h3>
            <div class="inline-flex overflow-hidden rounded-lg border bg-white text-sm"><button type="button" class="px-3 py-1.5 ${view === 'tablero' ? 'bg-blue-700 text-white' : ''}" data-view="tablero">Tablero</button><button type="button" class="px-3 py-1.5 ${view === 'lista' ? 'bg-blue-700 text-white' : ''}" data-view="lista">Lista</button></div></div>
          ${view === 'tablero' ? tablero(rows) : tabla(rows)}</section>
          <aside class="min-w-0">${alertas()}${arribos()}<div class="mt-4">${indicadores()}</div></aside></div>`;
      bind(rows);
    }
    function bind(rows) {
      root.querySelector('[data-refresh]').onclick = load;
      root.querySelector('[data-csv]').onclick = () => UI.downloadCsv('torre_control.csv', ['id', 'cliente', 'via', 'etapa', 'estado', 'prioridad', 'responsable', 'bl', 'contenedor', 'proveedor', 'dam', 'eta', 'ata', 'riesgo', 'obsAbiertas', 'docsPend', 'actualizado'], rows);
      root.querySelector('[data-q]').oninput = e => { flt.q = e.target.value; const p = e.target.selectionStart; draw(); const n = root.querySelector('[data-q]'); n.focus(); n.setSelectionRange(p, p); };
      root.querySelectorAll('select[data-f],input[data-f]').forEach(el => (el.onchange = () => { flt[el.dataset.f] = el.value; draw(); }));
      root.querySelector('[data-clear]').onclick = () => { Object.keys(flt).forEach(k => (flt[k] = k === 'atendidas' ? false : '')); draw(); };
      root.querySelectorAll('[data-r]').forEach(b => (b.onclick = () => { flt.riesgo = flt.riesgo === b.dataset.r ? '' : b.dataset.r; draw(); }));
      root.querySelectorAll('[data-view]').forEach(b => (b.onclick = () => { view = b.dataset.view; sessionStorage.setItem('torre_view', view); draw(); }));
      root.querySelectorAll('[data-open]').forEach(b => (b.onclick = e => { if (e.target.closest('button[data-ack]')) return; Exp.open(b.dataset.open, { onChange: load }); }));
      root.querySelector('[data-atend]').onchange = e => { flt.atendidas = e.target.checked; draw(); };
      const vis = D.alertas.filter(a => flt.atendidas || !a.ack || a.ack.estado === 'Abierta');
      root.querySelectorAll('[data-ack]').forEach(b => (b.onclick = async () => {
        const a = vis[+b.dataset.ack], estado = b.dataset.e; let nota = '';
        if (estado !== 'Abierta') { nota = await UI.prompt({ title: estado === 'Cerrada' ? 'Cerrar alerta' : 'Atender alerta', label: 'Nota de atención (queda como evidencia)', min: 3, confirmText: estado === 'Cerrada' ? 'Cerrar' : 'Registrar atención' }); if (!nota) return; }
        try { await Api.call('alertas.atender', { clave: a.clave, estado, nota }); UI.toast('Alerta ' + estado.toLowerCase(), 'ok'); load(); } catch (e) { UI.toast(e.message, 'err'); }
      }));
    }
    await load();
  }
  return { mount };
})();
