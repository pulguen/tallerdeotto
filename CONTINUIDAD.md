# Taller de Otto · Preparación para publicar

**TDO-002B** — Rama `chore/tdo-002-consolidacion-inicial` desde `main`
(`b13b167`). Esta etapa abarca sólo AGENTS.md y CONTINUIDAD.md.

**TDO-001** — Relevamiento estático. React/Vite consume la API Django REST
con JWT para el sitio público y el panel de trabajos, mensajes, ingresos y gastos.
No se probó el funcionamiento. Revisar la referencia opcional a `/api/servicios`
sin ruta Django identificada.

**TDO-002A** — Se identificaron 11 archivos modificados y 5 nuevos.
Conservar los cambios locales. Tras la documentación, separar en commits el
verificador de almacenamiento, las guías de despliegue, la galería (API y
formulario juntos), la navegación y los destacados.

**Riesgos pendientes**

- SQLite sigue versionada pese a `.gitignore`. Excluirla de los commits.
  Git advierte conversiones de LF a CRLF en archivos de texto.
- Revisar permisos de imágenes y el borrado inmediato antes de guardar el
  formulario. Distinguir errores de la API de una lista vacía de destacados.
- `verify_media_storage` comprueba lectura y escritura local. Falta verificar
  que las imágenes persistan después de redesplegar.

## Portada y publicación

La portada se revisó en celular y escritorio el 13 de diciembre de 2026.
El rediseño sigue pendiente.

**Navegación** — Tienda y Remeras apuntan a /#tienda, Contacto a /#contacto.
Las demás categorías preparan consultas por WhatsApp. El frontend compila.
Falta probar la navegación en móvil y escritorio. Próximo paso propuesto para
la cabecera, «Diseño gráfico, desarrollo web y estampado en Zapala».

**Antes de publicar** — Corregir enlaces del pie y redes, pedir al menos un
medio de respuesta en contacto y probar la galería desde el panel. La portada
ya consulta los destacados reales.

**Después** — Optimizar las cuatro imágenes de remeras (unos 9 MB en total),
revisar textos, SEO y presentación del portafolio. No se confirmó un despliegue.
