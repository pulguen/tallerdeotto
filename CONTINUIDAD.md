# Taller de Otto · TDO-003 Seguridad y estabilidad

Rama `fix/tdo-003-seguridad-estabilidad` desde `efe1f06`.

TDO-003C implementado sobre `e5b755a` (TDO-003B), sin commit. El frontend
resuelve grupos e is_superuser desde users/me/ antes de montar rutas privadas.
Admin y superusuario van a /admin, Staff a /mensajes y el resto al inicio.
Cuenta permite salir desde páginas públicas. Logout envía el token y Django
borra la cookie con la firma compatible. La política de la API sigue vigente.

TDO-003B centralizó los permisos por grupo en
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

- TDO-003C pasó build (advertencia de tamaño), git diff --check y 9 pruebas
  de usuarios. Chrome con Django y SQLite en memoria cubrió siete perfiles,
  acceso directo, recarga, login, logout y menú a 390 y 1280 px. Con perfil
  demorado no aparecieron vistas privadas ni consultas restringidas indebidas.
- TDO-003B pasó Django check, 19 pruebas (13 previas) y git diff --check.
  Migración repetida desde la matriz anterior y dos migrate desde SQLite
  vacía en memoria con 3 grupos y 8 asignaciones para Admin. Sin cambios
  en SQLite ni multimedia reales. Falta validar PostgreSQL.
- Build correcto con advertencia de Vite por bundles mayores a 500 kB.
  Chrome a 390 y 1280 px con API simulada cubrió cancelación y reintento,
  navegación por teclado, contacto y destacados. No se enviaron mensajes.
- TDO-002H verificó los siete commits y `git diff --check` desde la base.

## Pendientes

- Probar la edición de la galería desde el panel con multimedia de prueba.
  Verificar posibles archivos huérfanos si falla la limpieza posterior al commit.
- Tras un redespliegue, comprobar que una imagen previa sigue en disco y abre
  por su URL. El comando de almacenamiento sólo comprueba el acceso actual.

Antes de publicar, revisar enlaces del pie y redes, exigir un medio de respuesta
en contacto y verificar la referencia opcional a `/api/servicios` de TDO-001.
Quedan pendientes el rediseño de portada, optimizar imágenes de remeras y
revisar textos, SEO y portafolio.
