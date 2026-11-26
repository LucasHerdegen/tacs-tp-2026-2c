# Matriz de Casos de Uso y Flujos E2E — TACS "404 Sol not found"

Mapa operativo de todos los casos de uso del enunciado oficial (`correcciones/contexto/TP TACS 2026C2.md`), Entrega 4 (`Proveedor de clima legacy`) y TP5 (`Observabilidad`), cruzados con las rutas reales de la SPA (`frontend/src/App.tsx`) y endpoints REST (`backend`).

---

## Entornos de Ejecución

| Entorno | Frontend (Web) | Backend (API REST) | Clima Legacy | Observabilidad |
| :--- | :--- | :--- | :--- | :--- |
| **Nube (Producción)** | `https://sol-not-found.netlify.app` | `https://tacs-tp-2026-2c.onrender.com` (`/api/health`) | Privado en loopback `127.0.0.1:9977` dentro de Render (`Dockerfile.render`) | N/A (deshabilitada en nube; `OTEL_SDK_DISABLED=true`) |
| **Local (Docker Compose)** | `http://localhost` (Nginx `:80`) | `http://localhost:8080` (`${BACKEND_PORT:-8080}`) | Privado `http://clima-legacy:9978` (sin puertos al host) | Jaeger `:16686`, Prometheus `:9090`, Grafana `:3000` |

> **Importante en Nube (Render Free):**
> - **Cold start:** tras 15 min sin tráfico, la primera petición a `https://tacs-tp-2026-2c.onrender.com/api/health` puede tardar **30–60 s**. Esperar a que responda `200 OK` antes de empezar las pruebas.
> - **Redeploy tras push:** cada vez que se aprueba y pushea un fix a `main`, **esperar a que Render (y Netlify si se tocó `frontend/`) complete el redeploy** antes de volver a probar ese caso de uso en la nube.

---

## Actores de Prueba

Para auditar permisos cruzados (organizador vs participante vs usuario ajeno vs admin), trabajar con:
- **Organizador (`USER`):** cuenta estándar registrada/logueada que crea actividades y abre/cierra votaciones.
- **Participante (`USER`):** segunda cuenta que busca actividades, se suma/baja y vota en reprogramaciones.
- **Usuario ajeno (`USER`):** cuenta que **no** participa ni organiza una actividad puntual (para validar restricciones `403`).
- **Administrador (`ADMIN`):** cuenta con rol `ADMIN` (`ADMIN_USERNAME` / `ADMIN_PASSWORD` configurados en el entorno) para `/admin/estadisticas` y `/admin/usuarios`.
- **Anónimo (sin sesión):** para comprobar redirecciones a `/login` y respuestas HTTP `401`.

---

## Bloque A — Flujos Core de Actividades y Participación (US 1–6 y US 12)

| ID | Caso de Uso / Enunciado | Actores | Rutas Web / Endpoints | Criterios de Éxito |
| :-: | :--- | :--- | :--- | :--- |
| **CU-01** | Registro, login y sesión JWT | Anónimo → User | `/register`, `/login` · `POST /api/auth/register`, `POST /api/auth/login` | Crea cuenta, inicia sesión con JWT, redirige al dashboard y conserva sesión tras F5; usuario logueado no vuelve a `/login` (`GuestOnly`). |
| **CU-02** | Crear actividad + reglas de clima + anticipación + rango de reprogramación *(US 1, 2, 3, 4)* | Organizador | `/activities/new`, `/activities/:id/weather-config` · `POST /api/actividades`, `PUT /api/actividades/{id}/clima-config` | Define título, descripción, tipo (`AIRE_LIBRE`/`TECHADA`/`MIXTA`), ubicación (mapa Leaflet / coordenadas), fecha/hora (zona Argentina), min/max participantes, reglas de clima (lluvia, temp min/max, viento), anticipación y rango de reprogramación (`<= max-days=3`); persiste tras F5. |
| **CU-03** | Búsqueda de actividades con filtros, ordenamiento y paginación *(US 5)* | Usuario | `/activities` · `GET /api/actividades?tipo=...&fechaInicio=...&fechaFin=...&soloConCupo=...&sort=...` | Filtra por tipo, texto/ubicación, rango de fechas y cupo disponible; pagina resultados desde MongoDB; `fechaInicio > fechaFin` o `sort` inexistente devuelve `400` claro. |
| **CU-04** | Sumarse y bajarse de una actividad con control de cupos *(US 6)* | Participante | `/activities/:id` · `POST /api/actividades/{id}/participantes`, `DELETE /api/actividades/{id}/participantes` | Suma/baja refleja cupos reales tras F5; bloquea sobrecupo al alcanzar el máximo; impide sumarse a actividades `CANCELADA` o `FINALIZADA`. |
| **CU-05** | Mis actividades, votaciones abiertas y estados *(US 12)* | Organizador, Participante | `/my-activities` · `GET /api/actividades/organizadas`, `GET /api/actividades/participando` | Muestra actividades organizadas, inscriptas, votaciones abiertas y badges de estado legibles (`PROPUESTA`, `CONFIRMADA`, `REPROGRAMADA`, `CANCELADA`, `FINALIZADA`). |

---

## Bloque B — Clima, Notificaciones y Votaciones de Reprogramación (US 7–11 y US 13)

| ID | Caso de Uso / Enunciado | Actores | Rutas Web / Endpoints | Criterios de Éxito |
| :-: | :--- | :--- | :--- | :--- |
| **CU-06** | Consultar clima actual y pronóstico de la actividad *(US 7)* | Organizador, Participante | `/activities/:id` · `GET /api/actividades/{id}/clima` | Muestra clima actual y pronóstico para el lugar y horario en hora argentina (sin desfase de 3 h), evaluando cumplimiento de reglas definidas. |
| **CU-07** | Abrir votación de reprogramación (manual o automática por mal clima) *(US 9)* | Organizador | `/activities/:id` · `POST /api/actividades/{id}/votaciones` | Permite abrir votación con alternativas válidas (sin fechas duplicadas; manual funciona incluso sin pronóstico); si ya hubo una votación cerrada permite abrir una nueva directamente. |
| **CU-08** | Votar alternativa y ver resultado parcial *(US 10)* | Participante, Organizador | `/activities/:id` · `POST /api/votaciones/{id}/votos`, `GET /api/votaciones/{id}` | Registra/actualiza voto del participante, muestra conteo parcial actualizado en UI y persiste tras F5; impide votar a usuarios ajenos (`403`). |
| **CU-09** | Cerrar votación (con quórum → reprograma; sin quórum → cancela) y cancelar actividad *(US 11)* | Organizador | `/activities/:id` · `POST /api/votaciones/{id}/cerrar`, `POST /api/actividades/{id}/cancelar` | Con quórum: actualiza fecha y pasa actividad a `REPROGRAMADA` inmediatamente en UI (sin F5 obligatorio). Sin quórum: cancela actividad. Al cancelar actividad cierra votación abierta. "Cancelar actividad" NO aparece en actividades `FINALIZADA`. |
| **CU-10** | Notificaciones de pronóstico desfavorable, inicio próximo, reprogramación y cancelación *(US 8, 13)* | Participante, Organizador | Campanita Navbar · `GET /api/notificaciones`, `PATCH /api/notificaciones/leidas` | Recibe notificaciones claras por cambio de estado/reprogramación/cancelación, con fechas consistentes (`dd/MM/yyyy`), sin marcar como leídas notificaciones que no se mostraron. |

---

## Bloque C — Proveedor de Clima Legacy, Resiliencia y Administración (Entrega 4 + US 14)

| ID | Caso de Uso / Enunciado | Actores | Rutas Web / Endpoints | Criterios de Éxito |
| :-: | :--- | :--- | :--- | :--- |
| **CU-11** | Selección de proveedor de clima por usuario (`WEATHER_API` ↔ `LEGACY`) *(E4 US 1–2)* | Usuario | Switch en Navbar · `PATCH /api/usuarios/me/proveedor-clima`, `GET /api/actividades/{id}/clima` | Cambia proveedor en tiempo real y persiste tras F5; al elegir `LEGACY`, consulta al binario privado (hora UTC correcta, `200 OK`, respuesta válida). |
| **CU-12** | Fallback automático y degradación explícita ante falla/caída de `clima-legacy` *(E4 US 3)* | Usuario (`LEGACY`) | `/activities/:id` · `GET /api/actividades/{id}/clima` | Ante `UNRESPONSIVE`/crash/caída del legacy (en local: `docker compose stop clima-legacy`), la app **no devuelve 5xx**: activa fallback a `WEATHER_API` mostrando banner de advertencia claro (`fallbackActivo: true`), o degrada explícitamente con `200 OK` manteniendo operativa la actividad. |
| **CU-13** | Panel de estadísticas de plataforma y proveedores de clima + gestión de usuarios *(US 14 + E4 US 4)* | Admin | `/admin/estadisticas`, `/admin/usuarios` · `GET /api/admin/estadisticas`, `GET /api/usuarios`, `PATCH /api/usuarios/{id}/rol` | Muestra métricas de actividades, consultas de clima por proveedor (`WEATHER_API` y `LEGACY`), `cacheHitRatio`, estado del Circuit Breaker, errores e historial de estado persistido en MongoDB; permite cambiar rol de terceros pero impide al admin cambiar su propio rol (`400`/`403`). |

---

## Bloque D — Seguridad, Validaciones, Concurrencia, Telegram y Observabilidad (E1–E4 + TP5)

| ID | Caso de Uso / Verificación | Actores / Herramienta | Qué Validar |
| :-: | :--- | :--- | :--- |
| **E-01** | Seguridad y RBAC (`401` / `403`) | Anónimo, `USER`, Ajeno | Rutas protegidas redirigen a `/login`; API sin token → `401`; `USER` en `/api/admin/**` o `/api/usuarios` → `403`; usuario ajeno intentando votar/cancelar/cerrar votación → `403`; cero mutaciones en DB. |
| **E-02** | Validaciones de dominio Front + Back (`400 ProblemDetail`) | Usuario | Campos obligatorios vacíos, `min > max`, coordenadas fuera de rango (`lat 999`), fechas pasadas, anticipación/rango `> 3` días (`max-days=3`), alternativas duplicadas, `fechaInicio > fechaFin` y `sort` inexistente → bloqueado en UI y rechazado con `400` directo en API. |
| **E-03** | Aislamiento privado del servicio legacy y cero secretos | Render / Local + `scan-secrets.mjs` | En nube no existe Web Service público de `clima-legacy` (corre solo en `127.0.0.1:9977`); en local no expone `ports:` al host; `scan-secrets.mjs` pasa limpio (`0` hallazgos). |
| **E-04** | Bot de Telegram *(opcional si el token está activo)* | Usuario Telegram | `/start`, vinculación por token único (`POST /api/usuarios/me/telegram/vinculacion`), `/buscar`, `/misactividades`, `/clima` sin errores crudos ni fugas entre cuentas. |
| **E-05** | Observabilidad OpenTelemetry *(solo Local)* | Jaeger `:16686`, Grafana `:3000`, Prometheus `:9090` | Búsqueda válida y búsqueda inválida (`400`) generan trazas correlacionadas `tacs-frontend` → `tacs-backend` → MongoDB en Jaeger y métricas en el dashboard `tp5-busqueda-actividades`. |
