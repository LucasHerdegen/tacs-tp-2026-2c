---
name: security-audit
description: >-
  Audits authentication, JWT validation, RBAC (401/403), CORS, Telegram identity binding,
  legacy weather provider isolation, and hardcoded secrets across TACS backend, frontend,
  and deployment configs. Use when hardening security, reviewing protected endpoints,
  verifying token.json/.env hygiene, or preparing Entrega/demo security checks.
---

# Auditoría de Seguridad, RBAC e Higiene de Secretos (TACS)

Verifica y fortalece los controles de seguridad exigidos por el enunciado de TACS y las devoluciones de cátedra (secretos fuera de Git, JWT, RBAC 401/403, aislamiento de `clima-legacy`, CORS y vinculación segura de Telegram).

## Checklist de Auditoría

### 1. Higiene de Secretos y Credenciales (incluyendo `token.json` y `.env`)
Ejecutar el escáner estático incluido en la skill:

```bash
node .agents/skills/security-audit/scripts/scan-secrets.mjs
```

- Verificar que **ni `.env` ni ningún `token.json`** estén trackeados en `git ls-files`.
- Cualquier credencial (`JWT_SECRET`, `WEATHERAPI_API_KEY`, `TELEGRAM_BOT_TOKEN`, `MONGODB_URI`, `LEGACY_CLIMA_API_TOKEN`, `LEGACY_CLIMA_TOKEN_JSON`, `ADMIN_PASSWORD`) debe inyectarse por variables de entorno o Render Secret Files (`/etc/secrets/token.json`), nunca hardcodeada en código ni documentación.
- Verificar `.dockerignore` y `legacy-clima/.dockerignore` para confirmar que no se copian secretos dentro de imágenes Docker.

### 2. Autenticación (`401`) y Autorización por Rol / Relación (`403`)
Revisar [SecurityConfig.java](../../../backend/src/main/java/com/tacs/backend/config/SecurityConfig.java) y los servicios de negocio:
- **Endpoints públicos mínimos (`permitAll`):** únicamente `/api/auth/register`, `/api/auth/login`, `/api/health`, `/error` y documentación OpenAPI/Swagger.
- **Endpoints `ROLE_ADMIN`:** `/api/usuarios` (`GET`), `/api/usuarios/*/rol` (`PATCH`), `/api/admin/estadisticas` (`GET`). Confirmar que un `USER` recibe `403` y que un `ADMIN` **no** puede cambiar su propio rol.
- **Autorización de dominio:**
  - Solo el **organizador** puede configurar clima, abrir/cerrar votaciones o cancelar la actividad.
  - Solo **participantes** (y organizador) pueden votar; usuarios ajenos reciben `403`.
  - Una petición rechazada con `401` o `403` **nunca** debe modificar MongoDB.
- **CORS:** confirmar que en producción (`Render`) `CORS_ALLOWED_ORIGINS` está acotado al origen exacto del frontend (`https://sol-not-found.netlify.app`) en lugar de `*`.

### 3. Aislamiento del Proveedor de Clima Legacy
- **Local (`docker-compose.yaml`):** `clima-legacy` solo declara `expose: ["9978"]` y **nunca** `ports:` hacia el host.
- **Nube (`Dockerfile.render` / `render.yaml`):** no existe ningún Web Service público para `clima-legacy`; corre co-locado en `127.0.0.1:9977` (loopback) accesible solo desde Spring Boot.

### 4. Identidad en Bot de Telegram
- La vinculación de una cuenta existente se realiza únicamente por **token de un solo uso** (`POST /api/usuarios/me/telegram/vinculacion`) con índice único en `medioContacto.valor` (nunca aceptando un `chat_id` arbitrario por `PATCH`).
- La identidad se resuelve desde `from().id()` para evitar colisión en grupos.

### 5. Validación de Entrada (`400 ProblemDetail`)
- Validar tanto en frontend como en backend (`@Valid` + reglas de dominio): rangos de coordenadas, fechas, cupos `min <= max`, `max-days=3`, alternativas duplicadas, `fechaInicio <= fechaFin` y campos válidos en `sort`.

## Formato de Reporte
- **Hallazgos de Secretos:** Resultado de [scan-secrets.mjs](./scripts/scan-secrets.mjs) (archivo, línea, tipo, sin exponer el valor real).
- **Cobertura Auth / RBAC / Aislamiento:** Tabla endpoint/servicio × protección y brechas detectadas.
- **Acciones recomendadas:** Priorizadas por severidad (Crítica / Alta / Media).
