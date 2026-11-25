# Despliegue en la Nube (Render)

Guía reproducible para desplegar la plataforma en **Render** cumpliendo el requisito de seguridad de la cátedra: **el proveedor de clima legacy (`clima-legacy`) no debe quedar expuesto a Internet**, y las credenciales y sesiones (`token.json`, `LEGACY_CLIMA_API_TOKEN`, `JWT_SECRET`, API keys) no se versionan en Git.

El Blueprint declarativo completo se encuentra en [`render.yaml`](../render.yaml).

---

## 1. Arquitectura de red e aislamiento en Render

```mermaid
flowchart LR
    subgraph Internet["Internet (Acceso Público HTTPS)"]
        Usuario["Navegador / Usuario"]
        Static["tacs-frontend\n(Static Site CDN)"]
        Backend["tacs-backend\n(Web Service Docker)\nhealthCheck: /api/health"]
    end

    subgraph RenderPrivate["Red Privada de Render (misma región: oregon)"]
        Legacy["tacs-clima-legacy\n(Private Service / type: pserv)\nSIN URL pública"]
    end

    subgraph Externos["Servicios Externos"]
        Atlas["MongoDB Atlas\n(MONGODB_URI)"]
        WeatherAPI["WeatherAPI.com"]
        Telegram["Telegram Bot API"]
    end

    Usuario -->|HTTPS| Static
    Static -->|"VITE_API_URL (/api/*)"| Backend
    Backend -->|"HTTP interno vía DNS privado\nfromService.hostport (:9978)"| Legacy
    Backend -->|TLS| Atlas
    Backend -->|HTTPS| WeatherAPI
    Backend -->|HTTPS Polling| Telegram
```

- **`tacs-frontend` (`type: web`, `runtime: static`)**: Sirve el build estático de React (`frontend/dist`) por CDN HTTPS con regla de rewrite `/* -> /index.html` para el enrutamiento SPA y consumiendo la API pública del backend mediante `VITE_API_URL`.
- **`tacs-backend` (`type: web`, `runtime: docker`)**: Única pieza del backend expuesta a Internet (junto con el health check `/api/health`). Se comunica con el servicio legacy usando la red privada regional de Render.
- **`tacs-clima-legacy` (`type: pserv`, `runtime: docker`)**: Desplegado como **Private Service** en la misma región (`oregon`) y workspace que `tacs-backend`. No recibe dominio `*.onrender.com` ni acepta conexiones desde Internet; sólo responde en el puerto `9978` dentro de la red privada vía DNS interno (`fromService.hostport`), normalizado automáticamente con prefijo `http://` por [`LegacyClimaConfig`](../backend/src/main/java/com/tacs/backend/config/LegacyClimaConfig.java).

---

## 2. Comparativa de tipos de servicio en Render (por qué `Private Service`)

| Tipo en Render (`render.yaml`) | Exposición a Internet | Tráfico entrante privado (TCP/HTTP) | Aplica para `clima-legacy` | Justificación |
| :--- | :---: | :---: | :---: | :--- |
| **Static Site** (`web` + `runtime: static`) | Pública (CDN) | No | No (es para `tacs-frontend`) | Sirve archivos estáticos HTML/JS/CSS; no ejecuta el binario Go. |
| **Web Service** (`type: web`) | **Pública** (`*.onrender.com`) | Sí | **No** *(viola consigna)* | Publica el servicio en Internet; cualquiera podría consultar `/rpc` o `/ping` si quedara como Web Service. |
| **Private Service** (`type: pserv`) | **Ninguna** (sólo red privada) | **Sí** (puerto configurable vía DNS interno) | **Sí (opción elegida)** | Mantiene `clima-legacy` 100% aislado de Internet mientras acepta peticiones HTTP en `:9978` desde `tacs-backend`. |
| **Background Worker** (`type: worker`) | Ninguna | **No** (no abre puertos escuchando) | No | Es privado, pero no expone puertos en la red interna para recibir llamadas `/rpc` del backend. |
| **Cron Job** (`type: cron`) | Ninguna | No | No | Ejecuciones programadas puntuales; no es un daemon HTTP/RPC continuo. |

> **Nota sobre planes y alternativa sin servicios privados pagos:** En Render, los **Private Services (`type: pserv`)** requieren plan pago (desde `starter`, a partir de \$7/mes por servicio), mientras que el tier `free` sólo está disponible para Static Sites y Web Services (los Web Services gratuitos entran en *spin-down* tras 15 minutos de inactividad y tienen 512 MB de RAM). Si se necesita desplegar sin costo adicional manteniendo aislamiento estricto de `clima-legacy`, la alternativa arquitectónica válida consiste en **co-locar el binario dentro del mismo contenedor que el backend** escuchando únicamente en loopback (`127.0.0.1:9977`) mediante un supervisor de arranque, sin abrir ni mapear su puerto hacia la red externa ni crear un servicio separado.

---

## 3. Paso a paso para desplegar con `render.yaml` (Blueprint)

### Prerrequisito 1: Base de datos MongoDB Atlas
1. Creá un clúster en [MongoDB Atlas](https://www.mongodb.com/atlas) (por ejemplo tier M0) y una base de datos `tacs`.
2. Generá usuario/contraseña y copiá la cadena `MONGODB_URI` (`mongodb+srv://...`).
3. En **Network Access**, habilitá acceso para las IPs salientes de Render (en proyectos académicos sin IP fija de salida suele configurarse `0.0.0.0/0` protegido por credenciales fuertes + TLS).

### Prerrequisito 2: Obtener sesión OAuth real y API token del binario legacy (fuera de Git)
1. En tu máquina local, ejecutá una única vez el binario provisto por la cátedra e iniciá sesión real con Google usando una cuenta institucional **`@frba.utn.edu.ar`** (ver pasos en el [`README.md`](../README.md#2-autenticación-inicial-del-proveedor-de-clima-legacy-clone-limpio)).
2. Guardá dos valores locales (nunca los commitees):
   - El **API Token** impreso en consola (`LEGACY_CLIMA_API_TOKEN` para `tacs-backend`).
   - El contenido del archivo **`token.json`** generado por el binario (`%APPDATA%\tacs\token.json` en Windows, `~/.config/tacs/token.json` en Linux, `~/Library/Application Support/tacs/token.json` en macOS).

### Opción A — Despliegue automático con Blueprint (`render.yaml`)
1. En el Dashboard de Render, elegí **New + -> Blueprint** y conectá este repositorio en la rama correspondiente.
2. Render detectará [`render.yaml`](../render.yaml) y creará los 3 servicios en la misma región (`oregon`):
   - `tacs-clima-legacy` (`type: pserv`)
   - `tacs-backend` (`type: web`)
   - `tacs-frontend` (`type: web`, `runtime: static`)
3. Cargá todas las variables marcadas con `sync: false` cuando Render las solicite:
   - En **`tacs-clima-legacy`**:
     - Pegá el contenido completo de `token.json` en `LEGACY_CLIMA_TOKEN_JSON` **o** subilo como **Render Secret File** llamado `token.json` (Render lo monta en `/etc/secrets/token.json`, soportado nativamente por [`legacy-clima/entrypoint.sh`](../legacy-clima/entrypoint.sh)). Si usás el Secret File, podés dejar `LEGACY_CLIMA_TOKEN_JSON` vacío.
   - En **`tacs-backend`**:
     - `LEGACY_CLIMA_BASE_URL` se resuelve automáticamente mediante `fromService` (`type: pserv`, `name: tacs-clima-legacy`, `property: hostport`).
     - Completá `MONGODB_URI`, `JWT_SECRET` (mínimo 32 bytes), `WEATHERAPI_API_KEY`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_BOT_USERNAME`, `LEGACY_CLIMA_API_TOKEN`, `ADMIN_USERNAME`, `ADMIN_PASSWORD` y `CORS_ALLOWED_ORIGINS` (URL pública del frontend, p. ej. `https://tacs-frontend.onrender.com`).
   - En **`tacs-frontend`**:
     - Configurá `VITE_API_URL` con la URL pública HTTPS de `tacs-backend` **sin barra final** (p. ej. `https://tacs-backend.onrender.com`).

### Opción B — Creación manual en el Dashboard de Render
Si preferís crear los servicios manualmente sin Blueprint:
1. Creá primero un **Private Service** (`Docker`), Dockerfile `./legacy-clima/Dockerfile`, Docker Context `./legacy-clima`, puerto `PORT=9978`, misma región que el backend, y cargá `token.json` (Secret File o `LEGACY_CLIMA_TOKEN_JSON`). Verificá que Render **no** le asigne URL pública y anotá su dirección interna `host:port` (p. ej. `tacs-clima-legacy:9978`).
2. Creá un **Web Service** (`Docker`), Dockerfile `./backend/Dockerfile`, Docker Context `./backend`, Health Check Path `/api/health`, y las variables de entorno de la sección siguiente (incluyendo `LEGACY_CLIMA_BASE_URL` apuntando al `host:port` interno del Private Service).
3. Creá un **Static Site** con Root Directory `frontend`, Build Command `npm ci && npm run build`, Publish Directory `dist`, Rewrite `/* -> /index.html` y `VITE_API_URL=https://<tu-backend>.onrender.com`.

---

## 4. Referencia de variables de entorno por servicio

| Servicio | Variable | Obligatoria | Valor / Origen en Render |
| :--- | :--- | :---: | :--- |
| `tacs-clima-legacy` | `PORT` | Sí | `"9978"` (puerto donde escucha `socat` en `0.0.0.0:9978 -> 127.0.0.1:9977`). |
| `tacs-clima-legacy` | `LEGACY_CLIMA_TOKEN_JSON` *(o Secret File `token.json`)* | Sí | JSON real obtenido tras el login OAuth con `@frba.utn.edu.ar`. |
| `tacs-backend` | `LEGACY_CLIMA_BASE_URL` | Sí | Inyectada por `fromService.hostport` (`tacs-clima-legacy:9978`; `LegacyClimaConfig` antepone `http://`). |
| `tacs-backend` | `LEGACY_CLIMA_API_TOKEN` | Sí | Bearer token emitido por el binario para la cuenta autenticada. |
| `tacs-backend` | `MONGODB_URI` | Sí | URI de conexión a MongoDB Atlas. |
| `tacs-backend` | `JWT_SECRET` | Sí | Secreto HMAC de al menos 32 bytes (`SecurityConfig` falla en el arranque si es menor). |
| `tacs-backend` | `WEATHERAPI_API_KEY` | Sí | API Key de WeatherAPI.com (primario por defecto y fallback automático). |
| `tacs-backend` | `TELEGRAM_BOT_TOKEN` / `TELEGRAM_BOT_USERNAME` | Sí | Credenciales del bot dedicado a este entorno (ver sección siguiente). |
| `tacs-backend` | `CORS_ALLOWED_ORIGINS` | Recomendada | URL HTTPS exacta de `tacs-frontend` (p. ej. `https://tacs-frontend.onrender.com`). |
| `tacs-backend` | `OTEL_SDK_DISABLED` | Sí (en nube) | `"true"` — evita overhead y reintentos gRPC si no hay OTel Collector desplegado. |
| `tacs-backend` | `JAVA_TOOL_OPTIONS` | Sí (en nube) | `"-XX:MaxRAMPercentage=75.0"` — protege la JVM contra OOM Kill en contenedores de 512 MB. |
| `tacs-backend` | `APP_TIMEZONE` / `TZ` | Sí | `"America/Argentina/Buenos_Aires"`. |
| `tacs-backend` | `ADMIN_USERNAME` / `ADMIN_PASSWORD` | Opcional | Crea/asegura la cuenta administradora inicial. |
| `tacs-frontend` | `VITE_API_URL` | Sí | URL HTTPS pública de `tacs-backend` sin `/` final (usada en build time por Vite). |

---

## 5. Disponibilidad y diagnóstico cuando el backend no responde en Render

Al llevar un proyecto Spring Boot dockerizado a Render suelen aparecer 5 causas típicas por las cuales el backend queda colgado, no pasa el deploy o devuelve timeout/502 al probarlo. Todas quedan contempladas en [`render.yaml`](../render.yaml):

1. **Java Agent de OpenTelemetry bloqueando o consumiendo RAM sin Collector:** [`backend/Dockerfile`](../backend/Dockerfile) arranca con `-javaagent:/app/opentelemetry-javaagent.jar`. En Docker Compose exporta a `otel-collector:4317`, pero en Render (donde no suele levantarse el stack de observabilidad) el agente intenta exportar por defecto a `localhost:4317` y consume memoria extra en el heap/metaspace. Configurando `OTEL_SDK_DISABLED=true`, el agente se desactiva limpiamente sin cambiar el `Dockerfile`.
2. **OOM Kill en instancias de 512 MB (`starter` / `free`):** Sin tope relativo de heap, la JVM + Tomcat + Caffeine pueden exceder los 512 MB del contenedor y morir por `SIGKILL (137)` antes o durante las primeras consultas. `JAVA_TOOL_OPTIONS=-XX:MaxRAMPercentage=75.0` mantiene el heap acotado dentro de la cota de cgroup.
3. **Health check por defecto rechazado con `401`:** Si Render sondea `/` o un endpoint protegido por JWT, Spring Security responde `401` y el deploy nunca marca *Live* o reinicia el servicio. Por eso [`render.yaml`](../render.yaml) declara `healthCheckPath: /api/health` (expuesto por [`HealthController`](../backend/src/main/java/com/tacs/backend/controllers/HealthController.java) y habilitado con `permitAll()` en [`SecurityConfig`](../backend/src/main/java/com/tacs/backend/config/SecurityConfig.java)).
4. **Fallo rápido en el arranque por variables faltantes o inválidas:** `application.properties` falla al iniciar si faltan `JWT_SECRET`, `WEATHERAPI_API_KEY`, `TELEGRAM_BOT_TOKEN` o `TELEGRAM_BOT_USERNAME`, y `SecurityConfig` rechaza cualquier `JWT_SECRET` menor a 32 bytes. También debe habilitarse la IP de salida en MongoDB Atlas para que el driver no quede reintentando la conexión inicial indefinidamente.
5. **Spin-down del tier `free` y conflictos del bot de Telegram:**
   - Si el backend se prueba en un Web Service `free`, se suspende tras 15 minutos sin tráfico y la primera petición demora 30–60 s en despertar la JVM (provocando timeouts iniciales en el navegador o scripts). El plan `starter` evita el spin-down.
   - Si el mismo `TELEGRAM_BOT_TOKEN` corre simultáneamente en local y en Render, Telegram devuelve `409 Conflict` en `getUpdates`; usá un bot dedicado para producción/staging.

---

## 6. Checklist de verificación post-despliegue

1. **Backend vivo:** `curl -i https://<tu-backend>.onrender.com/api/health` devuelve `HTTP/2 200` con `{"status":"UP","message":"Application is running"}`.
2. **Aislamiento del legacy:** En el Dashboard de Render, `tacs-clima-legacy` aparece como **Private Service** **sin** URL pública `*.onrender.com`; en sus logs figura `[clima-legacy] Sesion cargada desde ...` y `session restored`.
3. **Comunicación privada end-to-end:** Iniciar sesión en `tacs-frontend`, cambiar el proveedor del usuario a `LEGACY` desde la barra superior y abrir el detalle climático de una actividad: responde `200 OK` con `proveedorUtilizado = LEGACY` (o `WEATHER_API` con `fallbackActivo = true` si el binario atraviesa una ventana `UNRESPONSIVE` o `CRASH`).
4. **Panel de administración:** Ingresar como `ADMIN` en `/admin/estadisticas` y comprobar la telemetría de `LEGACY` y `WEATHER_API` persistida en MongoDB Atlas.
