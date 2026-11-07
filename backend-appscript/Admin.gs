/** Administración: usuarios (revocación de accesos) y respaldos. */
function usuariosLista_() { return readAll_('USUARIOS').map(u => ({ ID_Usuario: u.ID_Usuario, Usuario: u.Usuario, Rol: u.Rol, Estado: u.Estado })); }
function usuariosCrear_(p, s) {
  try { crearUsuario(p.usuario, p.password, p.rol); } catch (e) { fail_(e.message, 'VALIDATION'); }
  audit_(s.usuario, 'USUARIO_CREAR', 'usuarios', p.usuario, p.rol);
  return { ok: true };
}
function usuarioRow_(usuario) {
  const sh = sheet_('USUARIOS'), h = headersOf_(sh), row = findRow_(sh, h, 'Usuario', String(usuario).toLowerCase());
  if (!row) fail_('Usuario no encontrado', 'NOT_FOUND');
  return { sh: sh, h: h, row: row };
}
function usuariosEstado_(p, s) {
  const est = String(p.estado).toUpperCase() === 'ACTIVO' ? 'ACTIVO' : 'INACTIVO', u = String(p.usuario).toLowerCase();
  if (u === String(s.usuario).toLowerCase() && est === 'INACTIVO') fail_('No puede desactivar su propio usuario', 'VALIDATION');
  const r = usuarioRow_(u);
  r.sh.getRange(r.row, r.h.indexOf('Estado') + 1).setValue(est);
  const c = CacheService.getScriptCache();
  if (est === 'INACTIVO') c.put('REV_' + u, '1', CFG.SESSION_SECONDS); else c.remove('REV_' + u); // revoca sesiones abiertas
  audit_(s.usuario, 'USUARIO_' + est, 'usuarios', u, '');
  return { estado: est };
}
function usuariosRol_(p, s) {
  const rol = String(p.rol).toUpperCase(), u = String(p.usuario).toLowerCase();
  if (['ADMIN', 'OPERADOR', 'CONSULTA'].indexOf(rol) < 0) fail_('Rol inválido', 'VALIDATION');
  if (u === String(s.usuario).toLowerCase()) fail_('No puede cambiar su propio rol', 'VALIDATION');
  const r = usuarioRow_(u);
  r.sh.getRange(r.row, r.h.indexOf('Rol') + 1).setValue(rol);
  CacheService.getScriptCache().put('REV_' + u, '1', 60); // fuerza nuevo login para aplicar el rol
  audit_(s.usuario, 'USUARIO_ROL', 'usuarios', u, rol);
  return { rol: rol };
}
function usuariosPassword_(p, s) {
  try { cambiarPassword(p.usuario, p.password); } catch (e) { fail_(e.message, 'VALIDATION'); }
  CacheService.getScriptCache().put('REV_' + String(p.usuario).toLowerCase(), '1', 60);
  audit_(s.usuario, 'USUARIO_PASSWORD', 'usuarios', p.usuario, '');
  return { ok: true };
}

/**
 * Respaldo: copia la hoja de cálculo a VUCE_SYSTEM_FILES/_RESPALDOS y conserva las últimas 14.
 * Automatizar: Apps Script > Activadores > crearRespaldo > Según tiempo > Diario.
 * Recuperación: abrir la copia deseada, copiar su ID y guardarlo en Propiedades del script como SPREADSHEET_ID.
 */
function crearRespaldo() {
  const root = rootFolder_(), it = root.getFoldersByName('_RESPALDOS'), f = it.hasNext() ? it.next() : root.createFolder('_RESPALDOS');
  const name = 'VUCE_respaldo_' + Utilities.formatDate(new Date(), TZ, 'yyyyMMdd-HHmm');
  const copy = DriveApp.getFileById(getSS_().getId()).makeCopy(name, f), files = [], fi = f.getFiles();
  while (fi.hasNext()) files.push(fi.next());
  files.sort((a, b) => b.getDateCreated() - a.getDateCreated()).slice(14).forEach(x => x.setTrashed(true));
  return { nombre: name, url: copy.getUrl() };
}
