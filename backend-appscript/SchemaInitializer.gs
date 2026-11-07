/**
 * VUCE Demo – Autoinicialización de hojas, cabeceras y datos base.
 * Ejecute inicializarSistema() UNA vez desde el editor (es idempotente).
 * Opcional: cargarDatosDemo() para sembrar registros de ejemplo.
 */
const SCHEMA = {
  // --- Hojas solicitadas ---
  USUARIOS: ['ID_Usuario', 'Usuario', 'Password_Hash', 'Rol', 'Estado'],
  CLIENTES: ['ID_Cliente', 'Nombre / Empresa', 'RUC / DNI', 'Teléfono', 'Correo', 'Fecha_Creacion'],
  CALENDARIO_LLEGADAS: ['ID_Evento', 'Cliente', 'Fecha de Llegada', 'Puerto', 'Estado', 'Referencia_Operacion'],
  REPORTE_VENTAS: ['N° de Orden', 'N° de Cliente', 'MOD', 'Vía', 'DAM', '¿Regularizado? Sí / No', 'N° de Manifiesto',
    'Canal que salió', 'Almacén', 'Monto CIF', 'AWB / BL', 'Agente de Carga', 'VoBo (Visto Bueno)', 'Fecha de Llegada',
    'Fecha de Levante', 'Fecha de Salida', 'Fecha Límite de Regularización', 'Documentos Entregados',
    'Carga Arribada / Pendiente', 'Observaciones'],
  SERVICIO_INTEGRAL: ['N° de Ítem', 'Cliente', 'DAM', 'N° de Seguro', 'Certificado de Origen', 'Tipo de Mercancía', 'Naviera',
    'Tipo de Contenedor', 'Vía', 'VoBo (Visto Bueno)', 'Nombre de la Nave', 'Conocimiento de Embarque (HBL/AWB)', 'CBM',
    'Peso Bruto', 'Contacto (Teléfono/Correo/Dirección)', 'Origen', 'Referencia del Partner', 'Tipo que se está utilizando',
    'Fecha de Zarpe (ETD)', 'Fecha de Llegada (ETA)', 'Fecha de Estatus', 'Estatus de la Carga (Entregado / No Entregado)',
    'Referencia (Google Drive URL/ID)', 'Reporte del Cliente', 'Observación',
    // --- ampliación v2 (expediente único y trazabilidad) ---
    'Etapa', 'Estado', 'Prioridad', 'Responsable', 'Régimen', 'Requiere permiso (Sí/No)', 'Contenedor', 'Proveedor', 'MBL', 'Bultos',
    'Almacén de destino', 'Puerto de embarque', 'Express Release', 'Operador portuario', 'Fecha de Recepción', 'Fecha Límite de Atención',
    'ATA (Llegada real)', 'Fecha de Cierre', 'Última Actualización'],
  PADRON_SUNAT_SIMULADO: ['RUC', 'Razon_Social', 'Estado_Contribuyente', 'Condicion_Domicilio', 'Ubigeo', 'Direccion'],
  // --- Hojas auxiliares (necesarias para correlativos, versiones de archivos y auditoría) ---
  COMPROBANTES: ['ID_Comprobante', 'Tipo', 'Serie', 'Numero', 'Fecha_Emision', 'Orden', 'RUC_Cliente', 'Cliente', 'Moneda',
    'Subtotal', 'IGV', 'Total', 'Hash_Simulado', 'Estado', 'Emitido_Por', 'Detalle_JSON'],
  DOCUMENTOS: ['ID_Documento', 'Operacion', 'Tipo_Documento', 'Nombre_Archivo', 'URL', 'File_ID', 'Version', 'Subido_Por', 'Fecha',
    'ID_Expediente', 'Vigente', 'Canal', 'Generado'],
  BITACORA: ['Fecha', 'Usuario', 'Accion', 'Entidad', 'ID', 'Detalle'],
  // --- Expediente, flujo y trazabilidad ---
  CHECKLIST_EXPEDIENTE: ['ID_Expediente', 'Tipo_Documento', 'Condición', 'Obligatorio', 'Etapa', 'Responsable', 'Estado', 'Fecha_Limite',
    'Fecha_Vencimiento', 'Versión_Vigente', 'Observación', 'Actualizado_Por', 'Fecha_Actualización'],
  OBSERVACIONES: ['ID_Observacion', 'ID_Expediente', 'Tipo_Documento', 'Campo', 'Motivo', 'Detalle', 'Propuesta_Correccion', 'Destinatario',
    'Severidad', 'Estado', 'Origen', 'Fecha_Limite', 'Creada_Por', 'Fecha_Creacion', 'Resuelta_Por', 'Fecha_Resolucion'],
  HITOS: ['Fecha', 'ID_Expediente', 'Tipo', 'Descripción', 'Etapa', 'Usuario'],
  PERMISOS: ['ID_Permiso', 'ID_Expediente', 'Entidad', 'Procedimiento (TUPA)', 'N° de DR', 'Código de Consulta', 'SUCE', 'Expediente de Entidad',
    'Fecha de Emisión', 'Fecha de Vencimiento', 'Solicitante (RUC)', 'Solicitante', 'Representante Legal', 'Estado', 'Observación'],
  ALERTAS: ['Clave', 'Estado', 'Atendida_Por', 'Fecha', 'Nota'],
  // --- Verificación documentaria por reglas (sin IA) ---
  VERIFICACION_CAMPOS: ['ID_Expediente', 'Documento', 'Campo', 'Valor', 'Fuente', 'Verificado_Por', 'Fecha'],
  REVISIONES: ['ID_Revision', 'ID_Expediente', 'ID_Regla', 'Regla', 'Campo', 'Documentos', 'Valor_A', 'Valor_B', 'Detalle', 'Severidad', 'Propuesta',
    'Decisión', 'Motivo_Decisión', 'Decidido_Por', 'Fecha_Decisión', 'Fecha_Detección', 'ID_Observacion'],
  // --- Configuración (solo ADMIN) ---
  PLANTILLAS_DOC: ['ID_Plantilla', 'Vía', 'Tipo_Documento', 'Condición', 'Etapa', 'Responsable_Rol', 'Plazo_Días', 'Descripción'],
  MATRIZ_RACI: ['ID_Raci', 'Etapa', 'Documento / Actividad', 'R (Responsable)', 'A (Aprueba)', 'C (Consultado)', 'I (Informado)'],
  REGLAS_VALIDACION: ['ID_Regla', 'Nombre', 'Campo', 'Campo_B', 'Tipo', 'Documento_A', 'Documento_B', 'Tolerancia', 'Severidad', 'Activa', 'Propuesta_Correccion'],
  PARAMETROS: ['ID_Parametro', 'Clave', 'Valor', 'Descripción']
};

const PADRON_SEED = [
  ['20600589092', 'DETALLES VALENTINA E.I.R.L.', 'ACTIVO', 'HABIDO', '150117', 'AV. EL TREBOL NRO. 7191 URB. EL TREBOL II ETAPA LOS OLIVOS - LIMA - LIMA'],
  ['20602228810', 'M & V GRUPO LOGISTICO S.A.C.', 'ACTIVO', 'HABIDO', '070101', 'CAL. ALFONSO UGARTE NRO. 262 INT. 10 URB. JORGE CHAVEZ ET. UNO CALLAO'],
  ['20601758688', 'SOUTHCARGO PERU S.A.C.', 'ACTIVO', 'HABIDO', '150120', 'CALLE MANUEL UGARTE Y MOSCOSO 991 OF. 201 MAGDALENA DEL MAR - LIMA'],
  ['20100000009', 'EMPRESA DEMO NO HABIDA S.A.C.', 'ACTIVO', 'NO HABIDO', '150101', 'DIRECCION DEMO - LIMA'],
  ['20100000017', 'EMPRESA DEMO DE BAJA S.A.C.', 'BAJA DEFINITIVA', 'NO HABIDO', '150101', 'DIRECCION DEMO - LIMA']
];

function inicializarSistema() {
  const ss = getSS_();
  const report = Object.keys(SCHEMA).map(n => ensureSheet_(ss, n, SCHEMA[n]));
  ['Hoja 1', 'Hoja1', 'Sheet1'].forEach(n => {
    const s = ss.getSheetByName(n);
    if (s && s.getLastRow() <= 1 && ss.getSheets().length > 1) ss.deleteSheet(s);
  });
  ensurePepper_();
  seedPadron_();
  seedConfig_();
  migrarExpedientes_();
  completarDemoV2_();
  rootFolder_(); // crea VUCE_SYSTEM_FILES si no existe
  if (!readAll_('USUARIOS').length) {
    const pwd = 'Vu' + Utilities.getUuid().replace(/-/g, '').slice(0, 10) + '#9';
    crearUsuario('admin', pwd, 'ADMIN');
    report.push('USUARIO INICIAL  >>>  admin  /  ' + pwd + '   (guárdela y cambie con cambiarPassword)');
  }
  Logger.log(report.join('\n'));
}

function ensureSheet_(ss, name, headers) {
  let sh = ss.getSheetByName(name), msg = name + ': ';
  if (!sh) { sh = ss.insertSheet(name); msg += 'creada'; } else msg += 'existente';
  const lastCol = sh.getLastColumn();
  const current = lastCol ? sh.getRange(1, 1, 1, lastCol).getValues()[0].map(String) : [];
  const missing = headers.filter(h => current.indexOf(h) < 0);
  if (!current.length) sh.getRange(1, 1, 1, headers.length).setValues([headers]);
  else if (missing.length) sh.getRange(1, lastCol + 1, 1, missing.length).setValues([missing]);
  const cols = sh.getLastColumn();
  sh.getRange(1, 1, 1, cols).setFontWeight('bold').setBackground('#1e3a8a').setFontColor('#ffffff');
  sh.setFrozenRows(1);
  if (sh.getMaxRows() < 2) sh.insertRowsAfter(1, 100);
  sh.getRange(2, 1, sh.getMaxRows() - 1, cols).setNumberFormat('@'); // texto plano: evita fechas/fórmulas auto-interpretadas
  return msg + (missing.length && current.length ? ' | cabeceras añadidas: ' + missing.join(', ') : ' | cabeceras OK');
}

function ensurePepper_() {
  const p = PropertiesService.getScriptProperties();
  if (!p.getProperty('PEPPER')) p.setProperty('PEPPER', Utilities.getUuid() + Utilities.getUuid());
}

function seedPadron_() {
  const have = readAll_('PADRON_SUNAT_SIMULADO').map(r => r.RUC);
  PADRON_SEED.filter(r => have.indexOf(r[0]) < 0).forEach(r => appendObj_('PADRON_SUNAT_SIMULADO', {
    RUC: r[0], Razon_Social: r[1], Estado_Contribuyente: r[2], Condicion_Domicilio: r[3], Ubigeo: r[4], Direccion: r[5]
  }));
}

function seedConfig_() {
  const put = (sheet, prefix, rows, keys) => {
    if (readAll_(sheet).length) return;
    rows.forEach((r, i) => { const o = {}; o[SCHEMA[sheet][0]] = prefix + ('0000' + (i + 1)).slice(-4); keys.forEach((k, j) => (o[k] = r[j])); appendObj_(sheet, o); });
  };
  const E = STAGES, OP = 'Operador de comercio exterior';
  const plant = [];
  [['Marítima', 'Bill of Lading (BL/HBL)'], ['Aérea', 'Air Waybill (AWB)'], ['Terrestre', 'Carta Porte (CRT)']].forEach(v => [
    ['Factura Comercial', 'SIEMPRE', E[0], OP, 2, 'Factura del proveedor: Incoterm, importes, moneda y descripción'],
    [v[1], 'SIEMPRE', E[0], OP, 2, 'Documento de transporte (borrador y definitivo)'],
    ['Packing List', 'SIEMPRE', E[0], OP, 2, 'Lista de empaque: bultos, pesos y volumen'],
    ['Póliza de Seguro', 'OPCIONAL', E[0], OP, 0, 'Cuando corresponda'],
    ['Comprobante de Pago', 'OPCIONAL', E[0], OP, 0, 'Sustento del pago al proveedor, cuando corresponda'],
    ['Certificado de Origen', 'OPCIONAL', E[0], OP, 0, 'Cuando se invoque preferencia arancelaria'],
    [TIPO_DR, 'PERMISO', E[3], OP, 0, 'Documento Resolutivo de la entidad (DIGESA, SENASA, etc.) emitido vía VUCE; requerido antes de numerar la DAM'],
    [TIPO_AVISO, 'SIEMPRE', E[4], OP, 0, 'Emitido por M&V al arribo de la nave; permite endose del BL y pago de cargos'],
    ['DAM', 'SIEMPRE', E[5], 'Agente de aduana', 0, 'Declaración numerada y sus sustentos'],
    ['Otros sustentos', 'OPCIONAL', E[0], OP, 0, 'Cualquier otro sustento requerido']
  ].forEach(r => plant.push([v[0]].concat(r))));
  put('PLANTILLAS_DOC', 'PLA', plant, ['Vía', 'Tipo_Documento', 'Condición', 'Etapa', 'Responsable_Rol', 'Plazo_Días', 'Descripción']);
  put('MATRIZ_RACI', 'RAC', [
    [E[0], 'Recepción de documentos del cliente', OP, 'Jefe de operaciones', 'Cliente', 'Gerencia'],
    [E[1], 'Revisión documental (factura, BL/AWB, packing)', OP, 'Jefe de operaciones', 'Agente de aduana', 'Cliente'],
    [E[2], 'Envío de observaciones a cliente/proveedor', OP, 'Jefe de operaciones', 'Cliente / Proveedor', 'Gerencia'],
    [E[3], 'Conformidad documental', 'Jefe de operaciones', 'Gerencia', 'Agente de aduana', 'Cliente'],
    [E[4], 'Emisión de Aviso de llegada y endose', OP, 'Jefe de operaciones', 'Agente de aduana', 'Cliente'],
    [E[4], 'Preparación y numeración de la DAM', 'Agente de aduana', 'Jefe de operaciones', OP, 'Cliente'],
    [E[5], 'Seguimiento de canal, levante y entrega', OP, 'Jefe de operaciones', 'Agente de aduana / Transportista', 'Cliente'],
    [E[6], 'Cierre y archivo del expediente', 'Jefe de operaciones', 'Gerencia', OP, 'Cliente']
  ], ['Etapa', 'Documento / Actividad', 'R (Responsable)', 'A (Aprueba)', 'C (Consultado)', 'I (Informado)']);
  const F = VD.F, T = VD.T, P = VD.P, C = VD.C;
  put('REGLAS_VALIDACION', 'REG', [
    ['Incoterm obligatorio en la factura', 'Incoterm', '', 'OBLIGATORIO', F, '', 0, 'Alta', 'Sí', 'Solicitar al proveedor una factura con el Incoterm declarado (p. ej. FOB, CIF).'],
    ['Número de factura obligatorio', 'Número', '', 'OBLIGATORIO', F, '', 0, 'Alta', 'Sí', 'Solicitar la factura con su numeración.'],
    ['Fecha de factura obligatoria', 'Fecha', '', 'OBLIGATORIO', F, '', 0, 'Media', 'Sí', 'Solicitar la factura con fecha de emisión legible.'],
    ['Moneda obligatoria en la factura', 'Moneda', '', 'OBLIGATORIO', F, '', 0, 'Alta', 'Sí', 'Solicitar que la factura indique la moneda.'],
    ['Importe total obligatorio en la factura', 'Importe Total', '', 'OBLIGATORIO', F, '', 0, 'Alta', 'Sí', 'Solicitar la factura con el importe total.'],
    ['Descripción de la mercancía obligatoria', 'Descripción', '', 'OBLIGATORIO', F, '', 0, 'Alta', 'Sí', 'Solicitar descripción comercial suficiente de la mercancía.'],
    ['Consignatario coincide (factura vs transporte)', 'Consignatario', '', 'IGUAL', F, T, 0, 'Alta', 'Sí', 'Solicitar la corrección del consignatario en el documento que no coincide.'],
    ['Peso bruto (factura vs transporte)', 'Peso Bruto', '', 'NUMERICO', F, T, 1, 'Media', 'Sí', 'Confirmar con el proveedor el peso bruto real; las diferencias pueden originar observaciones.'],
    ['Peso bruto (packing vs transporte)', 'Peso Bruto', '', 'NUMERICO', P, T, 1, 'Media', 'Sí', 'Confirmar el peso bruto con el proveedor o la naviera.'],
    ['Bultos (packing vs transporte)', 'Bultos', '', 'NUMERICO', P, T, 0, 'Alta', 'Sí', 'Aclarar el número de bultos con el proveedor o la naviera.'],
    ['Bultos (factura vs packing)', 'Bultos', '', 'NUMERICO', F, P, 0, 'Media', 'Sí', 'Aclarar el número de bultos con el proveedor.'],
    ['Unidades (factura vs packing)', 'Cantidad', '', 'NUMERICO', F, P, 0, 'Alta', 'Sí', 'Solicitar conciliar cantidades entre factura y packing list.'],
    ['Volumen (packing vs transporte)', 'Volumen (CBM)', '', 'NUMERICO', P, T, 2, 'Baja', 'Sí', 'Confirmar el volumen con el proveedor o la naviera.'],
    ['Importe de factura vs comprobante de pago', 'Importe Total', '', 'NUMERICO', F, C, 0, 'Media', 'Sí', 'Verificar el pago con el cliente (pagos parciales o gastos bancarios).'],
    ['Moneda de factura vs comprobante de pago', 'Moneda', '', 'IGUAL', F, C, 0, 'Media', 'Sí', 'Verificar la moneda del pago con el cliente.'],
    ['Fecha de factura no posterior al transporte', 'Fecha', '', 'FECHA_MENOR_IGUAL', F, T, 0, 'Media', 'Sí', 'Verificar fechas de emisión y embarque con el proveedor.'],
    ['El pago referencia la factura', 'Número', 'Referencia', 'CONTIENE', F, C, 0, 'Baja', 'Sí', 'Solicitar el sustento de pago con la referencia correcta.'],
    ['Referencia de transporte (factura vs transporte)', 'Referencia de Transporte', '', 'CONTIENE', F, T, 0, 'Media', 'Sí', 'Confirmar contenedor/nave/BL con el proveedor.']
  ], ['Nombre', 'Campo', 'Campo_B', 'Tipo', 'Documento_A', 'Documento_B', 'Tolerancia', 'Severidad', 'Activa', 'Propuesta_Correccion']);
  put('PARAMETROS', 'PAR', [
    ['DIAS_POR_VENCER', '3', 'Días de anticipación para semáforo amarillo (plazos y observaciones)'],
    ['DIAS_ETA_PROXIMA', '7', 'Días para considerar «arribo próximo»'],
    ['DIAS_VIGENCIA_DOC', '30', 'Días de anticipación para avisar el vencimiento de permisos/pólizas']
  ], ['Clave', 'Valor', 'Descripción']);
}

/** Datos de ejemplo (fechas relativas a hoy). Basados en la operación TMSE3585286 de sus documentos de muestra. */
function cargarDatosDemo() {
  if (readAll_('CLIENTES').length) { Logger.log('Ya existen clientes; no se cargó la demo.'); return; }
  appendObj_('CLIENTES', { ID_Cliente: 'CLI0001', 'Nombre / Empresa': 'DETALLES VALENTINA E.I.R.L.', 'RUC / DNI': '20600589092', Fecha_Creacion: todayStr_() });
  appendObj_('CLIENTES', { ID_Cliente: 'CLI0002', 'Nombre / Empresa': 'EMPRESA DEMO NO HABIDA S.A.C.', 'RUC / DNI': '20100000009', Fecha_Creacion: todayStr_() });
  appendObj_('CALENDARIO_LLEGADAS', { ID_Evento: 'EVT0001', Cliente: 'DETALLES VALENTINA E.I.R.L.', 'Fecha de Llegada': todayStr_(9), Puerto: 'CALLAO', Estado: 'En tránsito', Referencia_Operacion: 'ITM0001' });
  appendObj_('CALENDARIO_LLEGADAS', { ID_Evento: 'EVT0002', Cliente: 'DETALLES VALENTINA E.I.R.L.', 'Fecha de Llegada': todayStr_(2), Puerto: 'CALLAO', Estado: 'Programado', Referencia_Operacion: 'ITM0002' });
  appendObj_('REPORTE_VENTAS', {
    'N° de Orden': 'ORD0001', 'N° de Cliente': 'CLI0001', MOD: '10 - Importación para el consumo', 'Vía': 'Marítima', DAM: '118-2026-10-000001',
    '¿Regularizado? Sí / No': 'No', 'Canal que salió': 'Naranja', 'Almacén': 'FARGOLINE S.A.', 'Monto CIF': '30094.30', 'AWB / BL': 'TMSE3585286',
    'Agente de Carga': 'M & V GRUPO LOGISTICO S.A.C.', 'VoBo (Visto Bueno)': 'Sí', 'Fecha de Llegada': todayStr_(-6), 'Fecha de Levante': todayStr_(-4),
    'Fecha Límite de Regularización': todayStr_(3), 'Documentos Entregados': 'Factura, BL, Packing list', 'Carga Arribada / Pendiente': 'Arribada', Observaciones: 'DAM ficticia de demostración'
  });
  // --- Expediente 1: operación de muestra (los datos v2 se completan en completarDemoV2_) ---
  appendObj_('SERVICIO_INTEGRAL', {
    'N° de Ítem': 'ITM0001', Cliente: 'DETALLES VALENTINA E.I.R.L.', 'Tipo de Mercancía': 'Juguetes: coches, muebles y accesorios de muñecas', Naviera: 'EVERGREEN LINE',
    'Tipo de Contenedor': '40HQ', 'Vía': 'Marítima', 'VoBo (Visto Bueno)': 'Pendiente', 'Nombre de la Nave': 'EVER LUCKY V.078E', 'Conocimiento de Embarque (HBL/AWB)': 'TMSE3585286',
    CBM: '56.9', 'Peso Bruto': '6748.2', Origen: 'NINGBO, CHINA', 'Referencia del Partner': 'MIM2025-0026', 'Tipo que se está utilizando': 'FCL',
    'Fecha de Zarpe (ETD)': todayStr_(-30), 'Fecha de Llegada (ETA)': todayStr_(9), 'Fecha de Estatus': todayStr_(), [K_EST]: 'No Entregado',
    Observación: 'Operación de ejemplo basada en documentos de muestra'
  });
  migrarExpedientes_();
  completarDemoV2_();
  // --- Expediente 2: recién recibido, con datos incompletos (se verá «información no disponible») ---
  appendObj_('SERVICIO_INTEGRAL', { 'N° de Ítem': 'ITM0002', Cliente: 'DETALLES VALENTINA E.I.R.L.', 'Vía': 'Aérea', Etapa: STAGES[0], Estado: 'Recibido', Prioridad: 'Media',
    'Requiere permiso (Sí/No)': 'No', [K_EST]: 'No Entregado', 'Fecha de Recepción': todayStr_(-1), 'Última Actualización': nowStr_() });
  expSyncChecklist_('ITM0002', 'demo');
  appendObj_('HITOS', { Fecha: todayStr_(-1) + ' 15:00:00', ID_Expediente: 'ITM0002', Tipo: 'Etapa', 'Descripción': 'Expediente creado', Etapa: STAGES[0], Usuario: 'demo' });
  expRecalc_('ITM0001'); expRecalc_('ITM0002');
  Logger.log('Datos demo cargados.');
}

/** Convierte expedientes creados con la v1 al modelo v2 (etapa, estado, checklist, hito inicial). Idempotente. */
function migrarExpedientes_() {
  readAll_('SERVICIO_INTEGRAL').forEach(e => {
    if (e.Etapa) return;
    const id = e[K_ID];
    setExp_(e, { Etapa: STAGES[0], Estado: 'Recibido', Prioridad: e.Prioridad || 'Media', 'Fecha de Recepción': e['Fecha de Recepción'] || todayStr_(),
      'Vía': e['Vía'] || 'Marítima', 'Última Actualización': nowStr_() });
    expSyncChecklist_(id, 'migración');
    hito_(id, 'Etapa', 'Expediente migrado al nuevo flujo', 'migración', STAGES[0]);
    expRecalc_(id);
  });
}

/** Completa el expediente de ejemplo ITM0001 (datos v2, permiso, checklist y captura de verificación). Solo si es el ejemplo y aún no se completó. */
function completarDemoV2_() {
  const e = readAll_('SERVICIO_INTEGRAL').find(x => x[K_ID] === 'ITM0001');
  if (!e || !/documentos de muestra/.test(e['Observación'] || '') || readAll_('VERIFICACION_CAMPOS').some(v => v.ID_Expediente === 'ITM0001')) return;
  setExp_(e, { Etapa: STAGES[1], Estado: 'Por revisar', Prioridad: 'Alta', Responsable: 'admin', 'Régimen': '10 - Importación para el consumo', 'Requiere permiso (Sí/No)': 'Sí',
    Contenedor: 'EITU9325079', Proveedor: 'DECUEVAS TOYS, S.L.', MBL: 'EGLV143568801475', Bultos: '454', 'Almacén de destino': 'FARGOLINE S.A.', 'Puerto de embarque': 'NINGBO',
    'Express Release': 'Sí', 'Operador portuario': 'EVERGREEN LINE', 'Fecha de Recepción': todayStr_(-8), 'Fecha Límite de Atención': todayStr_(10), 'Última Actualización': nowStr_() });
  expSyncChecklist_('ITM0001', 'demo');
  readAll_('HITOS').filter(h => h.ID_Expediente === 'ITM0001').forEach(h => updRow_('HITOS', h, { Fecha: todayStr_(-8) + ' 09:00:00' }));
  appendObj_('HITOS', { Fecha: todayStr_(-6) + ' 10:30:00', ID_Expediente: 'ITM0001', Tipo: 'Etapa', 'Descripción': 'Avanza a «Revisión»', Etapa: STAGES[1], Usuario: 'demo' });
  const sl = t => slotsOf_('ITM0001').find(x => x.Tipo_Documento === t);
  ['Factura Comercial', 'Bill of Lading (BL/HBL)', 'Packing List'].forEach(t => updRow_(CK, sl(t), { Estado: 'Por revisar' }));
  updRow_(CK, sl('Comprobante de Pago'), { Estado: 'Recibido' });
  appendObj_('PERMISOS', { ID_Permiso: 'PER0001', ID_Expediente: 'ITM0001', Entidad: 'DIGESA', 'Procedimiento (TUPA)': 'TUPA 41 · Autorización Sanitaria para la importación de Juguetes y/o Útiles de Escritorio',
    'N° de DR': '2025439388', 'Código de Consulta': '82404978', SUCE: '2025400188', 'Expediente de Entidad': '54020-2025-AIJU', 'Fecha de Emisión': '2025-07-09',
    'Fecha de Vencimiento': '2027-07-09', 'Solicitante (RUC)': '20600589092', Solicitante: 'DETALLES VALENTINA E.I.R.L.', Estado: 'Vigente', 'Observación': 'Vigencia de 2 años desde la notificación (confirmar fecha exacta)' });
  permisoSync_(readAll_('PERMISOS')[0], 'demo');
  const vals = [
    [VD.F, 'Emisor', 'DeCuevas Toys, S.L.', 'Factura 2025FOB-7, encabezado'], [VD.F, 'Consignatario', 'DETALLES VALENTINA EIRL', 'Factura: dirección de facturación'],
    [VD.F, 'Fecha', '2025-06-16', 'Factura: cuadro FECHA'], [VD.F, 'Número', '2025FOB-7', 'Factura: cuadro FACTURA'], [VD.F, 'Descripción', 'Coches, sillas, camas y armarios de muñecas', 'Factura: detalle'],
    [VD.F, 'Cantidad', '1702', 'Suma de las líneas del detalle'], [VD.F, 'Bultos', '454', 'Factura: BULTOS'], [VD.F, 'Peso Bruto', '6620.126', 'Factura: PESO'],
    [VD.F, 'Volumen (CBM)', '56.7412', 'Factura: VOLUMEN'], [VD.F, 'Incoterm', '', 'No consta en la factura'], [VD.F, 'Importe Total', '25744.30', 'Factura: TOTAL US$'],
    [VD.F, 'Moneda', 'USD', 'Factura: TOTAL US$'], [VD.F, 'Referencia de Transporte', 'EITU9325079', 'Factura: nota en rojo'],
    [VD.T, 'Emisor', 'YQN TRIMAN LOGISTICS CO., LTD', 'BL: encabezado'], [VD.T, 'Consignatario', 'DETALLES VALENTINA E.I.R.L.', 'BL: Consignee'], [VD.T, 'Fecha', '2025-06-20', 'Aviso de llegada: F. ZARPE'],
    [VD.T, 'Número', 'TMSE3585286', 'BL: HB/L No'], [VD.T, 'Descripción', 'Doll stroller, wooden bed, wooden wardrobe', 'BL: Description of goods'], [VD.T, 'Bultos', '454', 'BL: No. of packages'],
    [VD.T, 'Peso Bruto', '6748.2', 'BL: Gross weight'], [VD.T, 'Volumen (CBM)', '56.9', 'BL: Measurement'], [VD.T, 'Referencia de Transporte', 'EITU9325079 / EMCQYD0464 / 40HQ', 'BL: línea de contenedor'],
    [VD.P, 'Emisor', 'DeCuevas Toys, S.L.', 'Albarán: encabezado'], [VD.P, 'Consignatario', 'DETALLES VALENTINA E.I.R.L.', 'Albarán: dirección de envío'], [VD.P, 'Fecha', '2025-06-16', 'Albarán: FECHA'],
    [VD.P, 'Número', '2025FOB-7', 'Albarán: ALBARÁN N°'], [VD.P, 'Descripción', 'Coches, sillas, camas y armarios de muñecas', 'Albarán: detalle'], [VD.P, 'Cantidad', '1702', 'Albarán: columna Cant.'],
    [VD.P, 'Bultos', '454', 'Albarán: total (pág. 2)'], [VD.P, 'Peso Bruto', '6748.20', 'Albarán: total (pág. 2)'], [VD.P, 'Volumen (CBM)', '56.94', 'Albarán: total (pág. 2)'],
    [VD.P, 'Referencia de Transporte', 'EITU9325079', 'Albarán: pág. 2'],
    [VD.C, 'Fecha', '2025-06-23', 'Transferencia: fecha y hora'], [VD.C, 'Número', '8744441', 'Transferencia: N° de operación'], [VD.C, 'Importe Total', '25744.30', 'Transferencia: importe'],
    [VD.C, 'Moneda', 'USD', 'Transferencia: DÓLARES'], [VD.C, 'Referencia', 'FACTURA 2025FOB-7', 'Transferencia: referencia']
  ];
  vals.forEach(v => appendObj_('VERIFICACION_CAMPOS', { ID_Expediente: 'ITM0001', Documento: v[0], Campo: v[1], Valor: v[2], Fuente: v[3], Verificado_Por: 'demo', Fecha: nowStr_() }));
  expRecalc_('ITM0001');
}
