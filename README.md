# VUCE Demo v2 – Expediente único, flujo documental y torre de control

Frontend estático (HTML + Tailwind CDN + JS vanilla, responsive) · Backend Google Apps Script · BD Google Sheets · Archivos en Google Drive.

## 1. Backend
1. En su hoja de Google → **Extensiones > Apps Script**. Archivos (todos en `backend-appscript/`):
   `Code.gs`, `SchemaInitializer.gs`, `Expedientes.gs`, `Torre.gs`, `Verificacion.gs`, `Documentos.gs`, `Admin.gs` y `appsscript.json` (sin cambios de permisos respecto a la v1).
2. Ejecute **`inicializarSistema`**. Es idempotente y **migra una instalación v1**: añade las hojas/columnas nuevas, siembra plantillas, RACI, reglas y parámetros, y convierte sus expedientes existentes al nuevo flujo (sin borrar datos).
   Instalación nueva: el registro de ejecución muestra el usuario `admin` y su contraseña inicial. Opcional: `cargarDatosDemo`.
3. **Implementar > Administrar implementaciones > Editar > Nueva versión** (misma URL `/exec`).
4. (Recomendado) Activadores → `crearRespaldo` → diario.

## 2. Frontend
Pegue la URL `/exec` en `js/api.js` y sirva la carpeta (`python3 -m http.server 8080`). Con la v1 ya funcionando, reemplace toda la carpeta.

## 3. Flujo general (7 etapas) y compuertas
| Etapa | Para avanzar se exige |
|---|---|
| 1 Solicitud y recepción | Responsable asignado y ≥1 documento recibido |
| 2 Revisión | Sin observaciones → salta a Conformidad (con documentos de etapa ≤2 en «Conforme»); con observaciones → etapa 3 |
| 3 Observaciones y correcciones | Observaciones subsanadas/descartadas y documentos en conformidad |
| 4 Conformidad | Incluye el Documento Resolutivo (DR) si el expediente requiere permiso |
| 5 Preparación de declaración / DAM | N° de DAM registrado y Aviso de llegada en conformidad |
| 6 Seguimiento del despacho | Estatus «Entregado», DAM conforme y sin observaciones abiertas |
| 7 Cierre de operación | Solo ADMIN puede reabrir |
Estados del expediente (A1): Recibido · Por revisar · Observado · En subsanación · Conforme · Listo para siguiente etapa · Cerrado.
Estados por documento: Pendiente · Recibido · Por revisar · Observado · En subsanación · Conforme · No aplica.

## 4. Dónde va cada documento
Factura comercial, BL/AWB/CRT, packing list → etapa 1-2 (obligatorios) · Póliza de seguro, comprobante de pago, certificado de origen, otros sustentos → «cuando corresponda» ·
**Hoja Resumen del Documento Resolutivo (DR)** → etapa 4, obligatoria si hay permiso · **Aviso de llegada** → etapa 5 (se genera en el sistema) · **DAM** → etapa 6. Todo es configurable en Configuración › Plantillas.

## 5. Roles
ADMIN (todo, configuración, usuarios, respaldo) · OPERADOR (crear/editar, cargar, observar, avanzar, verificar, emitir) · CONSULTA (solo lectura).
Usuarios: pestaña Configuración › Usuarios (crear, cambiar rol/clave, **revocar acceso** con cierre inmediato de sesiones).

## Notas
- La verificación **no usa IA**: el personal captura valores + fuente y el sistema aplica reglas configurables; toda decisión (confirmar, falso positivo, corregida) es humana y queda registrada.
- La «Hoja de control de DR» es un resumen interno; **no reemplaza ni imita** la Hoja Resumen oficial de VUCE, que se carga como documento.
- Carpeta de Drive por expediente: `VUCE_SYSTEM_FILES/<N° de expediente>` (estable aunque la DAM se numere después).
- Datos bancarios y razón social del Aviso/comprobantes: `CFG` en `Code.gs` (tomados de sus documentos de muestra: confirmar).
- Recuperación: abrir la copia de `_RESPALDOS`, copiar su ID y guardarlo como propiedad `SPREADSHEET_ID`.
