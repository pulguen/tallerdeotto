# Taller de Otto · TDO-003 Seguridad y estabilidad

Rama `fix/tdo-003-seguridad-estabilidad` desde `efe1f06`.

TDO-003B implementado sobre `a8e22be`, sin commit. La API usa grupos en
`apps/common`. Trabajos y etiquetas admiten lectura pública y escritura Admin.
Contacto admite creación pública, gestión Staff/Admin y configuración Admin.
Finanzas sólo Admin. El superusuario tiene acceso completo y uso exclusivo
del sitio técnico `/admin/`. El registro exige contraseña y asigna Cliente.
Cada cuenta sólo puede editar su perfil, sin modificar privilegios.

Se conserva post_migrate de TDO-003A. Al desplegar, aplicar la migración
`users.0002_remove_legacy_income_permissions` para retirar cuatro asignaciones
heredadas de ingresos. La reversión no vuelve a concederlas.

## Consolidación

- TDO-002A clasificó los cambios locales sin generar un commit.
- TDO-002B · `311825d` registró las instrucciones y la continuidad.
- TDO-002C · `675938f` retiró SQLite de Git. La base local sigue ignorada.
- TDO-002D · `f193e33` agregó `verify_media_storage` y `8db7b36` actualizó las guías.
- TDO-002E · `85b86e4` consolidó el guardado transaccional de la galería.
- TDO-002F · `0aae048` corrigió navegación, contacto y enlaces de WhatsApp.
- TDO-002G · `0a0bf3b` incorporó destacados reales, estados de consulta y reintento.
- TDO-002I · PR #1. Las etiquetas son de lectura pública y escritura para Admin
  o superusuario. Omitir `tag_ids` conserva asociaciones. Para vaciarlas enviar
  una lista vacía en JSON o el texto `[]` en multipart. Los IDs inválidos dan 400.

## Validaciones y límites

- TDO-003B pasó Django check, 19 pruebas (13 previas) y git diff --check.
  Migración repetida desde la matriz anterior y dos migrate desde SQLite
  vacía en memoria con 3 grupos y 8 asignaciones para Admin. Sin cambios
  en SQLite ni multimedia reales. Falta validar PostgreSQL.
- Build correcto con advertencia de Vite por bundles mayores a 500 kB.
  Chrome a 390 y 1280 px con API simulada cubrió cancelación y reintento,
  navegación por teclado, contacto y destacados. No se enviaron mensajes.
- TDO-002H verificó los siete commits y `git diff --check` desde la base.

## Pendientes

- Validar permisos del panel y la API con usuarios reales de prueba. La gestión
  de trabajos exige grupo Admin o superusuario. Staff por sí solo no alcanza.
- Probar frontend y backend juntos, incluida la galería desde el panel.
  Verificar posibles archivos huérfanos si falla la limpieza posterior al commit.
- Tras un redespliegue, comprobar que una imagen previa sigue en disco y abre
  por su URL. El comando de almacenamiento sólo comprueba el acceso actual.

Antes de publicar, revisar enlaces del pie y redes, exigir un medio de respuesta
en contacto y verificar la referencia opcional a `/api/servicios` de TDO-001.
Quedan pendientes el rediseño de portada, optimizar imágenes de remeras y
revisar textos, SEO y portafolio.
