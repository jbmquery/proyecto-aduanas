/**
 * VUCE Demo – API REST sobre Google Apps Script (Web App).
 * Despliegue: Implementar > Nueva implementación > Aplicación web
 *   Ejecutar como: Yo | Quién tiene acceso: Cualquier persona
 * La seguridad la da el token de sesión (no la URL). GET no expone datos.
 */
const CFG = {
  VERSION: '2.0.0',
  ROOT_FOLDER: 'VUCE_SYSTEM_FILES',
  SESSION_SECONDS: 6 * 3600,          // máximo permitido por CacheService
  MAX_FILE_BYTES: 8 * 1024 * 1024,
  MAX_FAILS: 5,
  LOCK_SECONDS: 900,
  IGV: 0.18,
  ALLOWED_EXT: { pdf: 'application/pdf', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg',
    xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', xls: 'application/vnd.ms-excel',
    csv: 'text/csv', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', doc: 'application/msword' },
  // Datos del emisor del comprobante SIMULADO (confirmar razón social legal exacta)
  EMISOR: { ruc: '20602228810', razon: 'M & V GRUPO LOGISTICO S.A.C.',
    direccion: 'CAL. ALFONSO UGARTE NRO. 262 INT. 10 URB. JORGE CHAVEZ ET. UNO - CALLAO' },
  // Datos que aparecen en el Aviso de llegada (tomados de su aviso de muestra: CONFIRMAR antes de usar)
  BANCOS: ['BANCO DE CREDITO DEL PERU Soles N°: 192-8747996-0-93 - CCI: 002-192008747996-0-9339',
           'BANCO DE CREDITO DEL PERU Dólares Americanos N°: 192-2667215-1-74 - CCI: 002-192002667215-1-7438'],
  CONTACTO: { horario: 'DE 08:30 A 01:00pm - 02:00 A 06:00pm', email: 'ameza@mvinterlog.com' }
};
const TZ = 'America/Lima';
const ROLES_WRITE = ['ADMIN', 'OPERADOR'];
const ROLES_DELETE = ['ADMIN'];

const ENTITIES = {
  clientes:   { sheet: 'CLIENTES', key: 'ID_Cliente', prefix: 'CLI', required: ['Nombre / Empresa', 'RUC / DNI'], nums: [] },
  calendario: { sheet: 'CALENDARIO_LLEGADAS', key: 'ID_Evento', prefix: 'EVT', required: ['Cliente', 'Fecha de Llegada'], nums: [] },
  ventas:     { sheet: 'REPORTE_VENTAS', key: 'N° de Orden', prefix: 'ORD', required: ['N° de Cliente'], nums: ['Monto CIF'] },
  servicio:   { sheet: 'SERVICIO_INTEGRAL', key: 'N° de Ítem', prefix: 'ITM', required: ['Cliente'], nums: ['CBM', 'Peso Bruto', 'Bultos'] },
  permisos:   { sheet: 'PERMISOS', key: 'ID_Permiso', prefix: 'PER', required: ['ID_Expediente', 'N° de DR'], nums: [] },
  plantillas: { sheet: 'PLANTILLAS_DOC', key: 'ID_Plantilla', prefix: 'PLA', required: ['Vía', 'Tipo_Documento', 'Condición'], nums: ['Plazo_Días'], admin: true },
  raci:       { sheet: 'MATRIZ_RACI', key: 'ID_Raci', prefix: 'RAC', required: ['Etapa', 'Documento / Actividad'], nums: [], admin: true },
  reglas:     { sheet: 'REGLAS_VALIDACION', key: 'ID_Regla', prefix: 'REG', required: ['Nombre', 'Campo', 'Tipo', 'Documento_A'], nums: ['Tolerancia'], admin: true },
  parametros: { sheet: 'PARAMETROS', key: 'ID_Parametro', prefix: 'PAR', required: ['Clave', 'Valor'], nums: [], admin: true }
};
const PROTEGIDOS = { servicio: ['Etapa', 'Estado', 'Fecha de Cierre', 'Última Actualización', 'Referencia (Google Drive URL/ID)'] };

// Acciones resueltas de forma perezosa (las funciones viven en varios archivos .gs)
function getActions_() {
  const W = ROLES_WRITE, ADM = ['ADMIN'];
  return {
    'auth.login':               { pub: true, fn: (p, s, r) => authLogin_(p, s, r) },
    'auth.logout':              { fn: (p, s, r) => authLogout_(p, s, r) },
    'auth.me':                  { fn: (p, s) => ({ usuario: s.usuario, rol: s.rol }) },
    'crud.list':                { fn: (p, s) => crudList_(p, s) },
    'crud.create':              { fn: (p, s) => crudCreate_(p, s), roles: W },
    'crud.update':              { fn: (p, s) => crudUpdate_(p, s), roles: W },
    'crud.delete':              { fn: (p, s) => crudDelete_(p, s), roles: ROLES_DELETE },
    'sunat.consultarRuc':       { fn: (p) => sunatConsultar_(p) },
    'ventas.emitirComprobante': { fn: (p, s) => emitirComprobante_(p, s), roles: W },
    'ventas.comprobantes':      { fn: (p) => comprobantesDeOrden_(p) },
    'exp.ficha':                { fn: (p) => expFicha_(p) },
    'exp.avanzar':              { fn: (p, s) => expAvanzar_(p, s), roles: W },
    'exp.retroceder':           { fn: (p, s) => expRetroceder_(p, s), roles: W },
    'exp.docEstado':            { fn: (p, s) => expDocEstado_(p, s), roles: W },
    'exp.comentar':             { fn: (p, s) => expComentar_(p, s), roles: W },
    'obs.crear':                { fn: (p, s) => obsCrear_(p, s), roles: W },
    'obs.actualizar':           { fn: (p, s) => obsActualizar_(p, s), roles: W },
    'verif.estado':             { fn: (p) => verifEstado_(p) },
    'verif.guardar':            { fn: (p, s) => verifGuardar_(p, s), roles: W },
    'verif.ejecutar':           { fn: (p, s) => verifEjecutar_(p, s), roles: W },
    'verif.decidir':            { fn: (p, s) => verifDecidir_(p, s), roles: W },
    'docs.upload':              { fn: (p, s) => docsUpload_(p, s), roles: W },
    'docs.list':                { fn: (p) => docsList_(p) },
    'docs.generar':             { fn: (p, s) => docsGenerar_(p, s), roles: W },
    'torre.stats':              { fn: (p, s) => torreStats_(p, s) },
    'alertas.atender':          { fn: (p, s) => alertasAtender_(p, s), roles: W },
    'usuarios.lista':           { fn: () => usuariosLista_(), roles: ADM },
    'usuarios.crear':           { fn: (p, s) => usuariosCrear_(p, s), roles: ADM },
    'usuarios.estado':          { fn: (p, s) => usuariosEstado_(p, s), roles: ADM },
    'usuarios.rol':             { fn: (p, s) => usuariosRol_(p, s), roles: ADM },
    'usuarios.password':        { fn: (p, s) => usuariosPassword_(p, s), roles: ADM },
    'sistema.respaldo':         { fn: (p, s) => { audit_(s.usuario, 'RESPALDO', 'sistema', '', ''); return crearRespaldo(); }, roles: ADM }
  };
}

/* ============================ ENRUTADOR ============================ */
function doGet() { return json_({ ok: true, service: 'VUCE API', version: CFG.VERSION }); }

function doPost(e) {
  let req;
  params_.c = null; // parámetros de negocio: se recargan en cada solicitud
  try { req = JSON.parse(e.postData.contents); }
  catch (err) { return json_({ ok: false, error: 'Solicitud inválida', code: 'BAD_REQUEST' }); }
  try {
    return json_({ ok: true, data: route_(req) });
  } catch (err) {
    const code = err.code || 'SERVER_ERROR';
    if (code === 'SERVER_ERROR') console.error(err.stack || err);
    return json_({ ok: false, code: code, error: code === 'SERVER_ERROR' ? 'Error interno del servidor' : err.message });
  }
}

function route_(req) {
  const a = getActions_()[req && req.action];
  if (!a) fail_('Acción no soportada', 'NOT_FOUND');
  let session = null;
  if (!a.pub) {
    session = getSession_(req.token);
    if (!session) fail_('Sesión inválida o expirada', 'SESSION_EXPIRED');
    if (a.roles && a.roles.indexOf(session.rol) < 0) fail_('No tiene permisos para esta acción', 'FORBIDDEN');
  }
  return a.fn(req.payload || {}, session, req);
}

function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function fail_(msg, code) { const e = new Error(msg); e.code = code || 'ERROR'; throw e; }

/* ============================ UTILIDADES ============================ */
function getSS_() {
  const id = PropertiesService.getScriptProperties().getProperty('SPREADSHEET_ID');
  return id ? SpreadsheetApp.openById(id) : SpreadsheetApp.getActiveSpreadsheet();
}
function sheet_(name) {
  const sh = getSS_().getSheetByName(name);
  if (!sh) fail_('Hoja no inicializada: ' + name + '. Ejecute inicializarSistema().', 'SCHEMA');
  return sh;
}
function headersOf_(sh) { return sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(String); }
function readAll_(name) {
  const sh = sheet_(name), vals = sh.getDataRange().getValues();
  if (vals.length < 2) return [];
  const h = vals[0].map(String), out = [];
  for (let i = 1; i < vals.length; i++) {
    const r = vals[i];
    if (r.every(c => c === '' || c === null)) continue;
    const o = { _row: i + 1 };
    h.forEach((k, j) => { const v = r[j]; o[k] = v instanceof Date ? Utilities.formatDate(v, TZ, 'yyyy-MM-dd') : (v === null || v === undefined ? '' : String(v)); });
    out.push(o);
  }
  return out;
}
function appendObj_(name, obj) {
  const sh = sheet_(name), h = headersOf_(sh);
  sh.getRange(sh.getLastRow() + 1, 1, 1, h.length).setValues([h.map(c => obj[c] !== undefined ? String(obj[c]) : '')]);
}
function findRow_(sh, h, keyName, id) {
  const n = sh.getLastRow() - 1;
  if (n < 1) return 0;
  const vals = sh.getRange(2, h.indexOf(keyName) + 1, n, 1).getValues();
  for (let i = 0; i < n; i++) if (String(vals[i][0]) === String(id)) return i + 2;
  return 0;
}
function withLock_(fn) {
  const l = LockService.getScriptLock();
  if (!l.tryLock(20000)) fail_('El sistema está ocupado, intente nuevamente', 'BUSY');
  try { return fn(); } finally { l.releaseLock(); }
}
function nextId_(rows, key, prefix) {
  let max = 0;
  rows.forEach(r => { const m = String(r[key]).match(/(\d+)$/); if (m) max = Math.max(max, +m[1]); });
  return prefix + ('0000' + (max + 1)).slice(-4);
}
function todayStr_(add) { const d = new Date(); d.setDate(d.getDate() + (add || 0)); return Utilities.formatDate(d, TZ, 'yyyy-MM-dd'); }
function diffDays_(a, b) { return Math.round((new Date(b + 'T00:00:00Z') - new Date(a + 'T00:00:00Z')) / 864e5); }
function isDate_(s) { return /^\d{4}-\d{2}-\d{2}$/.test(s || '') && !isNaN(new Date(s)); }
function round2_(n) { return Math.round((n + Number.EPSILON) * 100) / 100; }
function sha_(s) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, s, Utilities.Charset.UTF_8)
    .map(b => ('0' + (b & 0xff).toString(16)).slice(-2)).join('');
}
function audit_(user, accion, entidad, id, detalle) {
  try {
    appendObj_('BITACORA', { Fecha: Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd HH:mm:ss'), Usuario: user, Accion: accion,
      Entidad: entidad, ID: id, Detalle: String(detalle || '').slice(0, 500) });
  } catch (e) { console.warn('audit', e); }
}

/* ============================ AUTENTICACIÓN ============================ */
// Hash con sal por usuario + pepper (Script Property) + 250 iteraciones SHA-256.
// Apps Script no ofrece bcrypt/argon2: para producción use un IdP (Google Identity, Auth0, etc.).
function hashPassword_(pwd, salt) {
  const pepper = PropertiesService.getScriptProperties().getProperty('PEPPER') || '';
  let h = salt + pepper + pwd;
  for (let i = 0; i < 250; i++) h = sha_(salt + h);
  return salt + '$' + h;
}
function verifyPassword_(pwd, stored) {
  const parts = String(stored || '').split('$');
  if (parts.length !== 2) return false;
  const calc = hashPassword_(pwd, parts[0]).split('$')[1];
  if (calc.length !== parts[1].length) return false;
  let d = 0;
  for (let i = 0; i < calc.length; i++) d |= calc.charCodeAt(i) ^ parts[1].charCodeAt(i);
  return d === 0;
}
/** Ejecutable desde el editor: crearUsuario('maria', 'ClaveSegura123', 'OPERADOR')  (roles: ADMIN | OPERADOR | CONSULTA) */
function crearUsuario(usuario, password, rol) {
  usuario = String(usuario || '').trim().toLowerCase();
  rol = String(rol || 'OPERADOR').toUpperCase();
  if (!/^[a-z0-9._-]{3,30}$/.test(usuario)) throw new Error('Usuario inválido (3-30: letras, números . _ -)');
  if (['ADMIN', 'OPERADOR', 'CONSULTA'].indexOf(rol) < 0) throw new Error('Rol inválido');
  if (String(password || '').length < 8) throw new Error('La contraseña debe tener al menos 8 caracteres');
  ensurePepper_();
  const rows = readAll_('USUARIOS');
  if (rows.some(r => String(r.Usuario).toLowerCase() === usuario)) throw new Error('El usuario ya existe');
  const salt = Utilities.getUuid().replace(/-/g, '').slice(0, 16);
  appendObj_('USUARIOS', { ID_Usuario: nextId_(rows, 'ID_Usuario', 'USR'), Usuario: usuario, Password_Hash: hashPassword_(password, salt), Rol: rol, Estado: 'ACTIVO' });
}
/** Ejecutable desde el editor: cambiarPassword('admin', 'NuevaClave123') */
function cambiarPassword(usuario, nueva) {
  if (String(nueva || '').length < 8) throw new Error('Mínimo 8 caracteres');
  const sh = sheet_('USUARIOS'), h = headersOf_(sh);
  const row = findRow_(sh, h, 'Usuario', String(usuario).toLowerCase());
  if (!row) throw new Error('Usuario no encontrado');
  const salt = Utilities.getUuid().replace(/-/g, '').slice(0, 16);
  sh.getRange(row, h.indexOf('Password_Hash') + 1).setValue(hashPassword_(nueva, salt));
}

function newToken_() { return (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, ''); }
function getSession_(token) {
  if (typeof token !== 'string' || token.length < 32) return null;
  const c = CacheService.getScriptCache(), k = 'S_' + sha_(token), raw = c.get(k);
  if (!raw) return null;
  const ses = JSON.parse(raw);
  if (c.get('REV_' + ses.usuario)) { c.remove(k); return null; } // acceso revocado por el administrador
  c.put(k, raw, CFG.SESSION_SECONDS); // expiración deslizante
  return ses;
}
function authLogin_(p) {
  const user = String(p.usuario || '').trim().toLowerCase(), pwd = String(p.password || '');
  if (!user || !pwd) fail_('Ingrese usuario y contraseña', 'VALIDATION');
  const cache = CacheService.getScriptCache(), fk = 'F_' + sha_(user), fails = Number(cache.get(fk) || 0);
  if (fails >= CFG.MAX_FAILS) fail_('Cuenta bloqueada temporalmente. Intente en 15 minutos.', 'LOCKED');
  const u = readAll_('USUARIOS').find(r => String(r.Usuario).toLowerCase() === user);
  const passOk = verifyPassword_(pwd, u ? u.Password_Hash : 'x$' + sha_('dummy')); // tiempo similar si el usuario no existe
  if (!(u && passOk && String(u.Estado).toUpperCase() === 'ACTIVO')) {
    cache.put(fk, String(fails + 1), CFG.LOCK_SECONDS);
    audit_(user, 'LOGIN_FALLIDO', 'USUARIOS', '', '');
    fail_('Credenciales inválidas', 'AUTH');
  }
  cache.remove(fk);
  const token = newToken_(), s = { usuario: u.Usuario, rol: String(u.Rol).toUpperCase(), id: u.ID_Usuario };
  cache.put('S_' + sha_(token), JSON.stringify(s), CFG.SESSION_SECONDS);
  audit_(s.usuario, 'LOGIN', 'USUARIOS', s.id, '');
  return { token: token, usuario: s.usuario, rol: s.rol };
}
function authLogout_(p, s, req) {
  CacheService.getScriptCache().remove('S_' + sha_(req.token));
  audit_(s.usuario, 'LOGOUT', 'USUARIOS', s.id, '');
  return { ok: true };
}

/* ============================ CRUD GENÉRICO ============================ */
function ent_(name) { const e = ENTITIES[name]; if (!e) fail_('Entidad desconocida', 'VALIDATION'); return e; }
function clean_(name, data) {
  const out = {};
  SCHEMA[ENTITIES[name].sheet].forEach(c => { if (data[c] !== undefined && data[c] !== null) out[c] = String(data[c]).trim().slice(0, 2000); });
  return out;
}
function strip_(rows) { return rows.map(r => { const o = Object.assign({}, r); delete o._row; return o; }); }
function checkAdmin_(e, s) { if (e.admin && s.rol !== 'ADMIN') fail_('Solo el administrador puede modificar la configuración', 'FORBIDDEN'); }
function crudList_(p) {
  if (p.entity === 'usuarios') // lista mínima para asignar responsables (sin hashes)
    return readAll_('USUARIOS').filter(u => String(u.Estado).toUpperCase() === 'ACTIVO').map(u => ({ Usuario: u.Usuario, Rol: u.Rol }));
  return strip_(readAll_(ent_(p.entity).sheet));
}
function validate_(name, d, old, rows) {
  const e = ENTITIES[name], val = k => d[k] !== undefined ? d[k] : (old ? old[k] : '');
  e.required.forEach(k => { if (!String(val(k) || '').trim()) fail_('Campo obligatorio: ' + k, 'VALIDATION'); });
  Object.keys(d).forEach(k => {
    if (/^(Fecha|ATA)/.test(k) && d[k] && !isDate_(d[k])) fail_('Fecha inválida en «' + k + '» (use AAAA-MM-DD)', 'VALIDATION');
  });
  e.nums.forEach(k => { if (d[k] && (isNaN(Number(d[k])) || Number(d[k]) < 0)) fail_('«' + k + '» debe ser un número ≥ 0', 'VALIDATION'); });
  if (name === 'clientes') {
    const doc = val('RUC / DNI');
    if (!(/^\d{8}$/.test(doc) || rucValido_(doc))) fail_('Documento inválido: DNI (8 dígitos) o RUC válido (11 dígitos con dígito verificador)', 'VALIDATION');
    if (rows.some(r => r['RUC / DNI'] === doc && (!old || r._row !== old._row))) fail_('Ya existe un cliente con ese documento', 'VALIDATION');
    if (d['Correo'] && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d['Correo'])) fail_('Correo inválido', 'VALIDATION');
  }
  if (name === 'ventas' && (!old || d['N° de Cliente'] !== old['N° de Cliente'])) checkClienteSunat_(val('N° de Cliente'));
  if (name === 'servicio' && d['Vía'] && ['Marítima', 'Aérea', 'Terrestre'].indexOf(d['Vía']) < 0) fail_('Vía inválida', 'VALIDATION');
  if (name === 'permisos' && !readAll_('SERVICIO_INTEGRAL').some(x => x['N° de Ítem'] === val('ID_Expediente'))) fail_('El expediente no existe', 'VALIDATION');
}
function crudCreate_(p, s) {
  const name = p.entity, e = ent_(name);
  checkAdmin_(e, s);
  const data = clean_(name, p.data || {});
  return withLock_(() => {
    const rows = readAll_(e.sheet);
    validate_(name, data, null, rows);
    data[e.key] = nextId_(rows, e.key, e.prefix);
    if (name === 'clientes') data['Fecha_Creacion'] = todayStr_();
    if (name === 'servicio') {
      data['Etapa'] = STAGES[0]; data['Estado'] = 'Recibido'; data['Última Actualización'] = nowStr_();
      data['Fecha de Recepción'] = data['Fecha de Recepción'] || todayStr_();
      data['Prioridad'] = data['Prioridad'] || 'Media'; data['Vía'] = data['Vía'] || 'Marítima';
    }
    appendObj_(e.sheet, data);
    if (name === 'servicio') {
      expSyncChecklist_(data[e.key], s.usuario);
      hito_(data[e.key], 'Etapa', 'Expediente creado', s.usuario, STAGES[0]);
      expRecalc_(data[e.key]);
    }
    if (name === 'permisos') permisoSync_(data, s.usuario);
    audit_(s.usuario, 'CREAR', name, data[e.key], '');
    return { id: data[e.key] };
  });
}
function crudUpdate_(p, s) {
  const name = p.entity, e = ent_(name);
  checkAdmin_(e, s);
  const data = clean_(name, p.data || {});
  delete data[e.key]; delete data['Fecha_Creacion'];
  (PROTEGIDOS[name] || []).forEach(k => delete data[k]);
  return withLock_(() => {
    const sh = sheet_(e.sheet), h = headersOf_(sh), row = findRow_(sh, h, e.key, p.id);
    if (!row) fail_('Registro no encontrado', 'NOT_FOUND');
    const rows = readAll_(e.sheet), old = rows.find(r => r._row === row);
    validate_(name, data, old, rows);
    if (name === 'servicio') data['Última Actualización'] = nowStr_();
    const merged = Object.assign({}, old, data);
    sh.getRange(row, 1, 1, h.length).setValues([h.map(c => merged[c] !== undefined ? merged[c] : '')]);
    const changed = Object.keys(data).filter(k => k !== 'Última Actualización' && String(data[k]) !== String(old[k]));
    if (name === 'servicio') {
      const track = ['Fecha de Llegada (ETA)', 'ATA (Llegada real)', 'Responsable', 'Prioridad', 'DAM', 'Vía', 'Requiere permiso (Sí/No)', K_EST, 'Fecha Límite de Atención'];
      const t = changed.filter(k => track.indexOf(k) >= 0);
      if (t.length) hito_(p.id, changed.indexOf('Fecha de Llegada (ETA)') >= 0 ? 'CambioETA' : 'Cambio', t.map(k => k + ': «' + (old[k] || '—') + '» → «' + (data[k] || '—') + '»').join(' · '), s.usuario);
      expSyncChecklist_(p.id, s.usuario); expRecalc_(p.id);
    }
    if (name === 'permisos') permisoSync_(merged, s.usuario);
    audit_(s.usuario, 'EDITAR', name, p.id, changed.join(', '));
    return { id: p.id };
  });
}
function crudDelete_(p, s) {
  const name = p.entity, e = ent_(name);
  checkAdmin_(e, s);
  return withLock_(() => {
    const sh = sheet_(e.sheet), row = findRow_(sh, headersOf_(sh), e.key, p.id);
    if (!row) fail_('Registro no encontrado', 'NOT_FOUND');
    if (name === 'servicio') { // trazabilidad: no se elimina un expediente con historial
      const has = readAll_('DOCUMENTOS').some(d => d.ID_Expediente === p.id) || readAll_('OBSERVACIONES').some(o => o.ID_Expediente === p.id);
      if (has) fail_('Un expediente con documentos u observaciones no se elimina (trazabilidad). Ciérrelo en su lugar.', 'VALIDATION');
      const cs = sheet_('CHECKLIST_EXPEDIENTE'), ch = readAll_('CHECKLIST_EXPEDIENTE').filter(c => c.ID_Expediente === p.id).map(c => c._row).sort((a, b) => b - a);
      ch.forEach(r => cs.deleteRow(r));
    }
    sh.deleteRow(row);
    audit_(s.usuario, 'ELIMINAR', name, p.id, '');
    return { id: p.id };
  });
}

/* ============================ SUNAT (SIMULADO) ============================ */
function rucValido_(ruc) {
  if (!/^(10|15|16|17|20)\d{9}$/.test(String(ruc))) return false;
  const w = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2];
  let s = 0;
  for (let i = 0; i < 10; i++) s += w[i] * Number(ruc[i]);
  return (11 - (s % 11)) % 10 === Number(ruc[10]);
}
function lookupPadron_(ruc) {
  const r = readAll_('PADRON_SUNAT_SIMULADO').find(x => x.RUC === ruc);
  if (!r) return null;
  delete r._row;
  r.apto = String(r.Estado_Contribuyente).toUpperCase() === 'ACTIVO' && String(r.Condicion_Domicilio).toUpperCase() === 'HABIDO';
  return r;
}
function sunatConsultar_(p) {
  const ruc = String(p.ruc || '').trim();
  if (!rucValido_(ruc)) fail_('RUC inválido (11 dígitos y dígito verificador correcto)', 'VALIDATION');
  const r = lookupPadron_(ruc);
  if (!r) return { encontrado: false, apto: false, ruc: ruc, mensaje: 'El RUC no figura en el padrón SUNAT (simulado).' };
  r.encontrado = true;
  r.mensaje = r.apto ? 'Contribuyente ACTIVO y HABIDO: puede continuar.' : 'Contribuyente ' + r.Estado_Contribuyente + ' / ' + r.Condicion_Domicilio + ': no puede continuar.';
  return r;
}
function checkClienteSunat_(clienteId) {
  const cli = readAll_('CLIENTES').find(c => c.ID_Cliente === clienteId);
  if (!cli) fail_('El cliente ' + clienteId + ' no existe', 'VALIDATION');
  const doc = cli['RUC / DNI'];
  if (doc.length === 11) {
    const pd = lookupPadron_(doc);
    if (!pd || !pd.apto) fail_('SUNAT (simulado): el RUC ' + doc + (pd ? ' figura ' + pd.Estado_Contribuyente + ' / ' + pd.Condicion_Domicilio : ' no figura en el padrón') + '. No se puede continuar.', 'SUNAT_RUC');
  }
  return cli;
}

/* ============================ COMPROBANTES SIMULADOS ============================ */
function emitirComprobante_(p, s) {
  const tipo = String(p.tipo || '').toUpperCase();
  if (['FACTURA', 'BOLETA'].indexOf(tipo) < 0) fail_('Tipo de comprobante inválido', 'VALIDATION');
  const moneda = p.moneda === 'PEN' ? 'PEN' : 'USD';
  const cli = checkClienteSunat_(String(p.clienteId || ''));
  const doc = cli['RUC / DNI'], esRuc = doc.length === 11;
  if (tipo === 'FACTURA' && !esRuc) fail_('La factura requiere un cliente con RUC', 'VALIDATION');
  const pd = esRuc ? lookupPadron_(doc) : null;
  const items = (Array.isArray(p.items) ? p.items : []).slice(0, 40).map(it => {
    const cantidad = Number(it.cantidad), precio = Number(it.precio), descripcion = String(it.descripcion || '').trim().slice(0, 200);
    if (!descripcion || !(cantidad > 0) || isNaN(precio) || precio < 0) fail_('Ítem inválido: revise descripción, cantidad y precio', 'VALIDATION');
    return { descripcion: descripcion, cantidad: cantidad, precio: round2_(precio), total: round2_(cantidad * precio) };
  });
  if (!items.length) fail_('Agregue al menos un ítem', 'VALIDATION');
  const subtotal = round2_(items.reduce((a, i) => a + i.total, 0)), igv = round2_(subtotal * CFG.IGV), total = round2_(subtotal + igv);
  return withLock_(() => {
    const serie = tipo === 'FACTURA' ? 'F001' : 'B001';
    let max = 0;
    readAll_('COMPROBANTES').forEach(r => { if (r.Tipo === tipo && r.Serie === serie) max = Math.max(max, Number(r.Numero) || 0); });
    const numero = ('00000000' + (max + 1)).slice(-8), fecha = todayStr_();
    const hash = sha_([CFG.EMISOR.ruc, tipo, serie, numero, total, fecha].join('|')).slice(0, 32);
    const comp = {
      tipo: tipo, serie: serie, numero: numero, fecha: fecha, moneda: moneda, orden: String(p.orden || ''), hash: hash,
      estado: 'ACEPTADO (SIMULADO)', emisor: CFG.EMISOR,
      cliente: { id: cli.ID_Cliente, nombre: cli['Nombre / Empresa'], doc: doc, tipoDoc: esRuc ? 'RUC' : 'DNI', direccion: pd ? pd.Direccion : '' },
      items: items, subtotal: subtotal, igv: igv, total: total,
      qr: [CFG.EMISOR.ruc, tipo === 'FACTURA' ? '01' : '03', serie, numero, igv, total, fecha, esRuc ? '6' : '1', doc].join('|') + '|'
    };
    appendObj_('COMPROBANTES', { ID_Comprobante: serie + '-' + numero, Tipo: tipo, Serie: serie, Numero: numero, Fecha_Emision: fecha, Orden: comp.orden,
      RUC_Cliente: doc, Cliente: comp.cliente.nombre, Moneda: moneda, Subtotal: subtotal, IGV: igv, Total: total, Hash_Simulado: hash,
      Estado: comp.estado, Emitido_Por: s.usuario, Detalle_JSON: JSON.stringify(comp) });
    audit_(s.usuario, 'EMITIR_COMPROBANTE', 'ventas', serie + '-' + numero, 'Orden ' + comp.orden + ' Total ' + total + ' ' + moneda);
    return comp;
  });
}
function comprobantesDeOrden_(p) {
  return readAll_('COMPROBANTES').filter(r => r.Orden === String(p.orden || '')).map(r => JSON.parse(r.Detalle_JSON));
}

/* ============================ GOOGLE DRIVE ============================ */
function safeName_(s) { return String(s || '').replace(/[\\\/:*?"<>|#%\r\n\t]/g, '_').trim().slice(0, 100); }
function rootFolder_() {
  const props = PropertiesService.getScriptProperties(), id = props.getProperty('ROOT_FOLDER_ID');
  if (id) { try { const f = DriveApp.getFolderById(id); if (!f.isTrashed()) return f; } catch (e) { /* recrear */ } }
  const it = DriveApp.getFoldersByName(CFG.ROOT_FOLDER);
  const f = it.hasNext() ? it.next() : DriveApp.createFolder(CFG.ROOT_FOLDER);
  props.setProperty('ROOT_FOLDER_ID', f.getId());
  return f;
}
function opFolder_(name, create) {
  const root = rootFolder_(), safe = safeName_(name), it = root.getFoldersByName(safe);
  if (it.hasNext()) return it.next();
  return create ? root.createFolder(safe) : null;
}
function magicOk_(ext, b) {
  if (ext === 'pdf') return b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46;
  if (ext === 'png') return b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47;
  if (ext === 'jpg' || ext === 'jpeg') return b[0] === 0xff && b[1] === 0xd8;
  return true;
}
