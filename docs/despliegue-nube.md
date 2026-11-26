# Despliegue en la Nube (Render + Netlify)

Guía reproducible del despliegue productivo en la nube cumpliendo el requisito de seguridad de la cátedra: **el proveedor de clima legacy (`clima-legacy`) no queda expuesto a Internet**, se reinicia automáticamente ante crashes y las credenciales y sesiones (`token.json`, `LEGACY_CLIMA_API_TOKEN`, `JWT_SECRET`, API keys) no se versionan en Git.

- **Frontend (Netlify):** https://sol-not-found.netlify.app
- **Backend API (Render Web Service Free):** https://tacs-tp-2026-2c.onrender.com (health check: `GET /api/health`)
- **Blueprint declarativo:** [`render.yaml`](../render.yaml) | **Dockerfile de nube:** [`Dockerfile.render`](../Dockerfile.render) | **Supervisor:** [`scripts/render-entrypoint.sh`](../scripts/render-entrypoint.sh)

> **Nota sobre cold start (Render Free):** El Web Service del backend corre en el plan gratuito de Render (`free`), que suspende la instancia tras 15 minutos sin tráfico entrante. La primera petición después de un período inactivo puede demorar **30–60 segundos** mientras despierta el contenedor y arranca Spring Boot junto al supervisor de `clima-legacy`.

---

## 1. Arquitectura de red y aislamiento en la nube

```mermaid
flowchart LR
    subgraph Internet["Internet (Acceso Público HTTPS)"]
        Usuario["Navegador / Usuario"]
        Static["Frontend SPA (Netlify)\nhttps://sol-not-found.netlify.app"]
    end

    subgraph RenderContainer["Render Web Service Free (tacs-tp-2026-2c.onrender.com — 512 MB RAM)"]
        Backend["Spring Boot API + Bot Telegram\nEscucha en 0.0.0.0:$PORT\nhealthCheck: /api/health"]
        Supervisor["scripts/render-entrypoint.sh\nSupervisor (reinicio en 1s)\n+ /etc/secrets/token.json"]
        Legacy["tacs-linux-amd64\nSolo loopback 127.0.0.1:9977\nSIN exposición pública"]
    end

    subgraph Externos["Servicios Externos"]
        Atlas["MongoDB Atlas\n(MONGODB_URI)"]
        WeatherAPI["WeatherAPI.com"]
        Telegram["Telegram Bot API"]
    end

    Usuario -->|HTTPS| Static
    Static -->|"VITE_API_URL (/api/*)"| Backend
    Backend -->|"HTTP loopback\nhttp://127.0.0.1:9977"| Legacy
    Supervisor -.->|"Monitorea y relanza\nante os.Exit(1)"| Legacy
    Backend -->|TLS| Atlas
    Backend -->|HTTPS| WeatherAPI
    Backend -->|HTTPS Polling| Telegram
```

- **Frontend (`https://sol-not-found.netlify.app`)**: SPA estática de React servida por CDN HTTPS en Netlify, apuntando mediante `VITE_API_URL` al backend en Render (`https://tacs-tp-2026-2c.onrender.com`).
- **Backend + `clima-legacy` co-locado (`Dockerfile.render`)**: Único contenedor en Render (`plan: free`). Render enruta tráfico público exclusivamente al puerto `$PORT` de Spring Boot. El binario `tacs-linux-amd64` escucha únicamente en **`127.0.0.1:9977`** (loopback local del contenedor, sin `socat` y sin ningún servicio público propio), por lo que es físicamente inalcanzable desde Internet y sólo el backend puede consumirlo.
- **Desarrollo local (`docker-compose.yaml`)**: Sigue utilizando contenedores separados (`./backend/Dockerfile` con Java Agent OpenTelemetry + `./legacy-clima/Dockerfile` con `socat` en red puente interna sin puertos publicados al host).

---

## 2. Comparativa de tipos de servicio en Render (por qué co-locación en loopback en plan Free)

| Tipo en Render | Exposición a Internet | Tráfico entrante privado | Plan gratuito (\$0) | Aplica para `clima-legacy` | Justificación |
| :--- | :---: | :---: | :---: | :---: | :--- |
| **Static Site** | Pública (CDN) | No | Sí | No | Sirve archivos estáticos HTML/JS/CSS; no ejecuta binarios Go. |
| **Web Service** separado (`type: web`) | **Pública** (`*.onrender.com`) | No *(en plan Free)* | Sí | **No** *(viola consigna)* | Publica `clima-legacy` en Internet con URL pública; cualquiera podría consultar `/rpc` o `/ping`. |
| **Background Worker** (`type: worker`) | Ninguna | **No** *(sin puertos)* | No | No | Es privado, pero no abre puertos entrantes para recibir llamadas `/rpc` del backend. |
| **Private Service** (`type: pserv`) | **Ninguna** | **Sí** *(DNS interno)* | **No** *(desde \$7/mes)* | Sí *(en entornos pagos)* | Opción recomendada en producción con presupuesto (requiere `starter` \$7/mes por servicio). |
| **Co-locado en loopback** (`Dockerfile.render`) | **Ninguna** (`127.0.0.1:9977`) | **Sí** *(loopback local)* | **Sí (\$0/mes)** | **Sí (opción elegida)** | Mantiene `clima-legacy` 100% privado e inaccesible desde Internet dentro del Web Service Free del backend, con supervisor de reinicio en `1s` y sin costo mensual. |

---

## 3. Paso a paso para desplegar en Render (plan Free)

### Prerrequisito 1: Base de datos MongoDB Atlas
1. Creá un clúster en [MongoDB Atlas](https://www.mongodb.com/atlas) (tier gratuito M0) y una base de datos `tacs`.
2. Generá usuario/contraseña y copiá la cadena `MONGODB_URI` (`mongodb+srv://...`).
3. En **Network Access**, habilitá acceso para las IPs salientes de Render (en proyectos académicos sin IP fija de salida suele configurarse `0.0.0.0/0` protegido por credenciales fuertes + TLS).

### Prerrequisito 2: Obtener sesión OAuth real y API token del binario legacy (fuera de Git)
1. En tu máquina local, ejecutá una única vez el binario provisto por la cátedra e iniciá sesión real con Google usando una cuenta institucional **`@frba.utn.edu.ar`** (ver pasos en [`README.md`](../README.md#2-autenticación-inicial-del-proveedor-de-clima-legacy-clone-limpio)).
2. Guardá dos valores locales (nunca los commitees):
   - El **API Token** impreso en consola (`LEGACY_CLIMA_API_TOKEN`).
   - El contenido exacto en **JSON válido con comillas dobles (`"`)** del archivo **`token.json`** generado por el binario (`%APPDATA%\tacs\token.json` en Windows, `~/.config/tacs/token.json` en Linux, `~/Library/Application Support/tacs/token.json` en macOS).

### Configuración del Web Service en el Dashboard de Render (o vía Blueprint `render.yaml`)
1. Creá un **Web Service** (`Docker`, plan `Free`) conectado al repositorio en la rama `main` (o aplicá el Blueprint [`render.yaml`](../render.yaml)):
   - **Root Directory:** *(vacío / `.`)*
   - **Dockerfile Path:** `./Dockerfile.render`
   - **Docker Build Context Directory:** `.`
   - **Health Check Path:** `/api/health`
2. En **Environment → Secret Files**, agregá el archivo **`token.json`** (Render lo monta en `/etc/secrets/token.json`, leído automáticamente por [`scripts/render-entrypoint.sh`](../scripts/render-entrypoint.sh)). Como alternativa equivalente, podés cargar el JSON completo en la variable `LEGACY_CLIMA_TOKEN_JSON`.
3. En **Environment → Environment Variables**, configurá las variables de la sección siguiente.
4. Asegurate de que **no exista ningún otro Web Service** desplegando `clima-legacy` por separado.

---

## 4. Referencia de variables de entorno

| Variable | Obligatoria | Valor / Origen en Render |
| :--- | :---: | :--- |
| `LEGACY_CLIMA_BASE_URL` | Sí | `"http://127.0.0.1:9977"` (loopback interno dentro del mismo contenedor). |
| `LEGACY_CLIMA_API_TOKEN` | Sí | Bearer token emitido por el binario para la cuenta `@frba.utn.edu.ar`. |
| Secret File `token.json` *(o `LEGACY_CLIMA_TOKEN_JSON`)* | Sí | JSON válido (comillas dobles) de la sesión OAuth real; montado en `/etc/secrets/token.json`. |
| `MONGODB_URI` | Sí | URI de conexión a MongoDB Atlas. |
| `JWT_SECRET` | Sí | Secreto HMAC de al menos 32 bytes (`SecurityConfig` falla en el arranque si es menor). |
| `WEATHERAPI_API_KEY` | Sí | API Key de WeatherAPI.com (primario por defecto y fallback automático). |
| `TELEGRAM_BOT_TOKEN` / `TELEGRAM_BOT_USERNAME` | Sí | Credenciales del bot dedicado a producción. |
| `CORS_ALLOWED_ORIGINS` | Recomendada | `"https://sol-not-found.netlify.app"` (sin `/` final). |
| `JAVA_TOOL_OPTIONS` | Sí (en nube) | `"-XX:MaxRAMPercentage=60.0"` — acota el heap JVM para convivir holgadamente con el binario Go (~25 MB) dentro de los 512 MB de RAM. |
| `OTEL_SDK_DISABLED` | Sí (en nube) | `"true"` (además `Dockerfile.render` omite `opentelemetry-javaagent.jar` para acelerar el arranque y reducir RAM). |
| `APP_TIMEZONE` / `TZ` | Sí | `"America/Argentina/Buenos_Aires"`. |
| `ADMIN_USERNAME` / `ADMIN_PASSWORD` | Opcional | Crea/asegura la cuenta administradora inicial. |
| `VITE_API_URL` *(en Netlify / frontend)* | Sí | `"https://tacs-tp-2026-2c.onrender.com"` (sin `/` final). |

---

## 5. Disponibilidad y diagnóstico cuando el backend no responde en Render

Al desplegar Spring Boot dockerizado en el tier `Free` de Render (512 MB RAM / 0.1 CPU) suelen aparecer 5 causas típicas de timeout o 502. Todas quedan resueltas en [`Dockerfile.render`](../Dockerfile.render) y [`render.yaml`](../render.yaml):

1. **Java Agent de OpenTelemetry sin Collector:** [`backend/Dockerfile`](../backend/Dockerfile) (usado en local para TP5) arranca con `-javaagent:/app/opentelemetry-javaagent.jar`, lo que suma ~60–100 MB de RAM y demora el arranque intentando exportar a `localhost:4317`. [`Dockerfile.render`](../Dockerfile.render) **no adjunta el javaagent** (la app depende solo de `opentelemetry-api` en modo no-op) y configura `OTEL_SDK_DISABLED=true`.
2. **OOM Kill en instancias de 512 MB:** Sin tope relativo de heap, la JVM + Tomcat + Caffeine pueden superar los 512 MB y morir por `SIGKILL (137)`. `JAVA_TOOL_OPTIONS=-XX:MaxRAMPercentage=60.0` acota la JVM dejando margen para el binario Go (`tacs-linux-amd64`, ~25 MB) y el sistema operativo.
3. **Health check rechazado con `401`:** Si Render sondea `/` sin `Health Check Path`, Spring Security responde `401`. Configurando `/api/health` (expuesto por [`HealthController`](../backend/src/main/java/com/tacs/backend/controllers/HealthController.java) con `permitAll()` en [`SecurityConfig`](../backend/src/main/java/com/tacs/backend/config/SecurityConfig.java)), el servicio pasa a *Live* inmediatamente.
4. **Fallo por variables faltantes o `token.json` malformado:** Si falta `token.json` en Render, [`scripts/render-entrypoint.sh`](../scripts/render-entrypoint.sh) registra una advertencia explícita y permite igualmente el arranque de Spring Boot con fallback automático a `WeatherAPI` para no tumbar la plataforma. Si `token.json` tiene JSON inválido (por ejemplo comillas simples), el binario imprimirá `no session found`; siempre debe usarse JSON estándar con comillas dobles.
5. **Spin-down del tier `free` y conflictos del bot de Telegram:**
   - Tras 15 minutos sin tráfico, Render suspende el contenedor Free; la primera request despierta el servicio en ~30–60 s.
   - Si el mismo `TELEGRAM_BOT_TOKEN` corre simultáneamente en local y en Render, Telegram devuelve `409 Conflict` en `getUpdates`; conviene usar un bot separado por entorno.

---

## 6. Checklist de verificación post-despliegue

1. **Backend vivo:** `curl -i https://tacs-tp-2026-2c.onrender.com/api/health` devuelve `HTTP/2 200` con `{"status":"UP","message":"Application is running"}`.
2. **Aislamiento del legacy:** En el Dashboard de Render existe **únicamente** el Web Service del backend (ningún servicio ni URL pública para `clima-legacy`). En los logs del backend figura `[render-entrypoint] Sesion de clima-legacy cargada desde ...`, `Iniciando supervisor privado de clima-legacy en 127.0.0.1:9977` y `session restored`.
3. **Comunicación privada end-to-end:** Ingresar a https://sol-not-found.netlify.app, iniciar sesión, cambiar el proveedor a `LEGACY` desde la barra superior y consultar el clima de una actividad: responde `200 OK` con `proveedorUtilizado = LEGACY` (o `WEATHER_API` con `fallbackActivo = true` si el binario atraviesa una ventana `UNRESPONSIVE` o `CRASH`).
4. **Panel de administración:** Ingresar como `ADMIN` en `/admin/estadisticas` y comprobar la telemetría de `LEGACY` y `WEATHER_API` persistida en MongoDB Atlas.
