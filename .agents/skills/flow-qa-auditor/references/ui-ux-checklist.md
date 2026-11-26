# Checklist Visual, de Consistencia y UX — TACS "404 Sol not found"

Referencia para el **Paso 3** de `flow-qa-auditor`. Alineada con `frontend/AGENTS.md` y `frontend/src/index.css`.

---

## 1. Sistema de Diseño y Colores
- **Stack y base visual:** React 19 + Tailwind CSS v4 sobre `bg-gray-50 text-gray-900` (`MainLayout` con barra superior consistente).
- **Paleta oficial (`frontend/src/index.css`):**
  - Primario: `indigo-600` (hover `indigo-700`, foco `ring-indigo-500`) — botones principales (`.btn-primary`), navbar y acentos activos.
  - Secundario: `.btn-secondary` (`bg-white text-gray-700 border-gray-300`).
  - Destructivo / peligro: `red-600` (`.btn-danger`) — cancelar actividad, eliminar, alertas críticas.
  - Tarjetas: `.card` (`bg-white rounded-xl shadow-sm border-gray-100`).
- **Semántica de colores coherente:**
  - Éxito / clima favorable / proveedor `OK` / actividad `CONFIRMADA`: tonos verdes (`green-100`/`green-800`).
  - Advertencia / fallback activo / proveedor `DEGRADADO` / `PROPUESTA` / votación abierta: tonos amarillos/ámbar (`yellow-100`/`yellow-800`).
  - Error / proveedor `CAIDO` / `CANCELADA` / validación fallida: tonos rojos (`red-100`/`red-800`).
  - **Red flag:** contraste ilegible (texto claro sobre fondo claro), badges con colores distintos para el mismo estado en `/activities`, `/my-activities` y `/activities/:id`.

## 2. Errores Visuales y de Contenido
- Cero texto `null`, `undefined`, `NaN`, `[object Object]`.
- Métricas o límites climáticos opcionales no configurados muestran `"No definido"` en vez de `"0"`.
- Inputs numéricos permiten borrar completamente el valor sin forzar prefijos como `"04"`.
- Fechas y horarios en **español (Argentina)** y formato consistente (`dd/MM/yyyy`, hora `America/Argentina/Buenos_Aires`, sin desfase de 3 horas en pronósticos legacy).
- Acciones coherentes con la máquina de estados: por ejemplo, el botón *"Cancelar actividad"* **no** aparece en actividades `FINALIZADA` ni `CANCELADA`; si hay una votación cerrada, se permite abrir otra directamente sin tener que eliminar la anterior.
- Sin imágenes/íconos rotos ni errores técnicos crudos (`ProblemDetail` JSON crudo o mensajes falsos como *"Actividad no encontrada"* ante un `500`/red).

## 3. Interacción, Feedback y Estados
- **Feedback claro:** toda acción (crear actividad, sumarse/bajarse, cambiar proveedor de clima, votar, cerrar votación, cancelar) muestra confirmación o error visible y actualiza la UI sin obligar a recargar manualmente (ej. al cerrar votación se actualiza fecha y estado de inmediato).
- **Banner de resiliencia (Entrega 4):** cuando se activa el fallback (`fallbackActivo: true`) o degradación controlada (`degradado: true`), el banner informa la situación con claridad sin romper el detalle de la actividad ni sus votaciones.
- **Notificaciones (campanita):** muestra contador real, no marca como leídas notificaciones que el usuario no vio, y no confunde un error de carga con *"No tenés notificaciones"*.
- **Estados vacíos:** listas vacías muestran un mensaje amigable.
- **Modales y overlays:** visibles por encima de la navbar y de mapas Leaflet (`z-index` correcto), cerrables con botón/Cancelar/Escape.

## 4. Layout, Responsive y Accesibilidad (WCAG 2.1 AA)
- **Desktop y Mobile (`~375px`):**
  - Sin scroll horizontal involuntario en el viewport.
  - Navbar, selector de proveedor de clima (`WEATHER_API` / `LEGACY`), campanita, cards y tablas de `/admin/estadisticas` no se solapan ni se recortan (tablas anchas con `overflow-x-auto`).
- **Accesibilidad básica:**
  - Foco visible (`focus:ring-2`).
  - Botones de solo ícono (campanita, cerrar modal) con `aria-label` o título accesible.

## 5. Mapas Leaflet
- Contenedor de mapa con altura visible (no colapsado a `0px`).
- Tiles cargados correctamente, pin/selección de coordenadas funcional y sin solapar dropdowns o modales.
