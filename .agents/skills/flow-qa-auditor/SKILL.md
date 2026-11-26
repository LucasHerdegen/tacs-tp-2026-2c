---
name: flow-qa-auditor
description: >-
  Audits any TACS ("404 Sol not found") user flow, use case, screen, or feature end-to-end
  as a strict QA reviewer without needing reminders. Automatically covers happy path,
  failure/validation paths (front + back), RBAC security (401/403), zero raw errors on screen
  or console, visual/color/UX consistency, and backend/legacy-clima health checks. Runs in
  audit-only mode: reports findings with severity and proposes concrete fixes that require
  manual user approval before editing code. Supports both Cloud (Netlify + Render) and Local
  (Docker Compose). Use whenever the user asks to test, review, verify, or QA a use case,
  flow, screen, form, or feature (e.g., "probá el caso de uso X", "probá el flujo X en la nube",
  "auditá esta pantalla", "testeá...").
---

# Auditor QA de Flujos End-to-End (TACS — "404 Sol not found")

Protocolo estricto y reproducible para probar cualquier caso de uso, flujo o pantalla de **404 Sol not found** de punta a punta.

> **Regla de Oro — Modo Solo Auditoría:**
> Durante la auditoría **NO editar código de aplicación**. El objetivo es encontrar todos los problemas con evidencia real, reportarlos con claridad y proponer soluciones concretas que requieran **aprobación manual explícita del usuario** antes de tocar archivos.

> **Regla de Redeploy en la Nube (Render + Netlify):**
> Cuando el usuario aprueba un fix durante una ronda de auditoría **en la nube** y los cambios se pushean a `main`, **NO re-verificar inmediatamente contra producción**. Hay que esperar a que termine el redeploy automático de **Render** (Docker build + arranque de Spring Boot, típicamente ~2–4 min) y/o **Netlify** (si se tocó `frontend/`, ~1–2 min) y confirmar que la versión nueva ya está activa antes de re-ejecutar la prueba.

---

## Paso 0 — Selección de Entorno y Pre-vuelo Obligatorio

1. **Detectar el entorno objetivo (Nube vs. Local):**
   - **Modo Nube** *(activar automáticamente cuando el usuario pida probar "en la nube", "en producción", "cloud", "desplegado" o mencione `sol-not-found.netlify.app` / `tacs-tp-2026-2c.onrender.com`)*:
     - **URL Web (navegador):** `https://sol-not-found.netlify.app`
     - **URL Backend API:** `https://tacs-tp-2026-2c.onrender.com`
     - **Pre-vuelo cloud (tolerando cold start de Render Free, hasta 60 s):**
       ```bash
       node .agents/skills/flow-qa-auditor/scripts/check-flow-health.mjs --cloud
       ```
       Si el primer intento da timeout por spin-down de Render Free, reintentar una vez tras ~15–20 s antes de marcar `BLOQUEADO`.
     - **Navegación obligatoria:** al delegar al subagente `browser`, indicarle explícitamente navegar a **`https://sol-not-found.netlify.app/...`** (nunca a `localhost`).
   - **Modo Local** *(por defecto si el usuario no menciona la nube)*:
     - **URL Web:** `http://localhost` (Nginx `:80`) · **URL Backend API:** `http://localhost:8080` (`${BACKEND_PORT:-8080}`)
     - **Pre-vuelo local:**
       ```bash
       node .agents/skills/docker-verify/scripts/check-stack-health.mjs
       ```
   Si el entorno requerido está caído o inaccesible, reportarlo como `BLOQUEADO` antes de continuar.

2. Consultar [use-cases-matrix.md](../../references/use-cases-matrix.md) para ubicar el ID del caso de uso (`CU-01`..`CU-13`, `E-01`..`E-05`), los actores requeridos, rutas web, endpoints y criterios obligatorios.
3. Identificar explícitamente antes de ejecutar:
   - Entorno elegido (`Nube — https://sol-not-found.netlify.app` o `Local — http://localhost`).
   - Actor(es) y cuentas de prueba a usar (sin exponer contraseñas de producción ni secretos en archivos).
   - Rutas web y endpoints REST tocados por el flujo.

---

## Paso 1 — Matriz Mínima Obligatoria de Pruebas

Todo caso de uso auditado **debe** pasar por estas tres sub-etapas. No alcanza con probar solo el camino feliz.

### 1A. Happy Path Real (UI + Persistencia)
- Ejecutar el flujo completo en un navegador real (delegando la interacción UI al subagente `browser`; nunca saltear la UI usando solo `curl`).
- Completar la operación con datos válidos coherentes con zona horaria `America/Argentina/Buenos_Aires`.
- **Recargar la página (F5)** tras completar la acción para verificar persistencia real en MongoDB y confirmar que el estado visible coincide con el esperado.

### 1B. Failure Paths y Casos Borde
Ejecutar las pruebas negativas aplicables al caso de uso:
- **Campos obligatorios vacíos:** enviar formularios incompletos y confirmar feedback claro por campo.
- **Datos inválidos de dominio:** `min > max` participantes, fechas pasadas, coordenadas fuera de rango (`lat: 999`), rango/anticipación > 3 días (`max-days=3`), `fechaInicio > fechaFin`, alternativas duplicadas, `sort` inexistente, inputs numéricos vacíos.
- **Validación doble (Front + Back):**
  - Confirmar que la UI bloquea con mensajes claros (sin borrar silenciosamente lo escrito) y mantiene una experiencia limpia.
  - Confirmar que una llamada directa al Backend API (`https://tacs-tp-2026-2c.onrender.com/api/...` o `http://localhost:8080/api/...`) con el mismo payload inválido devuelve **HTTP 400 (`ProblemDetail`)** y no persiste registros basura.
- **Casos borde de interacción:** cancelar a mitad del flujo, estados vacíos, acciones no permitidas según el estado de la actividad (`CANCELADA`, `FINALIZADA`).

### 1C. Seguridad y Control de Accesos (RBAC)
- **Sin sesión (anónimo):** abrir la ruta web protegida sin estar logueado → debe redirigir a `/login`; llamar al endpoint del backend sin `Authorization` (o con JWT inválido) → **HTTP 401**.
- **Rol o relación insuficiente:**
  - Usuario `USER` intentando abrir `/admin/estadisticas`, `/admin/usuarios` o llamar a `/api/admin/**`, `/api/usuarios` → bloqueado en UI y **HTTP 403** en API.
  - Usuario ajeno intentando votar, cerrar votación o cancelar una actividad que no organiza → **HTTP 403** y cero cambios de estado en MongoDB.
- *(Si la vista es pública como `/`, confirmar que carga completa sin login y no filtra datos privados.)*

---

## Paso 2 — Cero Errores Crudos (FAIL Automático)

Cualquiera de estos síntomas marca el flujo como **FAIL** de inmediato, aunque la operación haya guardado el dato:

- **En pantalla:** stack traces de Java, JSON `ProblemDetail` crudo impreso literalmente sin formatear, páginas en blanco, HTTP `500` o `502`/`503` inesperados (fuera del banner controlado de fallback/degradación).
- **Valores rotos en UI:** textos `null`, `undefined`, `NaN`, `[object Object]`, `"04"` en inputs numéricos, o `"0"` donde debería decir `"No definido"`.
- **Mensajes engañosos:** errores de red o `5xx` disfrazados como *"Actividad no encontrada"* o *"No tenés notificaciones"* (ver `frontend/AGENTS.md`).
- **Consola y Red del navegador:** cualquier `console.error`, excepción JS no capturada (`Uncaught`), errores CORS, assets `404` o llamadas XHR/fetch con `500`.

---

## Paso 3 — Auditoría Visual, Colores y UX

Consultar [ui-ux-checklist.md](./references/ui-ux-checklist.md) e inspeccionar screenshots reales en:
- **Desktop** (ancho estándar) y **Mobile** (`~375px` cuando aplique).

Verificar especialmente:
1. Paleta y estilos consistentes de **404 Sol not found** (`indigo-600` primario, `red-600` destructivo, cards `bg-white border-gray-100`, fondo `bg-gray-50`, contraste legible WCAG AA).
2. Badges de estado de actividad, clima y votación coherentes entre todas las vistas.
3. Feedback visual claro en éxito, error, carga y banners de fallback/degradación de `clima-legacy`.
4. Layout limpio: sin overflow horizontal, sin mapas Leaflet colapsados a `0px`, sin textos solapados ni bugs de `z-index` con la navbar/campanita/modales.
5. Idioma español (Argentina) consistente y fechas/horarios coherentes (`dd/MM/yyyy` y hora argentina sin desfase de 3 h).

---

## Paso 4 — Verificación "Bajo el Capó"

Al terminar las pruebas en navegador, verificar que no hubo fallos silenciosos:

- **En Modo Nube:**
  ```bash
  node .agents/skills/flow-qa-auditor/scripts/check-flow-health.mjs --cloud
  ```
  Y si el flujo involucra clima/legacy o estadísticas, verificar en `GET /api/admin/estadisticas` (con sesión `ADMIN`) que los contadores de `WEATHER_API`/`LEGACY`, `cacheHitRatio` y estado del Circuit Breaker reflejan actividad real sin errores inesperados.
- **En Modo Local:**
  ```bash
  node .agents/skills/flow-qa-auditor/scripts/check-flow-health.mjs --since 5m backend clima-legacy
  ```
  - Revisar ausencia de `NullPointerException`, `500 Internal Server Error` o excepciones no manejadas en `backend`.
  - Confirmar en `clima-legacy` que la sesión está activa (`session restored`) y el supervisor relanza tras crashes esperados.
  - Si el flujo es búsqueda de actividades (CU-03 / TP5), comprobar trazas en Jaeger (`http://localhost:16686`) y métricas en Prometheus/Grafana.

Registrar siempre en el reporte los datos de prueba creados (especialmente en **Modo Nube** sobre MongoDB Atlas) para mantener limpio el entorno o limpiarlos si corresponde.

---

## Paso 5 — Reglas Anti-Alucinación y Formato de Reporte

- **Evidencia obligatoria:** Prohibido marcar `PASS` basándose únicamente en la lectura del código fuente. Cada dimensión debe respaldarse con evidencia verificada (observación visual en navegador/screenshot, código HTTP real o salida de scripts/logs).
- **Honestidad ante bloqueos:** Si un paso no se pudo ejecutar (p. ej. Render en redeploy, falta de credenciales `ADMIN`, cuota externa), marcarlo `BLOQUEADO` explicando la causa exacta.

### Formato Obligatorio del Reporte Final

Presentar siempre la salida con esta estructura:

1. **Veredicto General:** `PASS` | `PASS CON OBSERVACIONES` | `FAIL` | `BLOQUEADO`
2. **Resumen por Dimensión:**
   | Dimensión | Estado | Evidencia breve |
   | :--- | :---: | :--- |
   | Happy Path (UI + Persistencia F5) | PASS / FAIL / BLOQUEADO | ... |
   | Failure Paths y Validación (Front + Back) | PASS / FAIL / BLOQUEADO | ... |
   | Seguridad y RBAC (401/403) | PASS / FAIL / BLOQUEADO | ... |
   | Cero Errores Crudos (UI / Consola / Red) | PASS / FAIL / BLOQUEADO | ... |
   | UI/UX, Colores y Responsive | PASS / FAIL / BLOQUEADO | ... |
   | Backend, Clima Legacy y Salud del Entorno | PASS / FAIL / BLOQUEADO | ... |

3. **Hallazgos y Propuestas de Solución (Pendientes de Aprobación):**
   Si no hay hallazgos, indicarlo explícitamente. Si los hay, listarlos ordenados por severidad (`Blocker` → `Mayor` → `Menor`) con ID secuencial (`H-01`, `H-02`, ...):
   - **`[H-01] [Severidad: Blocker|Mayor|Menor]` Título corto**
     - **Observado:** qué ocurrió exactamente.
     - **Esperado:** qué debería ocurrir.
     - **Reproducción:** pasos mínimos (actor, ruta, datos).
     - **Ubicación probable:** archivo(s) o endpoint sospechoso.
     - **Solución propuesta:** cambio técnico concreto sugerido (sin aplicar).

4. **Datos de prueba generados:** listar brevemente qué cuentas/actividades/votaciones quedaron creadas en MongoDB durante la auditoría.
5. **Confirmación manual:** cerrar preguntando explícitamente al usuario qué hallazgos aprueba corregir antes de editar código (y recordando que, si se aplica un fix en modo nube, habrá que pushear y aguardar el redeploy de Render/Netlify antes de re-probar).
