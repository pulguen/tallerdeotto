# Taller de Otto · TDO-003 Seguridad y estabilidad

Rama `fix/tdo-003-seguridad-estabilidad` desde `efe1f06`.

TDO-003D.2 implementado sobre `bce0c4a` (TDO-003D.1), sin commit. PR #2 en borrador.
H-005 corregido. Los 15 minutos se cuentan desde la última actividad humana
de cualquier pestaña de la misma versión. Se guarda la hora en localStorage
o en una cookie si falla. Se sincroniza como máximo una vez por segundo durante
la actividad y se guarda el último evento al ocultar o cerrar. Antes de salir
se relee la hora compartida. Recargar y renovar JWT no reinician el plazo.

H-004 corregido. Cada login emite una versión pública que permanece al rotar.
Django comprueba la versión esperada al renovar y exige coincidencia al cerrar.
Axios compara versión y usuario, descarta respuestas anteriores y comprueba
tdo_revision al reanudar. BroadcastChannel y storage avisan sin datos de cuenta.
Web Locks ordena las operaciones entre pestañas cuando está disponible.

Axios mantiene el access en memoria (5 min), comparte la renovación y limita el reintento a
uno. Sólo repite escrituras ante rechazo explícito de JWT. Refresh HttpOnly
rotativo (7 días) con blacklist. GET /api/users/token/ prepara CSRF e indica
si hay cookie. Login, refresh y logout exigen CSRF. Desplegar ambos lados juntos.
El cierre local es inmediato. La marca tdo_closed bloquea la recuperación
tras un cierre sin red hasta un login válido o hasta que caduque (8 días).

TDO-003C resuelve el perfil antes de montar rutas privadas. Admin y superusuario
van a /admin, Staff a /mensajes y el resto al inicio.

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

- TDO-003D.2 pasó las 26 pruebas de `node --test tests/sessions.test.js` en
  tdofrontend, ESLint dirigido, build (aviso de tamaño) y git diff --check.
  H-005 se verificó con dos pestañas simuladas y reloj virtual. Backend intacto.
- En TDO-003D.1 pasaron previamente las 26 pruebas de Django en
  PostgreSQL 17.12 y también con SQLite aislada. H-004 validado de forma
  integrada en Chrome con Django y SQLite aislada.
- Sin conexión no se puede confirmar la revocación remota.

## Pendientes

- Probar la edición de la galería desde el panel con multimedia de prueba.
  Verificar posibles archivos huérfanos si falla la limpieza posterior al commit.
- Tras un redespliegue, comprobar que una imagen previa sigue en disco y abre
  por su URL. El comando de almacenamiento sólo comprueba el acceso actual.

Antes de publicar, revisar enlaces del pie y redes, exigir un medio de respuesta
en contacto y verificar la referencia opcional a `/api/servicios` de TDO-001.
Quedan pendientes el rediseño de portada, optimizar imágenes de remeras y
revisar textos, SEO y portafolio.
