---
name: e2e-flows-verification
description: >-
  Executes structured end-to-end verification of all TACS ("404 Sol not found") use cases
  from the official specification (US 1-14, Entrega 4 legacy weather provider & resilience,
  error/RBAC flows, and TP5 observability) across Cloud (Netlify + Render) or Local
  (Docker Compose). Use before demos, entrega tagging, or auditing use cases one by one.
---

# Verificación End-to-End de Casos de Uso (TACS — "404 Sol not found")

Recorre de forma ordenada todos los casos de uso del enunciado oficial (`correcciones/contexto/TP TACS 2026C2.md`), la Entrega 4 (`Proveedor de clima legacy`) y el TP5 (`Observabilidad`), apoyándose en la matriz [use-cases-matrix.md](../../references/use-cases-matrix.md).

> **Protocolo QA por caso de uso:** Para cada caso de uso auditado, aplicar estrictamente el protocolo **Modo Solo Auditoría** de [flow-qa-auditor](../flow-qa-auditor/SKILL.md) (happy path + F5, failure/validación front+back, RBAC 401/403, cero errores crudos, UI/UX y verificación bajo el capó).

---

## Prerrequisitos y Entorno (Nube vs. Local)

1. **Detectar entorno objetivo:**
   - **Nube / Producción** *(cuando el usuario pide probar "en la nube", "cloud", "producción" o "desplegado")*:
     - **Frontend:** `https://sol-not-found.netlify.app`
     - **Backend API:** `https://tacs-tp-2026-2c.onrender.com`
     - **Pre-vuelo cloud (tolera cold start Render Free hasta 45 s):**
       ```bash
       node .agents/skills/flow-qa-auditor/scripts/check-flow-health.mjs --cloud
       ```
     - **Ciclo de redeploy tras fix en nube:**
       1. Si un caso de uso arroja hallazgos, reportarlos primero sin editar código.
       2. Solo tras aprobación del usuario, aplicar el fix, verificar tests/build localmente, commitear y pushear a `main`.
       3. **Esperar a que Render (y/o Netlify si cambió `frontend/`) termine el redeploy** antes de re-probar el caso de uso en la nube (confirmar con el usuario o verificando salud y comportamiento desplegado).
   - **Local** *(por defecto si no se menciona la nube)*:
     - **Frontend:** `http://localhost` · **Backend:** `http://localhost:8080` · **Jaeger:** `http://localhost:16686` · **Grafana:** `http://localhost:3000`.
     - **Pre-vuelo local:**
       ```bash
       node .agents/skills/docker-verify/scripts/check-stack-health.mjs
       ```

2. Leer [use-cases-matrix.md](../../references/use-cases-matrix.md) para consultar la lista completa `CU-01`..`CU-13` y `E-01`..`E-05`.

---

## Plan de Verificación por Bloques

### Bloque A — Actividades y Participación (CU-01 a CU-05)
- **CU-01 (Auth):** Registro, login, persistencia tras F5 y redirección `GuestOnly`.
- **CU-02 (Crear actividad + clima + anticipación + rango — US 1–4):** Alta completa con ubicación Leaflet, fecha en hora argentina, reglas climáticas, anticipación y rango de reprogramación (`<= 3` días).
- **CU-03 (Búsqueda — US 5):** Filtros combinados (tipo, ubicación/texto, fechas, cupo), paginación y rechazos `400` (`fechaInicio > fechaFin`, `sort` inválido).
- **CU-04 (Participación — US 6):** Sumarse/bajarse con control de cupos y bloqueo en actividades `CANCELADA` / `FINALIZADA`.
- **CU-05 (Mis actividades — US 12):** Organizadas, participando, votaciones abiertas y estados coherentes.

### Bloque B — Clima, Votaciones y Notificaciones (CU-06 a CU-10)
- **CU-06 (Clima y pronóstico — US 7):** Consulta actual/pronóstico sin desfase horario.
- **CU-07 (Abrir votación — US 9):** Apertura manual (incluso sin clima) y automática; creación de nueva votación cuando ya existía una cerrada.
- **CU-08 (Votar y resultado parcial — US 10):** Voto de participante, cambio/conteo parcial y bloqueo `403` a ajenos.
- **CU-09 (Cerrar votación y cancelar actividad — US 11):** Cierre con quórum (`REPROGRAMADA`, actualiza UI al instante) vs sin quórum (`CANCELADA`); cancelar cierra votación abierta; botón cancelar oculto en `FINALIZADA`.
- **CU-10 (Notificaciones — US 8, 13):** Campanita con eventos reales, formato de fecha consistente y marcado de lectura preciso.

### Bloque C — Proveedor Legacy, Resiliencia y Admin (CU-11 a CU-13)
- **CU-11 (Proveedor `LEGACY` — E4 US 1–2):** Toggle en Navbar persistido tras F5 + consulta usando el binario privado (`127.0.0.1:9977` en nube / `clima-legacy:9978` en local).
- **CU-12 (Fallback y degradación — E4 US 3):** Comprobar respuesta `200 OK` sin `5xx` y banner de advertencia claro ante falla/caída del legacy (en local, detener con `docker compose stop clima-legacy` y luego `start`).
- **CU-13 (Panel Admin — US 14 + E4 US 4):** `/admin/estadisticas` (contadores por proveedor, `cacheHitRatio`, estado Circuit Breaker, historial persistido en MongoDB) y `/admin/usuarios` (cambiar roles de terceros; prohibido cambiar rol propio).

### Bloque D — Seguridad, Validaciones, Aislamiento y Observabilidad (E-01 a E-05)
- **E-01 (RBAC 401/403):** Anónimo, `USER` en `/api/admin/**`, ajeno en votaciones/cancelaciones.
- **E-02 (Validación Front + Back):** Payloads inválidos bloqueados en UI y con HTTP `400` directo contra el backend.
- **E-03 (Privacidad Legacy + Secretos):** Ejecutar `node .agents/skills/security-audit/scripts/scan-secrets.mjs` y verificar ausencia de exposición pública de `clima-legacy`.
- **E-04 (Telegram — opcional):** Flujo de vinculación y comandos básicos si el bot está activo en el entorno.
- **E-05 (Observabilidad TP5 — solo Local):** Verificar trazas `tacs-frontend` → `tacs-backend` → MongoDB en Jaeger y métricas en Grafana.

---

## Formato de Reporte Consolidado

Al finalizar un bloque o la corrida completa, entregar:
`Caso de Uso | Entorno | Estado (PASS/FAIL/PARCIAL/BLOQUEADO) | Evidencia | Hallazgos / Fixes`
