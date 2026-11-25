# Proveedor de Clima Legacy (`Humedad, Datos y Pronósticos S.A.`)

Documento técnico de descubrimiento empírico, ingeniería inversa del binario provisto por la cátedra (`bin/bin/tacs-linux-amd64` / `tacs-windows-amd64.exe`), arquitectura de resiliencia, decisiones de diseño (ADRs) y pruebas de carga reproducibles para la **Entrega 4**.

---

## 1. Cómo levantar el entorno y el servicio legacy

### 1.1. Requisitos previos y variables de entorno

El servicio legacy corre **exclusivamente dentro de la red interna de Docker** (`default` bridge network de Docker Compose) sin exponer puertos al host, cumpliendo con la restricción de aislamiento del enunciado.

Las variables de configuración y la sesión real (`token.json`) **no se versionan en Git** y deben configurarse localmente a partir de `.env.example` siguiendo el paso a paso del [`README.md`](../README.md):

| Variable | Valor por defecto | Descripción |
| :--- | :--- | :--- |
| `LEGACY_CLIMA_BASE_URL` | `http://clima-legacy:9978` | URL interna del contenedor `clima-legacy` consumida por el backend. |
| `LEGACY_CLIMA_API_TOKEN` | *(definida en `.env`, sin default)* | Token Bearer emitido en consola por el binario al autenticar con una cuenta `@frba.utn.edu.ar`. |
| `LEGACY_CLIMA_TOKEN_DIR` | `./legacy-clima/secrets` *(opcional)* | Carpeta local que contiene el archivo `token.json` real montado como solo lectura en el contenedor. |
| `LEGACY_CLIMA_TOKEN_JSON` | *(vacía en local; opcional para nube)* | Contenido JSON completo de `token.json` inyectado como secreto cuando no se usa volumen local. |
| `WEATHERAPI_API_KEY` | *(definida en `.env`)* | API Key de WeatherAPI.com (proveedor primario y fallback automático). |

### 1.2. Comandos para iniciar el stack completo

Antes del primer arranque en un clone limpio, completá la autenticación inicial única con el binario (ver sección *Autenticación inicial del Proveedor de Clima Legacy* en [`README.md`](../README.md)) para dejar listos `legacy-clima/secrets/token.json` y `LEGACY_CLIMA_API_TOKEN` en `.env`.

```powershell
# 1. Construir e iniciar todos los contenedores en segundo plano (mongodb, clima-legacy, backend, frontend y observabilidad)
docker compose up -d --build

# 2. Verificar que los servicios estén en estado Up / healthy
docker compose ps

# 3. Inspeccionar los logs del contenedor legacy (session restored, bridge socat y supervisor)
docker compose logs -f clima-legacy
```

Para detener únicamente el proveedor legacy (por ejemplo, para simular una caída total del contenedor y verificar el fallback automático a `WeatherAPI`):

```powershell
docker compose stop clima-legacy
```

Y para volver a levantarlo:

```powershell
docker compose start clima-legacy
```

### 1.3. Arquitectura interna del contenedor `clima-legacy`

El binario provisto por la cátedra (`bin/bin/tacs-linux-amd64`) presenta tres particularidades operativas que se resuelven dentro de `legacy-clima/`:

1. **Bridge TCP interno (`socat`)**: El binario escucha únicamente en loopback (`127.0.0.1:9977`, `main.main` en `0x9DE951`), lo que impide recibir conexiones directas en la interfaz `eth0` del contenedor. `legacy-clima/entrypoint.sh` levanta `socat TCP-LISTEN:9978,bind=0.0.0.0,fork,reuseaddr TCP:127.0.0.1:9977`, exponiendo el puerto `9978` sólo a la red interna de Docker Compose (`expose: ["9978"]`, sin `ports:` hacia el host).
2. **Supervisor de proceso con reinicio automático**: Dado que el binario sufre crashes aleatorios (`os.Exit(1)`), `legacy-clima/entrypoint.sh` envuelve la ejecución de `/app/tacs-linux-amd64` en un bucle supervisor que detecta la caída del proceso y lo relanza automáticamente en `1s` sin perder el contenedor ni su dirección IP, complementado con `restart: unless-stopped` en `docker-compose.yaml`.
3. **Persistencia e inyección segura de sesión real (`token.json`)**: El binario busca al iniciar el archivo `~/.config/tacs/token.json` (`/root/.config/tacs/token.json` en el contenedor) e imprime `session restored` sin pedir login interactivo. `docker-compose.yaml` monta en modo solo lectura la carpeta local `legacy-clima/secrets/` (ignorando `**/token.json` en `.gitignore`) en `/run/secrets/clima-legacy:ro` —configurable mediante `LEGACY_CLIMA_TOKEN_DIR`—, mientras que en despliegues en la nube como Render `entrypoint.sh` admite tanto la variable secreta `LEGACY_CLIMA_TOKEN_JSON` como Render Secret Files (`/etc/secrets/token.json`). Al iniciar, `entrypoint.sh` valida la presencia de esa sesión real y la copia a `/root/.config/tacs/token.json` con permisos `600`; si falta, imprime instrucciones claras de inicio de sesión y termina con código de error `1`.

---

## 2. Autenticación y cuenta institucional

- **Cuenta institucional utilizada para telemetría**: `lherdegen@frba.utn.edu.ar` *(documentada únicamente como referencia del entregable; no existe ninguna cuenta por defecto en código ni en `docker-compose.yaml`, cada desarrollador autentica con su propia cuenta `@frba.utn.edu.ar`)*.
- **Dominio institucional requerido**: El binario exige completar un inicio de sesión real con Google OAuth 2.0 utilizando una cuenta del dominio `@frba.utn.edu.ar` (validado con `^[a-zA-Z0-9._%+-]+@frba\.utn\.edu\.ar$`).
- **Secretos fuera de Git**: Ni el archivo de sesión OAuth (`token.json`) ni el token Bearer emitido (`LEGACY_CLIMA_API_TOKEN`) se versionan ni se documentan con valores reales (`.gitignore` excluye `.env`, `token.json` y `**/token.json`).
- **Estabilidad del token**: El token Bearer impreso por el binario tras la autenticación inicial es determinístico para la cuenta autenticada y permanece válido entre reinicios del servicio siempre que el contenedor restaure la sesión real (`token.json`).

---

## 3. Metodología de descubrimiento del binario

Como no se dispone del código fuente del binario (`bin/bin/tacs-*`), su comportamiento se relevó combinando **dos enfoques complementarios**:

1. **Observación empírica (Caja Negra)**:
   - **Arranque interactivo y lectura de consola**: Observación de los anuncios de cambio de estado minuto a minuto y de los mensajes de sesión (`no session found` vs `session restored`).
   - **Sondeo de casos felices y casos borde**: Pruebas directas sobre `/healthz`, `/readyz`, `/ping` y `/rpc` (con y sin token, con coordenadas fuera de rango, sin `id`, con `id` numérico/repetido y métodos inexistentes).
   - **Monitoreo continuo (~10 minutos, sondeando cada 2 s)**: Clasificación de respuestas y construcción de la línea de tiempo real de las fases del servicio, midiendo latencia sana (`< 1 ms`) y concurrencia (`30` pedidos en paralelo respondidos en pocos milisegundos).
2. **Ingeniería inversa estática (Caja Blanca sobre el binario Go)**:
   - Desensamblado de `tacs-linux-amd64` (binario Go `tacs-bin`, commit `28ea1c44f97ebc9e98fb6575e800730e0f356755`) e inspección de las funciones `main.main`, `main.rollDice`, `main.forecastRPC`, `main.malformed`, `main.forecastFor`, `main.signToken` y `main.verifyToken`, determinando las **probabilidades exactas** programadas y resolviendo todas las incógnitas que el sondeo de caja negra no podía asegurar con certeza.

### 3.1. Datos básicos del servicio

| Aspecto | Comportamiento observado y verificado |
| :--- | :--- |
| **Dirección de escucha** | `127.0.0.1:9977` (únicamente loopback local). |
| **Autenticación** | Header `Authorization: Bearer <token>`. El token es emitido por el binario tras el login con Google y no caduca entre reinicios. |
| **Login inicial** | OAuth de Google restringido al dominio `frba.utn.edu.ar`, con servidor de callback efímero en `localhost:<puerto aleatorio>`. |
| **Archivo de sesión** | Se guarda como `token.json` en `os.UserConfigDir()/tacs/` (`~/.config/tacs/token.json` en Linux, `~/Library/Application Support/tacs/token.json` en macOS, `%AppData%\tacs\token.json` en Windows). Al reiniciar con ese archivo presente, imprime `session restored` y no pide login. |
| **Latencia en estado sano** | `< 1 ms` por request local (`< 5 ms` a través del bridge de red en Docker). |
| **Concurrencia** | Soporta `30+` pedidos simultáneos en pocos milisegundos (goroutine por request del servidor HTTP estándar de Go). |
| **Cuantización / Redondeo** | Coordenadas redondeadas a **2 decimales** (`-34.6037` pasa a `-34.6`) y timestamp truncado a **la hora en punto UTC** (`18:25` pasa a `18:00`). |

### 3.2. Mapa completo de Endpoints

| Endpoint | Auth | Qué devuelve | Particularidades |
| :--- | :---: | :--- | :--- |
| `GET /healthz` | No | `200 ok` (`text/plain`) | Devuelve `503 unresponsive` durante la fase `UNRESPONSIVE` (`state = 2`). |
| `GET /readyz` | No | `200 ok` o `503 not ready` (`text/plain`) | Oscila: devuelve `503 not ready` tanto en la fase `NOT READY` (`state = 1`) como en `UNRESPONSIVE` (`state = 2`). |
| `GET /ping` | Bearer | `200` con el email del dueño del token; `401` si falta o es inválido | Hereda el `503 unresponsive` cuando el servicio está en fase `UNRESPONSIVE`. |
| `POST /rpc` | Bearer | Envelope JSON `{id, status, result \| error}` | Sin token devuelve HTTP `401` con envelope de error. Sufre fallas inyectadas por request incluso en fase `OK`. |

> **Nota sobre rutas inválidas**: Los errores de ruta o método HTTP (`404 Not Found`, `405 Method Not Allowed`) devuelven texto plano (`text/plain`), no un envelope JSON.

---

## 4. Fases del servicio y catálogo exhaustivo de fallas

El binario inyecta fallas en **dos capas independientes**:
- **Capa 1 — De estado global (cada 60 s, función `main.rollDice` en `0x9DF3E0`)**: Un reloj interno (`time.NewTicker(60s)`) cambia la fase del servidor cada minuto, afectando a todos los endpoints a la vez y anunciando el nuevo estado por consola.
- **Capa 2 — Por request individual (aleatoria en `POST /rpc`, función `main.forecastRPC` en `0x9DBD40`)**: Afecta a llamadas sueltas a `/rpc` incluso cuando el servicio está en fase `OK`. Ninguna sonda de salud (`/healthz` o `/readyz`) puede anticiparla.

### 4.1. Fases globales del servicio (Ticker de 60 segundos)

| Fase | Estado interno | Probabilidad exacta por minuto (`main.rollDice`) | `/healthz` | `/readyz` | `/ping` | `/rpc` |
| :--- | :---: | :---: | :---: | :---: | :---: | :--- |
| **OK** | `state = 0` | **63.0%** (`0.90 × 0.70`) | `200 ok` | `200 ok` | `200 <email>` | Responde (con 40% de fallas por request: 20% hang + 20% corrupto) |
| **NOT READY** | `state = 1` | **13.5%** (`0.90 × 0.15`) | `200 ok` | `503 not ready` | `200 <email>` | Sigue respondiendo igual que en `OK` |
| **UNRESPONSIVE** | `state = 2` | **13.5%** (`0.90 × 0.15`) | `503 unresponsive` | `503 not ready` | `503 unresponsive` | Rechazo inmediato `HTTP 503` durante ~1 min; luego se recupera solo |
| **CRASH** | `os.Exit(1)` | **10.0%** (`r1 < 0.10`) | Conexión rechazada | Conexión rechazada | Conexión rechazada | El proceso muere con `✗ server crashed` / `internal fault, exiting` |

Ejemplo de línea de tiempo real observada durante una corrida de 10 minutos (un tick por minuto):

```text
22:19 OK -> 22:20 NOT READY -> 22:21 NOT READY -> 22:22 UNRESPONSIVE -> 22:23 OK
22:24 OK -> 22:25 NOT READY -> 22:26 UNRESPONSIVE -> 22:27 OK -> 22:28 CRASH
```

*(Nota estadística: Con una probabilidad de crash de $p = 0.10$ por minuto, el tiempo medio hasta la caída sigue una distribución geométrica con esperanza $E[T] = 1 / 0.10 = 10\text{ minutos}$, coincidiendo con el crash observado al minuto 9).*

---

### 4.2. Catálogo completo de las 12 fallas y particularidades detectadas

| # | Falla / Particularidad | Evidencia y tasa (Empírica vs. Exacta en binario) | Cómo se detectó | Mitigación implementada |
| :---: | :--- | :--- | :--- | :--- |
| **1** | **El proceso muere abruptamente (`os.Exit(1)`) y no vuelve solo** | `✗ server crashed` (~9 min en corrida empírica; **10.0% por minuto** exacto en `main.rollDice`). Luego da conexión rechazada. | Consola del binario, dashboard y desensamblado de `0x9DF3E0` | Bucle supervisor en `entrypoint.sh` que relanza el binario en `1s` + `restart: unless-stopped` en Docker. |
| **2** | **Fase `UNRESPONSIVE`: todo devuelve `503` durante 1 minuto y se recupera solo** | Muestras continuas con `503 unresponsive` durante 60 s (**13.5% por minuto** en `main.rollDice`). | Sondeo periódico y desensamblado (`state = 2`) | **No se reinicia el contenedor por un 503**. El Circuit Breaker se abre y activa el fallback automático a `WeatherAPI`. |
| **3** | **Cuelgues infinitos (`Hang`): el request nunca responde** | Timeouts de cliente en fase `OK` (~12% en 100 muestras; **20.0% exacto** en `main.forecastRPC` vía `<-r.Context().Done()`). | Sondeo con `curl --max-time` y análisis de `0x9DBD40` | `connect-timeout = 250ms` y `read-timeout = 350ms` en `LegacyClimaConfig` + `Retry` con backoff exponencial y jitter + `TimeLimiter` (`1300ms`) y presupuesto total por request (`2500ms`). |
| **4** | **JSON sintácticamente corrupto con `HTTP 200 OK`** | `=` en lugar de `:` (`"lon"=-58.38`), comilla faltante (`"condition:"partly`) o coma colgante `,}` (~7% empírico; **12.0% exacto** sumando 3 de las 5 ramas de `main.malformed`). | Validador, sondeo y análisis de `main.malformed` (`0x9DCBE0`) | Parseo estricto en `LegacyClimaValidador`: lanza `RespuestaClimaInvalidaException`, no se cachea y se reintenta. |
| **5** | **Respuesta JSON truncada a la mitad con `HTTP 200 OK`** | Cuerpo cortado en `"timestamp":` o a mitad del objeto (**4.0% exacto** en `main.malformed`: `raw[:len(raw)/2]`). | Tamaño de respuesta anómalo y análisis de `0x9DCBE0` | Rechazo en `LegacyClimaValidador` (`JacksonException` -> `RespuestaClimaInvalidaException`) + `Retry`. |
| **6** | **HTML `502 Bad Gateway` en lugar de JSON pero con `HTTP 200 OK`** | Devuelve `<html><body><h1>502 Bad Gateway</h1>...</body></html>` con código `200` (~4% empírico; **4.0% exacto** en `main.malformed`). | Sondeo y análisis de `0x9DCBE0` | `LegacyClimaValidador` rechaza cuerpos que no sean objetos JSON válidos con `status: "OK"`, disparando `Retry`. |
| **7** | **Errores lógicos de RPC (`status: "ERROR"`)** | Envelopes de error por `UNKNOWN_METHOD` / `METHOD_NOT_FOUND`, `INVALID_ARGUMENT` / `INVALID_PARAMS` o `PARSE_ERROR`. | Script de sondeo de casos borde y `main.forecastRPC` | Se interpreta el envelope; los errores `4xx` (`HttpClientErrorException`) se excluyen en `ignore-exceptions` del Retry para no reintentar errores de cliente. |
| **8** | **`/readyz` oscila a `503` mientras `/healthz` está en `200 OK`** | Fase `NOT READY` de 1 o 2 minutos seguidos (**13.5% por minuto** en `main.rollDice`), donde `/rpc` sigue funcionando. | Consola del binario y sondeo de `/readyz` | No se usa para reiniciar ni para bloquear llamadas: `ChequeoSaludClimaJob` (`@Scheduled` cada 15 s con `@SchedulerLock`) invoca `LegacyProveedorClima.verificarSalud()` (`/healthz` + `/readyz`) y reporta el estado a `MonitorProveedoresClima` con histéresis (`2` muestras consecutivas) para registrar `DEGRADADO` sin aleteo en las estadísticas de admin. |
| **9** | **Campo `id` no confiable en el request RPC** | Sin `id` devuelve `"id": null`; acepta `id` numéricos o repetidos sin quejarse. | Script de sondeo (`sin id`, `id numerico`, `id repetido`) | `LegacyForecastClient` genera un `UUID` único por intento y `LegacyClimaValidador` exige que el `id` devuelto coincida exactamente con el enviado. |
| **10** | **Listener restringido a loopback (`127.0.0.1:9977`)** | Banner de arranque y `net.Listen("tcp", "127.0.0.1:9977")`. Inaccesible desde otros contenedores. | Consola y pruebas de red en Docker | Forwarder `socat` dentro del contenedor `clima-legacy` que escucha en `0.0.0.0:9978` y reenvía a `127.0.0.1:9977`. |
| **11** | **Login interactivo con navegador en el primer arranque** | Imprime `no session found` y abre un callback OAuth en `localhost` esperando un navegador. | Primer arranque en frío | Login interactivo real una única vez con cuenta `@frba.utn.edu.ar` e inyección del `token.json` generado fuera de Git (volumen `:ro` desde `legacy-clima/secrets/token.json` o variable `LEGACY_CLIMA_TOKEN_JSON`), validado al arrancar por `entrypoint.sh`. |
| **12** | **Redondeo silencioso de ubicación y hora** | `-34.6037` pasa a `-34.6`, `18:25` pasa a `18:00:00Z`. | Caso feliz de `/rpc` y desensamblado de `main.forecastFor` | `LegacyForecastClient` convierte la hora local (`ZoneId.systemDefault()`, configurada en `America/Argentina/Buenos_Aires`) a `Instant` UTC truncado a la hora (`timestamp.UTC().Truncate(1h)`) y normaliza la clave de caché Caffeine como `(round(lat, 2), round(lon, 2), timestampUtcTruncado)`. |

---

### 4.3. Resolución de las hipótesis pendientes del relevamiento empírico

Las 5 dudas que habían quedado abiertas durante las pruebas iniciales de caja negra quedaron completamente resueltas al inspeccionar el binario:

1. **Ruta de la sesión en Linux dentro del contenedor**:
   - Confirmado: el binario utiliza `os.UserConfigDir()` de la librería estándar de Go, que en Linux resuelve a `$HOME/.config/tacs/token.json` (`/root/.config/tacs/token.json` dentro del contenedor). Al encontrar el archivo `token.json` generado tras un inicio de sesión real con Google OAuth 2.0, el binario imprime `session restored` y levanta directamente `127.0.0.1:9977` sin pedir login interactivo.
2. **Estabilidad del token Bearer y renovación de sesión OAuth**:
   - Confirmado: el token Bearer emitido por el binario para autenticar `/rpc` y `/ping` se valida localmente en memoria y permanece estable entre reinicios, mientras que el archivo `token.json` conserva las credenciales OAuth 2.0 reales (incluido el `refresh_token`) para que el binario restaure y renueve la sesión con Google automáticamente al reiniciar el proceso.
3. **Comportamiento ante coordenadas extremas (`lat: 999`, `0,0`, Polo Norte `90,0`)**:
   - Confirmado en `main.forecastRPC`: el binario valida estrictamente `lat >= -90.0 && lat <= 90.0` y `lon >= -180.0 && lon <= 180.0`. Por lo tanto, `lat: 999` es rechazado siempre con error de argumento inválido (`INVALID_ARGUMENT`), mientras que `(0, 0)` y el Polo Norte `(90, 0)` son coordenadas válidas y devuelven pronóstico determinístico (con temperatura base ecuatorial o polar según `abs(lat)`).
4. **Causa exacta del crash (`os.Exit(1)`)**:
   - Confirmado: **no es por uptime acumulado ni por memory leak**, sino puramente probabilístico. En cada tick de 60 segundos de `main.rollDice` (`0x9DF3E0`), el binario evalúa `rand.Float64() < 0.10` y, si se cumple, imprime `internal fault, exiting` y termina el proceso con código `1`.
5. **Algoritmo determinístico de generación meteorológica (`main.forecastFor` en `0x9DD420`)**:
   - El binario cuantiza `latQ = round(lat * 100)`, `lonQ = round(lon * 100)` y `tsUTC = timestamp.UTC().Truncate(1h)`, construye la cadena `"%d:%d:%d"` y calcula un hash **FNV-1a de 64 bits** (`offset = 14695981039346656037`, `prime = 1099511628211`) que alimenta un generador pseudoaleatorio **PCG** (`multiplier = 6364136223846793005`, `increment = 1442695040888963407`). Con ello modela la estación del año (invirtiendo la fase en el hemisferio sur cuando `lat < 0`) y el ciclo solar diurno para calcular `condition`, `temperature_c`, `feels_like_c`, `humidity_pct`, `precipitation_probability_pct`, `precipitation_mm`, `wind_kph` y `wind_direction`.

---

## 5. Decisiones de diseño (ADRs) y parámetros de resiliencia

### ADR-L1: Pipeline de resiliencia y justificación de parámetros

El cliente del proveedor legacy ([`LegacyForecastClient`](../backend/src/main/java/com/tacs/backend/services/implem/legacyclima/LegacyForecastClient.java) + [`LegacyProveedorClima`](../backend/src/main/java/com/tacs/backend/services/implem/legacyclima/LegacyProveedorClima.java)) aplica una cadena de decoradores en el siguiente orden desde la capa más externa hacia la llamada HTTP:

$$\text{SelectorProveedorClima (Fallback)} \rightarrow \text{Caché Caffeine Normalizada} \rightarrow \text{RateLimiter (Usuario} \rightarrow \text{Global)} \rightarrow \text{CircuitBreaker} \rightarrow \text{TimeLimiter (Presupuesto)} \rightarrow \text{Retry (Backoff + Jitter)} \rightarrow \text{RestClient (Timeouts)} \rightarrow \text{LegacyClimaValidador}$$

| Decisión / Mecanismo | Valor configurado (`application.properties`) | Justificación técnica y cuantitativa |
| :--- | :--- | :--- |
| **Timeouts de conexión/lectura y Presupuesto Total (`TimeLimiter`)** | Legacy: `connect = 250ms`, `read = 350ms`, `TimeLimiter = 1300ms`<br>WeatherAPI: `connect = 400ms`, `read = 700ms`, `TimeLimiter = 1000ms`<br>Total request: `clima.operacion.timeout-total-ms = 2500ms` (`cancel-running-future = true`) | En estado sano el binario responde en `< 1 ms` (`< 5 ms` por red Docker); toda espera `> 350 ms` corresponde al **20% de cuelgues infinitos** (`<-r.Context().Done()`). Con `wait = 100ms` (`x2`, jitter $\pm 50\%$, backoffs máximos `150ms + 300ms = 450ms`), dos cuelgues + un 3er intento sano completan en `350 + 150 + 350 + 300 + 5 = 1155ms < 1300ms`, mientras que 3 cuelgues se cortan a los `1300ms`. Sumado al fallback en WeatherAPI (`<= 200ms RL + 1000ms TL = 1200ms`) y propagando el tiempo restante en `ContextoProveedorClima`, el peor caso completo queda acotado a **`<= 2.5 s`** cancelando el futuro en curso para liberar recursos. |
| **Validación estricta de payload HTTP 200** | [`LegacyClimaValidador`](../backend/src/main/java/com/tacs/backend/services/implem/legacyclima/LegacyClimaValidador.java) | El 20% de las respuestas de `/rpc` llegan con `HTTP 200 OK` pero cuerpo corrupto (JSON truncado, sin comillas, con `=`, con `,}` o HTML `502`). Se valida sintaxis JSON, coincidencia exacta del `UUID` en `id`, `status == "OK"`, presencia/formato `Instant` y coincidencia exacta de `result.timestamp` con el timestamp UTC enviado, presencia de campos numéricos y rangos físicos (`temperatura ∈ [-90, 65] °C`, `lluvia ∈ [0, 100] %`, `viento ∈ [0, 400] km/h`). |
| **Retry con Backoff Exponencial y Jitter** | Legacy: `max-attempts = 3`, `wait-duration = 100ms`, `multiplier = 2`, `randomized-wait-factor = 0.5`<br>WeatherAPI: `max-attempts = 2`, `wait-duration = 150ms` | En fase `OK`/`NOT READY`, cada intento individual en Legacy tiene $40\%$ de probabilidad de fallar ($20\%$ hang + $20\%$ corrupto). Con 3 intentos independientes, la tasa de fallo por consulta cae de $40\%$ a $0.40^3 = \mathbf{6.4\%}$ (**93.6% de éxito directo** en el primer miss de caché). El jitter de $\pm 50\%$ evita sincronizar reintentos concurrentes, manteniendo el total de backoffs en `<= 450ms`. |
| **Excepciones que NO se reintentan** | `CallNotPermittedException`<br>`RequestNotPermitted`<br>`HttpClientErrorException` (`4xx`) | Si el Circuit Breaker está abierto, el Rate Limiter rechazó la llamada o hubo un error `4xx` de cliente, reintentar sólo agregaría latencia inútil. |
| **Circuit Breaker** | `sliding-window-size = 10`<br>`minimum-number-of-calls = 5`<br>`failure-rate-threshold = 50%`<br>`wait-duration-in-open-state = 20s`<br>`half-open-calls = 3`<br>`ignore-exceptions`: `RequestNotPermitted`, `HttpClientErrorException` | Ubicado **por fuera del Retry** (`Decorators.ofSupplier(...).withRetry(...).withCircuitBreaker(...)`): sólo registra una falla si los 3 intentos de una consulta fracasan ($6.4\%$ en fase `OK`, muy por debajo del umbral del $50\%$). Además ignora `4xx` (`HttpClientErrorException`, como un `401` por token mal configurado) para no abrir el circuito por errores de cliente. Durante `UNRESPONSIVE` (`503`) o caída del contenedor, abre tras 5 fallas y deriva al fallback en `< 1 ms`. |
| **Caché Caffeine con normalización** | Legacy: `TTL = 30 min`, clave `(round(lat, 2), round(lon, 2), timestampUtcTruncado)`<br>WeatherAPI: `forecast.json` `TTL = 30 min`, `current.json` `TTL = 5 min` (`sync = true`) | Como `main.forecastFor` cuantiza a 2 decimales y trunca a la hora en punto en UTC (`timestamp.UTC().Truncate(1h)`), el cliente convierte `LocalDateTime` local (`ZoneId.systemDefault()`, configurada por `TimeConfig` en `America/Argentina/Buenos_Aires`) a `Instant` UTC truncado a la hora antes de indexar la caché y enviar el RPC. En WeatherAPI, tanto `forecast.json` como `current.json` se cachean vía `WeatherApiForecastClient` (`sync = true`) para evitar quemar el rate limit durante ráfagas en fallback, contabilizando hits/misses en `MonitorProveedoresClima`. |
| **Rate Limiting en dos niveles y respaldo** | Legacy por usuario: `5 req/s`<br>Legacy global: `20 req/s` (`timeout = 0`)<br>WeatherAPI: `20 req/s` (`timeout-duration = 200ms`) | En Legacy, el límite por usuario es estrictamente menor que el global y se evalúa **primero** (decorador más externo), aislando usuarios abusivos sin consumir cupo global. Los rechazos (`RateLimitClimaExcedidoException`) no tocan el Circuit Breaker ni se reintentan, activan el fallback inmediato a `WeatherAPI` y en la capa HTTP se mapean a `429 Too Many Requests` (`Retry-After: 1`) en lugar de `503`. En `WeatherAPI`, `20 req/s` + `timeout-duration = 200ms` absorben ráfagas de fallback sin cascadas de `503`. |
| **Healthcheck de Docker + Supervisor** | `curl -fsS http://127.0.0.1:9978/healthz`<br>`interval: 15s`, `retries: 3` | Permite que Docker observe la salud real sin matar el contenedor ante un fallo aislado, mientras `entrypoint.sh` levanta el binario en `1s` cuando ocurre el crash `os.Exit(1)`. |

> **Verificación automatizada con stubs HTTP reales:** [`LegacyClimaResilienceStubTest`](../backend/src/test/java/com/tacs/backend/services/implem/legacyclima/LegacyClimaResilienceStubTest.java) levanta servidores `HttpServer` embebidos en puertos efímeros (`127.0.0.1:0`) junto con la configuración real de `application.properties` para validar `read-timeout` reales, el tope de tiempo total (`2500ms`), la apertura y protección del Circuit Breaker (`~40%` de fallas recuperables, `401`, `503` sostenido y umbral exacto `50%`) y el fallback concurrente sin depender del binario.

### ADR-L2: Selección de proveedor por usuario y Fallback automático a `WeatherAPI`

1. **Preferencia persistida por usuario (`US 1`)**: Cada `Usuario` posee `proveedorClimaPreferido` (`WEATHER_API` por defecto o `LEGACY`), modificable en tiempo real mediante `PATCH /api/usuarios/me/proveedor-clima` y desde el switch rápido en la barra de navegación (`Navbar.tsx`).
2. **Consultas interactivas vs. Jobs en segundo plano (`US 2`)**:
   - En `GET /api/actividades/{id}/clima`, se utiliza el proveedor preferido del **usuario autenticado que realiza la consulta** (o del organizador si la consulta es anónima).
   - En `ChequeoClimaJob` y en la búsqueda automática de alternativas de `VotacionesServiceImplem`, se establece en `ContextoProveedorClima` el proveedor preferido del **organizador de la actividad**.
3. **Fallback transparente y degradación explícita (`US 3`)**:
   - Si el proveedor seleccionado es `LEGACY` y falla tras los reintentos (o es rechazado por Circuit Breaker / Rate Limiter), [`SelectorProveedorClima`](../backend/src/main/java/com/tacs/backend/services/implem/clima/SelectorProveedorClima.java) invoca automáticamente a `WeatherApiProveedorClima` para el resto de la request y devuelve `PronosticoRespuestaDto` con `proveedorSeleccionado = LEGACY`, `proveedorUtilizado = WEATHER_API`, `fallbackActivo = true` y un `mensajeEstado` explicativo que se muestra en un banner de advertencia en [`ActivityDetail.tsx`](../frontend/src/features/activities/views/ActivityDetail.tsx).
   - Si aun así alguno o ambos proveedores no pueden responder (por caída simultánea o saturación de rate limit), `ActividadesServiceImplem.obtenerClimaActividad` degrada explícitamente devolviendo `200 OK` con `degradado = true` y `mensajeEstado` claro (sin propagar `503`), y `ActivityDetail.tsx` renderiza el aviso manteniendo completamente operativa la actividad y sus votaciones.
4. **Telemetría persistida, sondeo periódico de salud y panel de administración (`US 4`)**:
   - [`ChequeoSaludClimaJob`](../backend/src/main/java/com/tacs/backend/scheduling/ChequeoSaludClimaJob.java) ejecuta un sondeo periódico (`@Scheduled` cada `15s` por defecto mediante `clima.salud.intervalo-ms`, coordinado con `@SchedulerLock`) sobre `LegacyProveedorClima.verificarSalud()` (`/healthz` y `/readyz`) y reporta el estado real al monitor.
   - [`MonitorProveedoresClima`](../backend/src/main/java/com/tacs/backend/services/implem/clima/MonitorProveedoresClima.java) contabiliza por cada proveedor (`WEATHER_API` y `LEGACY`) llamadas totales, éxitos, errores, respuestas HTTP 200 inválidas/corruptas, timeouts, rechazos de rate limit, fallbacks activados, `cacheHits`, `cacheMisses` y `cacheHitRatio` **sin mutar el estado global en cada intento individual**. Las transiciones registradas en `historialEstado` (ventana acotada de hasta `200` transiciones) corresponden exclusivamente a cambios reales de salud: confirmaciones del sondeo periódico con histéresis (`clima.salud.histeresis-muestras = 2`, evitando aleteo ante fallas aisladas o reinicios de `1s`) y transiciones del Circuit Breaker (`CLOSED`, `HALF_OPEN`, `OPEN`), deduplicadas contra el estado efectivo.
   - Los contadores acumulados (incluidos hits/misses de caché) y el historial de transiciones se persisten en MongoDB (colección `metricas_proveedores_clima`, vía [`MetricasProveedorClimaRepositoryImpl`](../backend/src/main/java/com/tacs/backend/persistence/repositories/MetricasProveedorClimaRepositoryImpl.java) con operadores atómicos `$inc`, `$set` y `$push` con `$slice`), volcándose de forma asíncrona coalescida (sin penalizar la latencia de cada request) y sincrónica al apagar (`@PreDestroy`), e hidratándose automáticamente al iniciar la aplicación. Se exponen en `GET /api/admin/estadisticas` y se visualizan en [`AdminStats.tsx`](../frontend/src/features/admin/views/AdminStats.tsx) (mostrando fecha + hora cuando el historial abarca más de un día).

---

## 6. Diagramas de arquitectura y secuencia

### 6.1. Diagrama de despliegue y red de contenedores

```mermaid
flowchart LR
    subgraph Host["Host / Navegador"]
        Browser["React SPA (Vite / Nginx :80)"]
    end

    subgraph DockerNet["Red Interna Docker Compose (bridge)"]
        Frontend["Contenedor frontend\nNginx :80"]
        Backend["Contenedor backend\nSpring Boot :8080\nResilience4j + Caffeine"]
        Mongo["Contenedor mongodb\nMongo 6 :27017"]

        subgraph LegacyContainer["Contenedor clima-legacy (sin puertos al host)"]
            Socat["socat\n0.0.0.0:9978 -> 127.0.0.1:9977"]
            Supervisor["entrypoint.sh\nSupervisor loop (1s restart)\n+ token.json real (secreto montado)"]
            Binario["tacs-linux-amd64\n127.0.0.1:9977"]
        end
    end

    subgraph Externo["Internet"]
        WeatherAPI["WeatherAPI.com\n(Proveedor Primario / Fallback)"]
    end

    Browser -->|HTTP :80| Frontend
    Frontend -->|Proxy /api :8080| Backend
    Backend -->|Mongo Wire :27017| Mongo
    Backend -->|HTTP :9978 /rpc, /healthz, /readyz| Socat
    Socat -->|Loopback :9977| Binario
    Supervisor -->|Monitorea y relanza| Binario
    Backend -->|HTTPS REST| WeatherAPI
```

### 6.2. Diagrama de secuencia de consulta de clima con resiliencia y fallback

```mermaid
sequenceDiagram
    autonumber
    actor U as Usuario (LEGACY)
    participant C as ActividadesController
    participant S as SelectorProveedorClima
    participant Cache as Caffeine Cache
    participant R as LegacyClimaResilience
    participant V as LegacyClimaValidador
    participant L as clima-legacy (:9978)
    participant W as WeatherApiProveedorClima

    U->>C: GET /api/actividades/{id}/clima
    C->>S: obtenerPronosticoDetallado(ubicacion, fecha)
    S->>Cache: obtenerPronostico(round(lat,2), round(lon,2), timestampUtcTruncado)
    alt Cache Hit
        Cache-->>S: Clima cacheado (registra cacheHit)
        S-->>C: PronosticoRespuestaDto(LEGACY, fallback=false)
    else Cache Miss
        Cache->>R: ejecutarProtegido(usuario, supplier)
        R->>R: Verificar RateLimiter (usuario -> global), CircuitBreaker y TimeLimiter (1.3s)
        loop Hasta 3 intentos (Retry con Backoff Exponencial + Jitter)
            R->>L: POST /rpc (Bearer Token, read-timeout 350ms)
            L-->>R: Respuesta HTTP (200 OK / 503 / Hang / JSON o HTML corrupto)
            R->>V: validarYMapea(rawBody, requestId, timestampEsperado)
        end
        alt Algún intento devuelve JSON válido
            V-->>Cache: Clima válido (almacena en caché)
            Cache-->>S: Clima
            S-->>C: PronosticoRespuestaDto(LEGACY, fallback=false)
        else Fallo tras 3 intentos, Timeout, RateLimit o CircuitBreaker OPEN
            R-->>S: Excepción capturada y contabilizada en MonitorProveedoresClima
            S->>W: obtenerPronostico(ubicacion, fecha) [Fallback Automático]
            W-->>S: Clima desde WeatherAPI
            S-->>C: PronosticoRespuestaDto(seleccionado=LEGACY, utilizado=WEATHER_API, fallback=true)
        end
    end
    C-->>U: 200 OK PronosticoRespuestaDto (con metadatos de proveedor y estado)
```

---

## 7. Prueba de carga reproducible (2 escenarios)

Se incluye el script automatizado [`scripts/load-test-legacy.ps1`](../scripts/load-test-legacy.ps1) (compatible con Windows PowerShell 5.1 y PowerShell 7+) para ejercitar de forma concurrente y sin sesgo de caché los **dos escenarios requeridos por la cátedra**:

1. **Escenario 1 (`LegacyActivo` — `clima-legacy` encendido con fallas aleatorias)**: Crea usuarios virtuales independientes con preferencia `LEGACY`, genera actividades con coordenadas únicas no repetidas y dispara todas las consultas en paralelo mediante un `RunspacePool` con barrera de arranque simultáneo contra `GET /api/actividades/{id}/clima`.
2. **Escenario 2 (`LegacyCaido` — `clima-legacy` detenido)**: Detiene el contenedor `clima-legacy` (`docker compose stop clima-legacy`), crea un segundo lote de actividades con coordenadas disjuntas respecto del Escenario 1, ejecuta la misma ráfaga concurrente para verificar la apertura del Circuit Breaker y el fallback automático a `WeatherAPI`, y al finalizar vuelve a iniciar el contenedor (`docker compose start clima-legacy`).

### 7.1. Diseño metodológico (concurrencia real y sin hits accidentales de caché)

Para medir el comportamiento real del pipeline de resiliencia (timeouts, retries, circuit breaker, rate limiting y fallback) en lugar de medir únicamente aciertos de caché en memoria:

- **Usuarios virtuales independientes (`min(Concurrency, TotalRequests)`)**: Cada hilo usa su propia cuenta registrada y autenticada con `proveedorClima = LEGACY`. De este modo el limitador por usuario (`5 req/s`) no frena artificialmente a todos los workers bajo una sola identidad y se ejercitan tanto el limitador global (`20 req/s`) como el aislamiento por usuario.
- **Coordenadas únicas por request y por escenario**: En el modo por defecto (sin `-ReuseLocations`), cada petición consulta una actividad propia con coordenadas únicas dentro de Argentina continental en una grilla de paso `0.02°` (el doble de la cuantización `0.01°` de `LegacyProveedorClima.redondearDosDecimales`) más un desplazamiento aleatorio por corrida y un offset de `-2.00°` de latitud para el Escenario 2. Así cada request dispara cache misses reales y no comparte claves con el escenario previo.
- **Sincronización de ráfaga y deltas reales**: Todos los workers esperan una barrera (`CountdownEvent` + `ManualResetEventSlim`) antes de iniciar el cronómetro global y realizan llamadas HTTP mediante `System.Net.Http.HttpClient`. Cuando se proveen credenciales de administrador (`-AdminPass` o `$env:ADMIN_PASSWORD`), el script toma un snapshot de `GET /api/admin/estadisticas` antes y después de cada escenario e informa el **delta** exacto (`DeltaLlamadas`, `DeltaExitosas`, `DeltaInvalidas`, `DeltaTimeouts`, `DeltaRateLimit`, `DeltaFallbacks`, `DeltaCacheHits`, `DeltaCacheMisses`).

### 7.2. Parámetros y ejecución

Con el stack completo levantado (`docker compose up -d`) y `.env` / `token.json` configurados, ejecutar desde la raíz del repositorio:

```powershell
# Corrida por defecto (30 requests por escenario, 5 workers concurrentes, 30 ubicaciones únicas por escenario)
powershell -ExecutionPolicy Bypass -File .\scripts\load-test-legacy.ps1 -AdminPass "<tu-admin-password>"

# Ejemplo con mayor concurrencia y sólo el escenario activo
powershell -ExecutionPolicy Bypass -File .\scripts\load-test-legacy.ps1 -TotalRequests 40 -Concurrency 8 -Scenario LegacyActivo -AdminPass "<tu-admin-password>"

# Comparación explícita reutilizando 1 ubicación por usuario (para observar hits de caché)
powershell -ExecutionPolicy Bypass -File .\scripts\load-test-legacy.ps1 -TotalRequests 30 -Concurrency 5 -ReuseLocations -AdminPass "<tu-admin-password>"
```

Parámetros soportados exactamente por [`scripts/load-test-legacy.ps1`](../scripts/load-test-legacy.ps1):

| Parámetro | Tipo / Valores | Valor por defecto | Descripción |
| :--- | :--- | :--- | :--- |
| `-BaseUrl` | `string` | `http://localhost:8080` | URL base del backend a testear. |
| `-TotalRequests` | `int` (`>= 1`) | `30` | Cantidad total de requests `GET /api/actividades/{id}/clima` por escenario. |
| `-Concurrency` | `int` (`>= 1`) | `5` | Cantidad de workers paralelos (y usuarios virtuales máximos). |
| `-AdminUser` | `string` | `admin` | Usuario administrador para consultar deltas en `/api/admin/estadisticas`. |
| `-AdminPass` | `string` | `$env:ADMIN_PASSWORD` | Contraseña de administrador (si queda vacía se omiten los deltas). |
| `-Scenario` | `All \| LegacyActivo \| LegacyCaido` | `All` | Escenario(s) a ejecutar. |
| `-SkipDockerControl` | `switch` | `$false` | Evita ejecutar `docker compose stop/start clima-legacy` automáticamente. |
| `-ReuseLocations` | `switch` | `$false` | Reutiliza 1 actividad por usuario para comparar explícitamente el impacto de la caché. |

### 7.3. Verificación automatizada con stubs HTTP reales y criterios en vivo

Los escenarios de timeouts reales, tasa de falla recuperable, apertura del Circuit Breaker, aislamiento por usuario y fallback concurrente con la configuración real de `application.properties` se encuentran automatizados en [`LegacyClimaResilienceStubTest`](../backend/src/test/java/com/tacs/backend/services/implem/legacyclima/LegacyClimaResilienceStubTest.java):

| Escenario verificado en `LegacyClimaResilienceStubTest` | Configuración real ejercitada | Comportamiento verificado en suite Maven |
| :--- | :--- | :--- |
| **Timeout real y recuperación (`read-timeout`)** | `read-timeout = 350ms`, `max-attempts = 3` | El primer intento colgado corta por `SocketTimeoutException` y el reintento resuelve por `LEGACY` (`< 1250ms`), dejando el CB `CLOSED`. |
| **Todos los intentos colgados -> Fallback** | `read-timeout = 350ms`, `TimeLimiter = 1300ms`, presupuesto `2500ms` | Tras 2–3 intentos colgados dentro del `TimeLimiter`, activa fallback a `WEATHER_API` debajo del presupuesto total (`< 2500ms`). |
| **Presupuesto total acotado con ambos stubs colgados** | `legacyClima TL = 1300ms`, `weatherApi TL = 1000ms`, total `2500ms` | `obtenerClima` + `obtenerPronostico` completos terminan en `< 3200ms` (rango `2000–3200ms`), cortando el segundo llamado con el presupuesto restante. |
| **40% de fallas recuperables por intento** | `sliding-window = 10`, `min-calls = 5`, `threshold = 50%`, CB fuera del Retry | 10 consultas con 7 fallas individuales (5 corruptas + 2 hangs, 17 intentos totales) resuelven 10/10 en `LEGACY` con `0` fallas en el CB (`CLOSED`). |
| **Errores `401` y `503` sostenido en CB** | `ignore-exceptions: HttpClientErrorException`, `min-calls = 5`, `threshold = 50%` | 7 respuestas `401` no reintentan ni abren el CB; ante `503` sostenido abre exactamente en la llamada 5 (`OPEN`) y corta llamadas posteriores en `< 500ms` totales. |
| **Carga concurrente con fallas + usuario abusivo** | `usuario = 5 req/s`, `global = 20 req/s`, 16 hilos simultáneos (`10` abusivo + `6` normales) | El usuario abusivo queda limitado (`<= 5` en `LEGACY`, resto a fallback) sin afectar a los usuarios normales (`6/6` en `LEGACY`) y sin cascada de `503`. |
| **Carga concurrente con legacy caído (18 usuarios)** | 18 hilos en paralelo sobre 6 ubicaciones, WeatherAPI cacheado (`20 req/s`, `sync = true`) | `18/18` respuestas exitosas vía fallback `WEATHER_API`, CB en estado `OPEN`, `0` rechazos de rate limit y `0` errores en WeatherAPI. |

Al ejecutar `scripts/load-test-legacy.ps1` en vivo con Docker Compose (`TotalRequests = 30`, `Concurrency = 5`, sin `-ReuseLocations`), los criterios esperados de aceptación son:

| Indicador observado en la salida del script | Escenario 1 (`LegacyActivo`) | Escenario 2 (`LegacyCaido`) |
| :--- | :--- | :--- |
| **`Errores5xx`** | `0` (`200 OK` o degradación controlada / `429` si se excede cuota). | `0` (`100%` absorbido vía fallback a `WeatherAPI` o degradación `200 OK` controlada). |
| **`DeltaCacheHits` (modo por defecto)** | `0` (todas las ubicaciones son únicas; valida misses reales). | `0` en `LEGACY` (y `0` en `WEATHER_API` si cada actividad usa coordenadas únicas). |
| **`DeltaCacheHits` (con `-ReuseLocations`)** | `> 0` a partir del 2.º request de cada worker (`25` hits esperados para `30` requests / `5` workers). | Hits sobre `WEATHER_API` para las ubicaciones repetidas tras calentar la caché de fallback. |
| **`EstadoCircuitBreaker` / `EstadoActual`** | `CLOSED` durante fases `OK` / `NOT READY` (pudiendo pasar a `OPEN` sólo si coincide con minuto `UNRESPONSIVE`). | `OPEN` tras las primeras 5 fallas de la ráfaga; `EstadoActual = CAIDO`. |
| **`LatenciaMaxMs`** | Acotada por el presupuesto de `clima.operacion.timeout-total-ms` (`2500ms` + overhead HTTP local). | Las primeras llamadas agotan `connect/read-timeout` y las restantes cortan rápido por CB abierto (`< 2500ms` incluso en fallback). |

---

## 8. Despliegue en la nube (Render)

Para desplegar la plataforma en Render sin exponer el binario legacy a Internet ni versionar secretos, el repositorio incluye el Blueprint [`render.yaml`](../render.yaml) y la guía paso a paso [`docs/despliegue-nube.md`](despliegue-nube.md):

- **Aislamiento de red (`Private Service`)**: `tacs-clima-legacy` corre como `type: pserv` en la misma región (`oregon`) que `tacs-backend`, sin dominio `*.onrender.com`. El backend resuelve su dirección interna vía `fromService` (`property: hostport`) y [`LegacyClimaConfig`](../backend/src/main/java/com/tacs/backend/config/LegacyClimaConfig.java) antepone `http://` automáticamente cuando recibe el formato `host:port`.
- **Inyección de sesión real (`token.json`)**: [`legacy-clima/entrypoint.sh`](../legacy-clima/entrypoint.sh) acepta tanto la variable secreta `LEGACY_CLIMA_TOKEN_JSON` como un Render Secret File montado en `/etc/secrets/token.json`.
- **Estabilidad del backend en nube**: `render.yaml` define `healthCheckPath: /api/health` (público en `SecurityConfig`), `OTEL_SDK_DISABLED=true` (desactiva el agente OTel cuando no hay Collector desplegado) y `JAVA_TOOL_OPTIONS=-XX:MaxRAMPercentage=75.0` para evitar cortes por memoria en contenedores de 512 MB.

