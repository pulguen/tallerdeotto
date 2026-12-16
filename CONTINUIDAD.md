# Taller de Otto · Cierre de TDO-002

Rama `chore/tdo-002-consolidacion-inicial` desde `b13b167`. TDO-002A a
TDO-002G completadas. TDO-002H cierra la documentación. Sin push ni merge.

## Consolidación

- TDO-002A clasificó los cambios locales sin generar un commit.
- TDO-002B · `311825d` registró las instrucciones y la continuidad.
- TDO-002C · `675938f` retiró SQLite de Git. La base local sigue ignorada.
- TDO-002D · `f193e33` agregó `verify_media_storage` y `8db7b36` actualizó las guías.
- TDO-002E · `85b86e4` consolidó el guardado transaccional de la galería.
- TDO-002F · `0aae048` corrigió navegación, contacto y enlaces de WhatsApp.
- TDO-002G · `0a0bf3b` incorporó destacados reales, estados de consulta y reintento.

## Validaciones y límites

- Django check y verificación de almacenamiento temporal satisfactorios.
  Pasaron 7 pruebas de galería con base y archivos aislados. Se desconectó
  la señal de grupos únicamente en el proceso de pruebas.
- Build correcto con advertencia de Vite por bundles mayores a 500 kB.
  Chrome a 390 y 1280 px con API simulada cubrió cancelación y reintento,
  navegación por teclado, contacto y destacados. No se enviaron mensajes.
- TDO-002H verificó los siete commits y `git diff --check` desde la base.

## Próxima etapa · TDO-003

- Revisar la señal `post_migrate` de usuarios que falla por un `ContentType`
  ausente en una base nueva. Repetir las pruebas con la señal activa.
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
