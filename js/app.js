/** Enrutamiento SPA (hash) y renderizado dinámico de vistas. Cada vista declara su configuración en un <script type="application/json">. */
const App = (() => {
  const esc = UI.esc;
  const viewRoot = () => document.getElementById('view-root');
  const cache = {};
  let navId = 0;

  const ROUTES = {
    torre:         { view: 'views/torre.html',         init: root => Torre.mount(root.querySelector('#torre-root')) },
    expedientes:   { view: 'views/expedientes.html',   init: initExpedientes },
    verificacion:  { view: 'views/verificacion.html',  init: initVerificacion },
    clientes:      { view: 'views/clientes.html',      init: root => CRUD.mount({ ...getCfg(root), root: root.querySelector('#crud-root') }) },
    calendario:    { view: 'views/calendario.html',    init: initCalendario },
    ventas:        { view: 'views/ventas.html',        init: initVentas },
    configuracion: { view: 'views/configuracion.html', init: initConfiguracion }
  };
  const ALIAS = { dashboard: 'torre', importaciones: 'expedientes' };

  async function loadView(path) {
    if (!cache[path]) {
      const r = await fetch(path, { cache: 'no-cache' });
      if (!r.ok) throw new Error('No se pudo cargar ' + path + ' (¿está sirviendo la carpeta con un servidor web?)');
      cache[path] = await r.text();
    }
    return cache[path];
  }
  const getCfg = (root, id) => { const el = root.querySelector(id ? '#' + id : 'script[type="application/json"]'); return el ? JSON.parse(el.textContent) : {}; };

  function closeMenu() { const mn = document.getElementById('menu'), bt = document.getElementById('btn-menu'); mn.classList.add('hidden'); bt.setAttribute('aria-expanded', 'false'); }
  function setShell(logged) {
    document.getElementById('topbar').classList.toggle('hidden', !logged);
    if (logged) document.getElementById('user-chip').textContent = `${Auth.current().usuario} · ${Auth.current().rol}`;
  }

  async function showLogin() {
    setShell(false);
    const root = viewRoot();
    root.innerHTML = await loadView('views/login.html');
    Auth.bindLogin(root.querySelector('form'), () => navigate());
  }

  async function navigate() {
    const id = ++navId;
    let route = location.hash.replace(/^#\/?/, '').split('?')[0] || 'torre';
    route = ALIAS[route] || route;
    if (!Auth.guard(route === 'login' ? 'login' : route) || !Auth.current()) return showLogin();
    setShell(true);
    const def = ROUTES[route] || ROUTES.torre;
    document.querySelectorAll('#nav a').forEach(a => a.classList.toggle('bg-blue-700', a.dataset.route === (ROUTES[route] ? route : 'torre')));
    const root = viewRoot();
    closeMenu();
    root.innerHTML = UI.skeleton(4);
    try {
      const html = await loadView(def.view);
      if (id !== navId) return;
      root.innerHTML = html;
      await def.init(root);
    } catch (e) { if (id === navId) root.innerHTML = `<div class="rounded-lg bg-red-50 p-4 text-red-700">${esc(e.message)}</div>`; }
  }

  /* ---------------- Calendario ---------------- */
  function initCalendario(root) {
    const cfg = getCfg(root), grid = root.querySelector('#cal-grid');
    let cur = new Date(); cur.setDate(1);
    let rows = [], ctx = null;
    const chip = e => /arribad|descargad|entregad/i.test(e) ? 'bg-emerald-100 text-emerald-800' : /retras|observ/i.test(e) ? 'bg-red-100 text-red-800'
      : /tr[aá]nsito|levante|descarga/i.test(e) ? 'bg-amber-100 text-amber-800' : 'bg-sky-100 text-sky-800';
    const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

    function draw() {
      const y = cur.getFullYear(), m = cur.getMonth(), offset = (new Date(y, m, 1).getDay() + 6) % 7, days = new Date(y, m + 1, 0).getDate(), today = iso(new Date());
      const by = {}; rows.forEach(r => (by[r['Fecha de Llegada']] = by[r['Fecha de Llegada']] || []).push(r));
      let cells = ['L', 'M', 'X', 'J', 'V', 'S', 'D'].map(d => `<div class="cal-h">${d}</div>`).join('');
      for (let i = 0; i < 42; i++) {
        const d = new Date(y, m, 1 - offset + i), key = iso(d), off = d.getMonth() !== m;
        cells += `<div class="cal-d ${off ? 'off' : ''} ${key === today ? 'today' : ''}" data-date="${key}"><div class="font-semibold">${d.getDate()}</div>
          ${(by[key] || []).map(r => `<button type="button" class="cal-chip ${chip(r.Estado)}" data-id="${esc(r.ID_Evento)}" title="${esc(r.Cliente + ' · ' + r.Estado)}">${esc(r.Puerto)} · ${esc(r.Cliente)}</button>`).join('')}</div>`;
      }
      root.querySelector('#cal-title').textContent = cur.toLocaleDateString('es-PE', { month: 'long', year: 'numeric' });
      grid.innerHTML = cells;
    }
    grid.addEventListener('click', e => {
      const b = e.target.closest('.cal-chip');
      if (b) { const r = rows.find(x => x.ID_Evento === b.dataset.id); if (r && Auth.can('write')) ctx.edit(r); return; }
      const d = e.target.closest('[data-date]');
      if (d && Auth.can('write')) ctx.create({ 'Fecha de Llegada': d.dataset.date });
    });
    root.querySelector('#cal-prev').onclick = () => { cur.setMonth(cur.getMonth() - 1); draw(); };
    root.querySelector('#cal-next').onclick = () => { cur.setMonth(cur.getMonth() + 1); draw(); };
    root.querySelector('#cal-today').onclick = () => { cur = new Date(); cur.setDate(1); draw(); };
    return CRUD.mount({ ...cfg, root: root.querySelector('#crud-root'), onLoad: (r, c) => { rows = r; ctx = c; draw(); } });
  }

  /* ---------------- Ventas / Despachos + comprobantes ---------------- */
  function initVentas(root) {
    const cfg = getCfg(root);
    return CRUD.mount({
      ...cfg, root: root.querySelector('#crud-root'),
      actions: [
        { label: 'Comprobante', icon: '🧾', title: 'Emitir / ver comprobantes (simulado)', write: true, onClick: row => emitDialog(row) },
        { label: 'Docs', icon: '📎', title: 'Documentos en Drive', onClick: row => Docs.open({ operacion: row['DAM'] || row['N° de Orden'] }) }
      ],
      onFormOpen: (form, row, ctx) => {
        const sel = form.querySelector('[data-key="N° de Cliente"]');
        const info = document.createElement('div'); info.className = 'mt-1 text-xs';
        sel.parentElement.appendChild(info);
        const check = async () => {
          const cli = ctx.refRows('clientes').find(c => c.ID_Cliente === sel.value);
          info.innerHTML = '';
          if (!cli) return;
          const doc = cli['RUC / DNI'];
          if (doc.length !== 11) { info.innerHTML = '<span class="text-slate-500">Cliente con DNI: no requiere validación SUNAT.</span>'; return; }
          info.textContent = 'Consultando SUNAT (simulado)…';
          try { const r = await Api.sunatRuc(doc); info.innerHTML = `${UI.badge(r.apto ? 'ACTIVO / HABIDO' : 'NO APTO')} <span class="${r.apto ? 'text-emerald-700' : 'text-red-700'}">${esc(r.mensaje)}</span>`; }
          catch (e) { info.innerHTML = `<span class="text-red-700">${esc(e.message)}</span>`; }
        };
        sel.addEventListener('change', check); if (sel.value) check();
      }
    });
  }

  async function emitDialog(row) {
    let cli, sun = null, prev = [];
    try {
      cli = (await Api.list('clientes')).find(c => c.ID_Cliente === row['N° de Cliente']);
      if (!cli) return UI.toast('El cliente de esta orden no existe.', 'err');
      if (cli['RUC / DNI'].length === 11) { try { sun = await Api.sunatRuc(cli['RUC / DNI']); } catch (e) { sun = { apto: false, mensaje: e.message }; } }
      prev = await Api.comprobantes(row['N° de Orden']);
    } catch (e) { return UI.toast(e.message, 'err'); }
    const doc = cli['RUC / DNI'], esRuc = doc.length === 11, blocked = esRuc && !(sun && sun.apto);
    const m = UI.modal({
      title: `Comprobante · ${row['N° de Orden']}`, size: 'max-w-3xl',
      body: `<div class="mb-3 rounded-lg border bg-slate-50 p-3 text-sm"><b>${esc(cli['Nombre / Empresa'])}</b> · ${esRuc ? 'RUC' : 'DNI'} ${esc(doc)}
          ${sun ? `<div class="mt-1">${UI.badge(sun.apto ? 'ACTIVO / HABIDO' : 'NO APTO')} <span class="text-xs">${esc(sun.mensaje)}</span></div>` : ''}</div>
        ${prev.length ? `<div class="mb-3 text-sm"><b>Emitidos:</b> ${prev.map((p, i) => `<button type="button" class="icon-btn" data-prev="${i}">${esc(p.serie)}-${esc(p.numero)}</button>`).join(' ')}</div>` : ''}
        ${blocked ? '<div class="rounded-lg bg-red-50 p-3 text-sm text-red-700">No se puede emitir: el RUC debe estar ACTIVO y HABIDO.</div>' : `
        <div class="mb-3 grid gap-3 sm:grid-cols-2">
          <div><label class="lbl">Tipo</label><select data-tipo class="inp"><option value="FACTURA" ${esRuc ? '' : 'disabled'}>Factura</option><option value="BOLETA">Boleta</option></select></div>
          <div><label class="lbl">Moneda</label><select data-mon class="inp"><option value="USD">US$ Dólares</option><option value="PEN">S/ Soles</option></select></div></div>
        <table class="tbl w-full text-sm"><thead><tr><th>Descripción</th><th class="w-24">Cant.</th><th class="w-32">P. Unit. (sin IGV)</th><th></th></tr></thead><tbody data-items></tbody></table>
        <div class="mt-2 flex items-center justify-between"><button type="button" data-add class="btn-secondary">+ Ítem</button>
          <div class="text-right text-sm">Subtotal <b data-sub>0.00</b> · IGV 18% <b data-igv>0.00</b> · Total <b data-tot class="text-base">0.00</b></div></div>
        <div data-err class="mt-3 hidden rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700"></div>`}`,
      footer: `<button type="button" data-close class="btn-secondary">Cerrar</button>${blocked ? '' : '<button type="button" data-emit class="btn-primary">Emitir (simulado)</button>'}`
    });
    m.footer.querySelector('[data-close]').onclick = m.close;
    m.body.querySelectorAll('[data-prev]').forEach(b => (b.onclick = () => Comprobante.preview(prev[+b.dataset.prev])));
    if (blocked) return;
    const tb = m.body.querySelector('[data-items]'), q = s => m.body.querySelector(s);
    const calc = () => {
      let sub = 0; tb.querySelectorAll('tr').forEach(tr => { sub += (+tr.querySelector('[data-q]').value || 0) * (+tr.querySelector('[data-p]').value || 0); });
      q('[data-sub]').textContent = sub.toFixed(2); q('[data-igv]').textContent = (sub * 0.18).toFixed(2); q('[data-tot]').textContent = (sub * 1.18).toFixed(2);
    };
    const addRow = (d = '') => {
      const tr = document.createElement('tr');
      tr.innerHTML = `<td><input data-d class="inp" maxlength="200" value="${esc(d)}" placeholder="Servicio / concepto"></td><td><input data-q type="number" min="0" step="any" class="inp" value="1"></td>
        <td><input data-p type="number" min="0" step="any" class="inp" value="0"></td><td><button type="button" class="icon-btn" data-rm>✕</button></td>`;
      tr.querySelector('[data-rm]').onclick = () => { if (tb.children.length > 1) { tr.remove(); calc(); } };
      tr.addEventListener('input', calc); tb.appendChild(tr);
    };
    addRow(`Servicio de gestión aduanera – Orden ${row['N° de Orden']}`);
    q('[data-add]').onclick = () => addRow();
    m.footer.querySelector('[data-emit]').onclick = async function () {
      const err = q('[data-err]'); err.classList.add('hidden');
      const items = [...tb.querySelectorAll('tr')].map(tr => ({ descripcion: tr.querySelector('[data-d]').value, cantidad: tr.querySelector('[data-q]').value, precio: tr.querySelector('[data-p]').value }));
      this.disabled = true; this.textContent = 'Emitiendo…';
      try {
        const c = await Api.emitir({ orden: row['N° de Orden'], clienteId: cli.ID_Cliente, tipo: q('[data-tipo]').value, moneda: q('[data-mon]').value, items });
        m.close(); UI.toast(`${c.tipo} ${c.serie}-${c.numero} emitida (simulado)`, 'ok'); Comprobante.preview(c);
      } catch (e) { err.textContent = e.message; err.classList.remove('hidden'); this.disabled = false; this.textContent = 'Emitir (simulado)'; }
    };
  }

  /* ---------------- Expedientes ---------------- */
  function initExpedientes(root) {
    const cfg = getCfg(root);
    return CRUD.mount({
      ...cfg, root: root.querySelector('#crud-root'),
      onRowClick: (row, ctx) => Exp.open(row['N° de Ítem'], { onChange: ctx.reload, onEdit: r => ctx.edit(r) }),
      actions: [{ label: 'Abrir', icon: '📂', title: 'Abrir ficha del expediente', onClick: (row, ctx) => Exp.open(row['N° de Ítem'], { onChange: ctx.reload, onEdit: r => ctx.edit(r) }) }]
    });
  }

  /* ---------------- Verificación ---------------- */
  async function initVerificacion(root) {
    const sel = root.querySelector('#vexp'), pane = root.querySelector('#vpane');
    try {
      const exps = await Api.list('servicio');
      sel.innerHTML += exps.slice().reverse().map(e => `<option value="${esc(e['N° de Ítem'])}">${esc(e['N° de Ítem'])} · ${esc(e.Cliente)} · ${esc(e.Etapa || '')}</option>`).join('');
    } catch (e) { pane.innerHTML = `<p class="empty text-red-600">${esc(e.message)}</p>`; return; }
    sel.onchange = () => { sessionStorage.setItem('verif_exp', sel.value); if (sel.value) Verif.mount(pane, sel.value); else pane.innerHTML = '<p class="empty">Seleccione un expediente.</p>'; };
    const prev = sessionStorage.getItem('verif_exp');
    if (prev && [...sel.options].some(o => o.value === prev)) { sel.value = prev; sel.onchange(); }
  }

  /* ---------------- Configuración (plantillas, RACI, reglas, parámetros, usuarios, respaldo) ---------------- */
  function initConfiguracion(root) {
    const pane = root.querySelector('#cfg-pane'), tabs = root.querySelectorAll('#cfg-tabs .tab');
    const isAdmin = Auth.current().rol === 'ADMIN';
    function show(t) {
      tabs.forEach(b => b.classList.toggle('on', b.dataset.t === t));
      pane.innerHTML = '';
      if (t === 'usuarios') return usuariosPane(pane, isAdmin);
      if (t === 'sistema') return sistemaPane(pane, isAdmin);
      const note = { plantillas: 'Defina qué documentos exige cada vía (condición: SIEMPRE, PERMISO u OPCIONAL «cuando corresponda»). Aplica a expedientes nuevos o al editar la vía.',
        raci: 'Propuesta de responsables por etapa (R ejecuta, A aprueba, C consulta, I informa). Debe validarla Operaciones.',
        reglas: 'Reglas que usa el módulo de verificación. Se pueden activar, ajustar tolerancias o crear nuevas sin programar.',
        parametros: 'Ventanas del semáforo (días por vencer, arribo próximo, vigencia de permisos).' }[t];
      pane.innerHTML = `<p class="mb-3 rounded-lg bg-sky-50 p-2 text-xs text-sky-800">${note}${isAdmin ? '' : ' <b>Solo lectura: se requiere rol ADMIN para modificar.</b>'}</p><div data-c></div>`;
      CRUD.mount({ ...getCfg(root, 'cfg-' + t), root: pane.querySelector('[data-c]') });
    }
    tabs.forEach(b => (b.onclick = () => show(b.dataset.t)));
    show('plantillas');
  }
  async function usuariosPane(pane, isAdmin) {
    if (!isAdmin) { pane.innerHTML = '<p class="empty">Solo el administrador gestiona usuarios y accesos.</p>'; return; }
    async function draw() {
      pane.innerHTML = UI.skeleton(3);
      try {
        const U = await Api.call('usuarios.lista');
        pane.innerHTML = `<div class="mb-3 flex items-center justify-between"><p class="text-sm text-slate-500">Desactivar un usuario <b>revoca sus sesiones abiertas</b> de inmediato.</p><button type="button" class="btn-primary" data-new>+ Nuevo usuario</button></div>
          <div class="tbl-wrap overflow-x-auto rounded-xl border bg-white shadow-sm"><table class="tbl tbl-stack min-w-full text-sm"><thead><tr><th>Usuario</th><th>Rol</th><th>Estado</th><th class="text-right">Acciones</th></tr></thead><tbody>
          ${U.map(u => `<tr><td data-label="Usuario"><b>${esc(u.Usuario)}</b></td><td data-label="Rol"><select class="inp w-36" data-rol="${esc(u.Usuario)}">${['ADMIN', 'OPERADOR', 'CONSULTA'].map(r => `<option ${r === u.Rol ? 'selected' : ''}>${r}</option>`).join('')}</select></td>
            <td data-label="Estado">${UI.badge(u.Estado)}</td><td class="act text-right"><button type="button" class="icon-btn" data-est="${esc(u.Usuario)}" data-to="${u.Estado === 'ACTIVO' ? 'INACTIVO' : 'ACTIVO'}">${u.Estado === 'ACTIVO' ? '⛔ Revocar acceso' : '✅ Reactivar'}</button>
            <button type="button" class="icon-btn" data-pw="${esc(u.Usuario)}">🔑 Clave</button></td></tr>`).join('')}</tbody></table></div>`;
        pane.querySelector('[data-new]').onclick = () => userForm();
        pane.querySelectorAll('[data-est]').forEach(b => (b.onclick = async () => { if (!(await UI.confirm({ title: 'Cambiar acceso', message: b.dataset.to === 'INACTIVO' ? `¿Revocar el acceso de ${b.dataset.est}?` : `¿Reactivar a ${b.dataset.est}?`, confirmText: 'Confirmar', danger: b.dataset.to === 'INACTIVO' }))) return;
          try { await Api.call('usuarios.estado', { usuario: b.dataset.est, estado: b.dataset.to }); UI.toast('Acceso actualizado', 'ok'); draw(); } catch (e) { UI.toast(e.message, 'err'); } }));
        pane.querySelectorAll('[data-rol]').forEach(s => (s.onchange = async () => { try { await Api.call('usuarios.rol', { usuario: s.dataset.rol, rol: s.value }); UI.toast('Rol actualizado (el usuario deberá ingresar de nuevo)', 'ok'); } catch (e) { UI.toast(e.message, 'err'); draw(); } }));
        pane.querySelectorAll('[data-pw]').forEach(b => (b.onclick = async () => { const p = await UI.prompt({ title: 'Nueva contraseña · ' + b.dataset.pw, label: 'Mínimo 8 caracteres', min: 8, multiline: false, confirmText: 'Cambiar' }); if (!p) return;
          try { await Api.call('usuarios.password', { usuario: b.dataset.pw, password: p }); UI.toast('Contraseña actualizada', 'ok'); } catch (e) { UI.toast(e.message, 'err'); } }));
      } catch (e) { pane.innerHTML = `<p class="empty text-red-600">${esc(e.message)}</p>`; }
    }
    function userForm() {
      const m = UI.modal({ title: 'Nuevo usuario', size: 'max-w-md', body: `<div class="space-y-3"><div><label class="lbl">Usuario (3-30: letras, números . _ -)</label><input class="inp" data-u autocomplete="off"></div>
        <div><label class="lbl">Contraseña (mín. 8)</label><input type="password" class="inp" data-p autocomplete="new-password"></div>
        <div><label class="lbl">Rol</label><select class="inp" data-r><option>OPERADOR</option><option>CONSULTA</option><option>ADMIN</option></select></div><p data-e class="hidden rounded bg-red-50 px-2 py-1 text-xs text-red-700"></p></div>`,
        footer: '<button type="button" data-close class="btn-secondary">Cancelar</button><button type="button" data-ok class="btn-primary">Crear</button>' });
      m.footer.querySelector('[data-close]').onclick = m.close;
      m.footer.querySelector('[data-ok]').onclick = async () => { try { await Api.call('usuarios.crear', { usuario: m.body.querySelector('[data-u]').value, password: m.body.querySelector('[data-p]').value, rol: m.body.querySelector('[data-r]').value });
        m.close(); UI.toast('Usuario creado', 'ok'); draw(); } catch (e) { const x = m.body.querySelector('[data-e]'); x.textContent = e.message; x.classList.remove('hidden'); } };
    }
    draw();
  }
  function sistemaPane(pane, isAdmin) {
    pane.innerHTML = `<div class="card max-w-2xl space-y-3 text-sm"><h3 class="font-semibold">Respaldo y recuperación</h3>
      <p>Crea una copia de toda la base (hojas de cálculo) en <code>VUCE_SYSTEM_FILES/_RESPALDOS</code> y conserva las últimas 14. Para automatizarlo: Apps Script → Activadores → <code>crearRespaldo</code> → diario.</p>
      <p class="text-xs text-slate-500"><b>Recuperación:</b> abra la copia deseada, copie su ID y guárdelo en Propiedades del script como <code>SPREADSHEET_ID</code>. Los archivos de Drive no se ven afectados.</p>
      ${isAdmin ? '<button type="button" class="btn-primary" data-bk>💾 Crear respaldo ahora</button>' : '<p class="text-xs text-slate-500">Solo ADMIN.</p>'}<div data-out></div></div>`;
    const b = pane.querySelector('[data-bk]');
    if (b) b.onclick = async () => { b.disabled = true; b.textContent = 'Respaldando…';
      try { const r = await Api.call('sistema.respaldo', {}, { timeout: 120000 }); pane.querySelector('[data-out]').innerHTML = `<p class="text-emerald-700">✅ ${esc(r.nombre)} — <a class="underline" target="_blank" rel="noopener" href="${esc(UI.safeUrl(r.url))}">abrir</a></p>`; }
      catch (e) { UI.toast(e.message, 'err'); } finally { b.disabled = false; b.textContent = '💾 Crear respaldo ahora'; } };
  }

  async function boot() {
    await Auth.restore();
    window.addEventListener('hashchange', navigate);
    window.addEventListener('vuce:session-expired', () => { UI.toast('Su sesión expiró. Inicie sesión nuevamente.', 'warn'); showLogin(); });
    document.getElementById('btn-logout').onclick = async () => { await Auth.logout(); location.hash = '#/login'; showLogin(); };
    const bt = document.getElementById('btn-menu');
    bt.onclick = () => { const mn = document.getElementById('menu'); const open = mn.classList.toggle('hidden') === false; bt.setAttribute('aria-expanded', String(open)); };
    navigate();
  }
  return { boot };
})();

document.addEventListener('DOMContentLoaded', App.boot);
