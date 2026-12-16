# Taller de Otto

Respondé en español rioplatense, con explicaciones breves y concretas.
Conservá la identidad visual del Taller, la mascota y los cambios locales del usuario.

## Cómo trabajar

- Avanzá por tareas identificadas como TDO-XXX. Retomá los resultados vigentes
  sin repetir relevamientos generales.
- No hagas push ni merge sin autorización explícita.
- Si el pedido es «continuemos», leé CONTINUIDAD.md y comprobá el estado con
  `git status --short`. Si el pedido es específico, andá directo al área indicada.
- Usá `rg` y leé sólo los fragmentos necesarios. Consultá documentación histórica,
  logs o diffs amplios únicamente cuando hagan falta. El código actual tiene prioridad.
- Si se pide una revisión, priorizá hallazgos y propuestas. Si se pide implementar,
  completá el cambio y su verificación sin ampliar el alcance a otros pendientes.
- Reutilizá los procesos activos. Ajustá las validaciones al alcance del cambio y verificá el comportamiento
  afectado. Para cambios visuales, revisá móvil y escritorio. Repetí controles sólo
  si hubo cambios relevantes, fallos o dudas pendientes.
- Resumí el resultado, las pruebas y cualquier limitación. Evitá volcar logs,
  archivos completos o repetir el plan en cada respuesta.
- Al cerrar un avance que cambie el punto de partida, actualizá CONTINUIDAD.md
  reemplazando el estado anterior. Mantenelo breve, sin secretos ni historial de chat.

## Entorno local

- React y Vite en tdofrontend, CSS y Bootstrap. Desde esa carpeta,
  `npm run dev -- --host localhost` y `npm run build`.
- Django REST en tdobackend. Desde esa carpeta,
  `.\venv\Scripts\python.exe manage.py runserver 127.0.0.1:8001`.
  Vite redirige /api y /media a ese puerto. Salud del backend en /healthz/.
- Preservá la base local y las imágenes reales. Consultá DEPLOY.md para despliegue.
