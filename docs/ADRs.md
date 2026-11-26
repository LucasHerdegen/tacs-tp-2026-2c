# Architecture Decision Records (ADRs)

En este documento se registran las decisiones de arquitectura más importantes tomadas durante el desarrollo.

## ADR 1: Separación estricta entre Dominio y Persistencia (JPA)

**Contexto**: En las primeras iteraciones, el modelo de dominio contenía anotaciones propias de JPA (`@Entity`, `@ManyToMany`, `@Embeddable`, etc.). Dado que el objetivo arquitectónico a futuro es poder migrar de una base relacional a una NoSQL (ej. MongoDB) de forma transparente, tener la capa de dominio acoplada a las dependencias y restricciones semánticas de JPA limitaría esa capacidad.

**Decisión**: Se decidió implementar un patrón de **Repository Wrapper y Mappers**:
1. Limpiar completamente las clases en `com.tacs.backend.domain` de cualquier referencia a `jakarta.persistence.*`.
2. Crear un modelo paralelo de entidades (terminadas en `Entity`) dentro del paquete `persistence.entities`.
3. Implementar las interfaces de repositorio del dominio utilizando una clase adaptadora que por dentro delega en `Spring Data JPA`.
4. Proveer Mappers bidireccionales que conviertan entre el modelo de Dominio puro y el modelo `Entity`.

**Consecuencias**: La capa de dominio queda completamente agnóstica del mecanismo de persistencia. Sin embargo, aumenta la verbosidad y la cantidad de clases a mantener.


## ADR 2: Estrategia de Quórum y Evaluación por Alternativa

**Contexto**: Cuando el clima no es favorable o el organizador decide posponer un evento, se abre una votación. Necesitamos una regla clara para saber cuándo una reprogramación es válida, y cómo interpretar el "quórum mínimo".

**Decisión**:
1. El `quorumMinimo` de una votación automática es exactamente igual al `minimoParticipantes` configurado en la Actividad original.
2. Se implementa el **Quórum por alternativa**: Los votos específicos que recibió una alternativa en particular deben ser `>= quorumMinimo` para que esa alternativa sea considerada ganadora, en vez de evaluar la participación general de la votación. Esto obedece a la consigna: *"que se cancele si ninguna alternativa alcanza el quórum mínimo"*.

**Consecuencias**: Garantizamos que el evento reprogramado siga siendo viable. La implementación está estrictamente alineada a la lectura literal de la consigna.


## ADR 3: Alcance y Uso de Telegram como Notificador *(Reemplazado por ADR 7)*

**Estado**: Reemplazado por [ADR 7](#adr-7-telegram-como-interfaz-completa-de-entrada-no-solo-notificador).

**Contexto**: El requerimiento original mencionaba a Telegram. En las primeras entregas, la integración de Telegram fue abordada y modelada bajo el concepto de un `Notificador` (es decir, una estrategia de canal de salida para enviar avisos como alertas climáticas o recordatorios). Las devoluciones sugirieron que Telegram podría ser una interfaz navegable de entrada.

**Decisión**: Se mantiene la integración modelada como notificador (`MedioContacto`) y se consolida un `NotificacionDispatcher` que inyecta las implementaciones. La construcción de la API REST fue priorizada como interfaz genérica, y aún no se ha acoplado un framework de Webhooks/Polling que reciba los inputs del bot. La API expone todos los endpoints necesarios para que el desarrollo del bot pueda abstraerse y actuar como un cliente consumidor más de nuestra capa de servicios en una entrega futura.

**Consecuencias**: La API REST queda independiente de Telegram. El desarrollo del bot podrá realizarse consumiendo las interfaces sin inyectar librerías específicas (e.g. `TelegramBots`) dentro del core del dominio.


## ADR 4: Validaciones Delegadas en el Dominio vs Mappers

**Contexto**: Durante la implementación de la capa de API y Mappers, surgió la necesidad de definir dónde reside la validación del estado de las Actividades para ciertas acciones (e.g., crear una votación nueva). Inicialmente existía lógica validatoria dispersa en los Mappers.

**Decisión**: Se decide que los Mappers (`*Mapper`) son clases tontas de infraestructura y no deben contener lógica de negocio, ni lanzar excepciones sobre la consistencia de los datos. Toda regla de negocio (restricciones de fecha, validación de estado de actividad) debe validarse dentro de la capa de Dominio o, en su defecto, en la orquestación de los `Services`.

**Consecuencias**: La validación queda encapsulada donde corresponde (Alta cohesión). Las capas de API quedan liberadas de conocer las reglas y solo se encargan de enrutar excepciones de dominio a errores HTTP a través del `GlobalExceptionHandler`.


## ADR 5: Migración de Base de Datos Relacional a MongoDB

**Contexto**: Como parte de los requisitos de la Entrega 2, el sistema debe persistir los datos utilizando una base de datos NoSQL. Originalmente se utilizaba H2 en memoria con Spring Data JPA.

**Decisión**:
1. Migrar la capa de persistencia de Spring Data JPA a Spring Data MongoDB.
2. Cambiar los identificadores (`id`) numéricos autoincrementales (`Long`) por el estándar `ObjectId` (`String`) de MongoDB en todo el sistema (Entidades, Dominio, DTOs).
3. Aprovechar el mapeo orientado a documentos, embebiendo entidades dependientes (como `AlternativaEntity` y `VotoEntity` en `VotacionEntity`) y utilizando referencias (`@DocumentReference`) para relaciones independientes (como `UsuarioEntity` en `ActividadEntity`).
4. Reemplazar `JdbcTemplateLockProvider` por `MongoLockProvider` para que ShedLock siga funcionando sobre MongoDB.

**Consecuencias**: El sistema pasa a estar puramente basado en documentos, mejorando el alineamiento con el paradigma NoSQL. Las búsquedas complejas (que antes utilizaban JOINs en JPA) ahora se resuelven de forma más nativa mediante consultas de `MongoTemplate` con paginación en base de datos, respetando el modelo NoSQL.


## ADR 6: Eliminación de transacciones en MongoDB

**Contexto**: Durante el desarrollo en base de datos relacional (JPA), se utilizaban anotaciones `@Transactional` para garantizar la consistencia en escrituras múltiples. Con la migración a MongoDB, dado que no hay un `MongoTransactionManager` configurado y el cluster local provisto en el `compose.yaml` no es un replica set (prerrequisito obligatorio de MongoDB para las transacciones multidocumento), las anotaciones perdieron efecto real.

**Decisión**:
1. Eliminar por completo todas las anotaciones `@Transactional` de la capa de Servicios y los Jobs (Cron).
2. Documentar que las escrituras multidocumento (e.g. `resolverVotacion` que guarda la actividad y la votación) ahora son eventualmente consistentes y se ejecutan como escrituras independientes, en lugar de intentar forzar el motor transaccional de Spring Data MongoDB.

**Consecuencias**: El código refleja fielmente la semántica actual de almacenamiento (que no goza de garantías ACID multidocumento). Para habilitar verdaderas transacciones a futuro, requeriría reconfigurar el `compose.yaml` a replica set y definir el bean del manejador transaccional.


## ADR 7: Telegram como interfaz completa de entrada (no solo Notificador)

**Contexto**: La corrección de la Entrega 1 aclaró que la integración con Telegram pedida en la consigna no es únicamente el `Notificador` (canal de salida) descripto en el ADR 3 — es una interfaz alternativa al frontend, con comandos y botones para crear actividades, buscarlas, sumarse, votar y ver estado. Había que definir con qué librería construirla, cómo recibir los mensajes, y cómo resolver la identidad del usuario sin depender del JWT.

**Decisión**:
1. **Librería cliente: `com.github.pengrad:java-telegram-bot-api`**, en vez de `org.telegram:telegrambots` (framework más pesado, con su propio modelo de hilos y una migración de API reciente que generó fragmentación) o de armar los DTOs de la Bot API a mano con `RestClient` (válido solo para "mandar un mensaje"; con botones inline y estado conversacional es reinventar la rueda). Pengrad da tipos para `SendMessage`, `InlineKeyboardMarkup`, `CallbackQuery`, `GetUpdates`, etc., sin imponer un ciclo de vida propio — fácil de envolver en beans de Spring.
2. **Long polling, no webhook**: el backend pregunta periódicamente por novedades (`GetUpdates` con offset persistido) en vez de que Telegram le pegue a una URL pública. No requiere HTTPS público y funciona igual en local (`docker-compose`) que en la nube.
3. **Alta nativa sin contraseña**: si alguien le escribe al bot sin un token de vinculación y sin cuenta previa, se crea un `Usuario` nuevo ahí mismo usando el `chat_id` como identidad. Coherente con la consigna ("no es objetivo del TP trabajar sobre autenticación") y hace que Telegram sea una interfaz autónoma, no dependiente del frontend.
4. **Identidad por `from().id()`, no por JWT**: los handlers resuelven el identificador del usuario de Telegram contra `MedioContacto` (con índice único sobre `medioContacto.valor`) y llaman a los mismos `Service` que ya usan los controllers REST, pasando el `usuarioId` explícito — cero lógica de negocio duplicada.

**Consecuencias**: La interfaz de Telegram reutiliza el mismo dominio y los mismos `Service` que el REST, sin duplicar reglas. El principal trade-off conocido es que `GetUpdates` solo admite **un consumidor concurrente por token**: se coordina con `@SchedulerLock` (ShedLock) sobre el poller para evitar ejecuciones simultáneas.


## ADR 8: Control de Concurrencia mediante Bloqueo Optimista y Reintento Acotado

**Contexto**: Ante múltiples solicitudes simultáneas para sumarse/bajarse de una actividad o emitir votos en una votación (tanto desde la web como desde botones inline de Telegram), una lectura-modificación-escritura sin control de concurrencia provocaba pérdida de actualizaciones (votos pisados) o sobrecupo, mientras que agregar únicamente `@Version` sin reintento devolvía errores `500` o `409` espurios cuando todavía quedaba cupo o la votación seguía abierta.

**Decisión**:
1. Incorporar el campo `@Version Long version` tanto en `ActividadEntity` como en `VotacionEntity` y propagarlo en los mappers (`ActividadMapper`, `VotacionMapper`) hacia el modelo de dominio (`Actividad`, `Votacion`).
2. Centralizar un componente `OptimisticLockingRetry` que reintenta de forma acotada (hasta 15 intentos con backoff corto) cualquier operación que lance `OptimisticLockingFailureException`, recargando el documento actualizado desde MongoDB y reevaluando las invariantes de dominio (`agregarParticipante`, `removerParticipante`, `registrarVoto`).
3. Si durante un reintento se agota el cupo real de la actividad, el dominio lanza `CapacidadMaximaException` (que no es atrapada por el reintento y se traduce a `409 Conflict` claro para el cliente); si se agotaran los reintentos por contención extrema, `GlobalExceptionHandler` mapea `OptimisticLockingFailureException` a `409 Conflict`.

**Consecuencias**: Se preserva el encapsulamiento de las reglas de negocio e invariantes de estado dentro del dominio sin dispersar lógica en queries nativas de actualización parcial, garantizando a la vez que ráfagas concurrentes de votos o inscripciones se registren íntegramente sin pérdida de datos ni sobrecupo.


## ADR 9: Manejo de Zona Horaria del Servidor

**Contexto**: En entornos containerizados o de nube (Docker, Render, GitHub Actions), la JVM arranca por defecto en `UTC`, mientras que los usuarios interactúan asumiendo la hora local de Argentina (`America/Argentina/Buenos_Aires`, `UTC-3`). Como las fechas de actividades y votaciones se modelan con `LocalDateTime`, esa diferencia de 3 horas hacía que crear una actividad para dentro de 1 hora fallara en la validación `@Future` o en los jobs programados al desplegar en producción.

**Decisión**:
1. Configurar la zona horaria por defecto de la JVM al inicio de la aplicación mediante `TimeZone.setDefault(TimeZone.getTimeZone(timezoneId))` en `TimeConfig` (`@PostConstruct`), parametrizado por la propiedad `app.timezone` (con valor por defecto `America/Argentina/Buenos_Aires`), además de definir `TZ=America/Argentina/Buenos_Aires` en el `Dockerfile`.
2. Evitar beans `Clock` que no sean inyectados transversalmente en todas las clases del sistema, manteniendo un único mecanismo consistente (`TimeZone.setDefault`) que gobierna tanto `LocalDateTime.now()` en servicios, dominio y jobs como las validaciones declarativas (`@Future`) de Jakarta Bean Validation.

**Consecuencias**: El comportamiento temporal de la aplicación es idéntico en desarrollo local, CI y producción sin acoplar constructores de entidades de dominio a objetos de infraestructura.


## ADR 10: Ciclo de Vida de Actividades y Finalización Automática al Llegar la Fecha

**Contexto**: La máquina de estados de una actividad contempla `PROPUESTA`, `CONFIRMADA`, `REPROGRAMADA`, `CANCELADA` y `FINALIZADA`. Era necesario definir qué ocurre cuando una actividad alcanza su horario de finalización (`fechaRealizacion + duracionEstimada`) estando en `PROPUESTA`, `CONFIRMADA` o `REPROGRAMADA`, y cómo interactúan los estados terminales (`CANCELADA` y `FINALIZADA`) con las inscripciones y votaciones.

**Decisión**:
1. **Finalización al terminar la actividad (`fechaRealizacion + duracionEstimada`)**: `FinalizacionActividadJob` consulta las actividades en estado `PROPUESTA`, `CONFIRMADA` o `REPROGRAMADA` cuya fecha de fin (`fechaRealizacion.plusHours(duracionEstimada)`) ya transcurrió, y ejecuta `actividad.cambiarEstado(TipoEstadoActividad.FINALIZADA)` pasando por la máquina de estados del dominio.
2. **Transición válida desde `PROPUESTA`, `CONFIRMADA` y `REPROGRAMADA` hacia `FINALIZADA`**: una actividad `PROPUESTA` que llega a su fecha de término sin haber sido cancelada ni reprogramada también pasa a `FINALIZADA` (dejando de ser reprocesada indefinidamente por el job cada 5 minutos), al igual que las actividades `CONFIRMADA` y `REPROGRAMADA`.
3. **Invariantes sobre estados terminales en el dominio**: `Actividad` rechaza nuevas inscripciones, bajas y apertura de votaciones cuando su estado es `CANCELADA` o `FINALIZADA` (aplicando la regla tanto a la API REST como al bot de Telegram), y al cancelarse una actividad se cierra automáticamente cualquier votación abierta asociada.

**Consecuencias**: La máquina de estados queda cerrada de punta a punta sin estados huérfanos ni errores recurrentes en los jobs periódicos, y las estadísticas reflejan fielmente las actividades finalizadas.


## ADR 11: Selección Dinámica de Proveedor de Clima, Resiliencia Multicapa y Fallback Automático

**Contexto**: En la Entrega 4 se incorpora el servicio provisto por *Humedad, Datos y Pronósticos S.A.* (binario legacy cerrado e inestable) como segundo proveedor de pronósticos climáticos. Cada usuario puede elegir qué proveedor utilizar (`WEATHER_API` o `LEGACY`), pero el binario legacy inyecta fallas severas por diseño: 20% de respuestas malformadas con código HTTP `200 OK` (JSON truncado, comas inválidas, HTML `502 Bad Gateway`), 20% de colgados indefinidos de conexión, caídas periódicas con código `503` (13.5%) y terminación abrupta del proceso con `exit(1)` (10% cada 60 segundos).

**Decisión**:
1. **Patrón Strategy + Proxy Enrutador (`SelectorProveedorClima`)**: Mantener la interfaz `ProveedorClima` intacta e introducir `SelectorProveedorClima` (`@Primary`) que enruta dinámicamente hacia `LegacyProveedorClima` o `WeatherApiProveedorClima` según la preferencia del usuario almacenada en `ContextoProveedorClima` (el usuario autenticado en consultas interactivas y el organizador de la actividad en jobs programados).
2. **Validación Estricta (`LegacyClimaValidador`) antes del Circuit Breaker**: Deserializar el cuerpo crudo y verificar formato JSON, ausencia de HTML, coincidencia de `id` RPC, `status == "OK"`, presencia/formato `Instant` y coincidencia exacta de `result.timestamp` con el timestamp UTC enviado, presencia de campos y rangos físicos razonables (`temperatura` en `[-90, 65] °C`, `probabilidadLluvia` en `[0, 100]%`, `viento` en `[0, 400] km/h`), lanzando `RespuestaClimaInvalidaException` para que tanto Retry como Circuit Breaker contabilicen un HTTP 200 corrupto o desfasado como falla real.
3. **Pila de Resiliencia (`LegacyClimaResilience` + `LegacyForecastClient`)**:
   - **Caché Caffeine normalizada (`sync = true`, TTL 1800s)**: Normaliza coordenadas a 2 decimales (`%.2f`) y convierte la fecha/hora local (`ZoneId.systemDefault()`, configurada en `TimeConfig`) a `Instant` UTC truncado a la hora exacta (`timestamp.UTC().Truncate(1h)`), coincidiendo con la semilla FNV-1a interna del binario.
   - **Timeouts agresivos y presupuesto total acotado (`<= 2.5 s` incluyendo fallback)**:
     - Legacy: `connectTimeout = 250ms`, `readTimeout = 350ms` para abortar rápidamente el 20% de requests colgados (latencia sana `< 5 ms`), más `TimeLimiter` de `1300ms` (`cancelRunningFuture = true`).
     - WeatherAPI: `connectTimeout = 400ms`, `readTimeout = 700ms`, `maxAttempts = 2` (`waitDuration = 150ms`), `TimeLimiter` de `1000ms` (`<= 1200ms` incluyendo hasta `200ms` de espera en Rate Limiter).
     - Presupuesto por request (`clima.operacion.timeout-total-ms = 2500`): `ContextoProveedorClima` propaga el plazo restante entre `obtenerClima`, `obtenerPronostico` y el fallback para garantizar un techo acotado (`1300ms + 1200ms = 2500ms`) y liberar los hilos virtuales cancelando el futuro ante vencimiento.
   - **Rate Limiting doble**: Por usuario (`5 req/s`, evaluado primero para aislar usuarios abusivos sin consumir cupo global) y global hacia el proveedor (`20 req/s`).
   - **Retry con Backoff Exponencial y Jitter**: `maxAttempts = 3`, `waitDuration = 100ms`, multiplicador `2.0` y `randomizedWaitFactor = 0.5` (backoffs máximos `150ms + 300ms = 450ms`, dejando lugar a 2 cuelgues + 3er intento sano dentro del `TimeLimiter` de `1300ms`), reduciendo la probabilidad de falla por request del 40% al `6.4%` (`0.4^3`) cuando el servicio está activo.
   - **Circuit Breaker**: `slidingWindowSize = 10`, `minimumNumberOfCalls = 5`, `failureRateThreshold = 50%`, `waitDurationInOpenState = 20s`, ubicado **por fuera** del `Retry` (evalúa el resultado final tras reintentos) e ignorando `RequestNotPermitted` y `HttpClientErrorException` (`4xx`, ej. `401` por token inválido).
4. **Fallback Automático a `WeatherAPI` y Degradación Explícita (US 3)**:
   - Si tras agotar los reintentos (o con el circuito abierto / rate limit) `LegacyProveedorClima` lanza `ProveedorClimaIndisponibleException`, `SelectorProveedorClima` conmuta automáticamente a `WeatherApiProveedorClima` para el resto de la request e informa en `PronosticoRespuestaDto` (`fallbackActivo = true`, `mensajeEstado`) para que el frontend exhiba un aviso transparente.
   - Para evitar cascadas de `503` bajo carga en fallback, `WeatherApiForecastClient` cachea tanto `forecast.json` (`TTL = 1800s`, `sync = true`) como `current.json` (`TTL = 300s`, `sync = true`) acumulando métricas en `MonitorProveedoresClima`, y el rate limiter de `weatherApi` se configura en `20 req/s` con `timeout-duration = 200ms`.
   - Ante rechazos de rate limit (`RateLimitClimaExcedidoException`), `GlobalExceptionHandler` responde `429 Too Many Requests` (`Retry-After: 1`) en lugar de `503`, y `ActividadesServiceImplem.obtenerClimaActividad` degrada explícitamente devolviendo `200 OK` con `PronosticoRespuestaDto` (`degradado = true`, `mensajeEstado`) cuando alguno o ambos proveedores no pueden responder, manteniendo usable la actividad y sus votaciones.

5. **Sondeo Periódico de Salud, Historial Depurado y Persistencia en MongoDB (US 4)**:
   - `ChequeoSaludClimaJob` (`@Scheduled` configurable vía `clima.salud.intervalo-ms=15000` + `@SchedulerLock`) invoca periódicamente `LegacyProveedorClima.verificarSalud()` (`/healthz` y `/readyz`).
   - `MonitorProveedoresClima` desacopla los contadores por intento del estado global: solo las transiciones reales del Circuit Breaker y los cambios confirmados del sondeo periódico (con histéresis configurable `clima.salud.histeresis-muestras=2` y deduplicación) se registran en `historialEstado` (acotado a `200` transiciones).
   - La capa `persistence/` (`MetricasProveedorClimaEntity`, `MetricasProveedorClimaRepositoryImpl`, manteniendo `domain/` agnóstico de MongoDB) persiste contadores acumulados e historial en la colección `metricas_proveedores_clima` mediante operaciones atómicas (`$inc`, `$set`, `$push`/`$slice`) con volcado asíncrono coalescido en caliente, volcado sincrónico en `@PreDestroy` e hidratación automática al iniciar.

**Consecuencias**: La aplicación tolera todos los modos de falla del binario sin propagar errores 500/503 al usuario final, acotando la latencia máxima y conservando entre reinicios métricas confiables e historial significativo de salud para el panel de administración (`MonitorProveedoresClima`).


## ADR 12: Topología de Despliegue y Supervisión del Servicio Legacy (`clima-legacy`)

**Contexto**: El binario `tacs-linux-amd64` presenta tres restricciones operativas críticas descubiertas durante el análisis: (1) escucha exclusivamente en `127.0.0.1:9977` (loopback local), lo que impide que otros contenedores en una red Docker se conecten directamente; (2) requiere restaurar una sesión OAuth2 (`token.json`) al iniciar; y (3) ejecuta un loop cada 60 segundos (`main.rollDice`) con 10% de probabilidad de invocar `os.Exit(1)`. Además, el enunciado prohíbe exponer el servicio públicamente o versionar credenciales en git.

**Decisión**:
1. **Contenedor interno dedicado (`clima-legacy`) sin puertos publicados al host**: En `docker-compose.yaml` se define `expose: ["9978"]` sin sección `ports:`, de modo que únicamente el contenedor `backend` puede alcanzarlo a través de la red puente interna de Docker (`http://clima-legacy:9978`).
2. **Forwarder interno `socat`**: El `entrypoint.sh` del contenedor levanta `socat TCP-LISTEN:9978,fork,reuseaddr,bind=0.0.0.0 TCP:127.0.0.1:9977`, exponiendo en la interfaz interna del contenedor el puerto `9978` y redirigiéndolo al loopback `127.0.0.1:9977` del binario.
3. **Doble capa de auto-recuperación ante crashes (`exit(1)`)**: Un bucle supervisor en `entrypoint.sh` (`while true; do /app/tacs-linux-amd64; sleep 1; done`) reinicia el proceso en `~1 segundo` sin siquiera recrear el contenedor ni perder el proceso `socat`, complementado con `restart: unless-stopped` y `healthcheck` de Docker contra `/healthz`.
4. **Gestión de sesión real y secretos fuera de Git**: La sesión OAuth2 real (`token.json`), generada al autenticar una sola vez el binario con una cuenta institucional `@frba.utn.edu.ar`, nunca se versiona (`**/token.json` en `.gitignore`). En local se monta como volumen de solo lectura (`legacy-clima/secrets/` -> `/run/secrets/clima-legacy:ro`, configurable vía `LEGACY_CLIMA_TOKEN_DIR`) y `entrypoint.sh` la copia a `/root/.config/tacs/token.json` con permisos `600` (o la carga desde `LEGACY_CLIMA_TOKEN_JSON` en entornos cloud); si falta, el contenedor aborta el inicio con instrucciones claras en lugar de simular OAuth. El token de API (`LEGACY_CLIMA_API_TOKEN`) se inyecta al backend exclusivamente por variable de entorno desde `.env`.

**Consecuencias**: Tras completar la autenticación inicial única con el binario (`token.json` y `LEGACY_CLIMA_API_TOKEN`), el entorno completo se levanta con `docker compose up -d --build`, sobreviviendo automáticamente a los crashes periódicos del binario, manteniendo el servicio aislado de internet y sin versionar credenciales ni secretos.


## ADR 13: Observabilidad End-to-End con OpenTelemetry, Collector, Jaeger, Prometheus y Grafana

**Contexto**: Para la Entrega 5 (Observabilidad) era necesario instrumentar de punta a punta el flujo crítico **Búsqueda de actividades disponibles** (`tacs-frontend` -> `GET /api/actividades` en `tacs-backend` -> MongoDB) sin introducir ruido sobre otras pantallas del frontend, sin exponer datos sensibles (PII, tokens o términos de búsqueda ingresados por el usuario), manteniendo las métricas acotadas en cardinalidad y preservando la aislación de tests unitarios frente a dependencias externas de telemetría.

**Decisión**:
1. **Separación agente vs API en el backend**: El contenedor `backend` ejecuta `opentelemetry-javaagent.jar` (`v2.33.1`) vía `-javaagent` para auto-instrumentación de Spring Web MVC, cliente MongoDB (`OTEL_SEMCONV_STABILITY_OPT_IN=database`) y repositorios Spring Data, exportando OTLP gRPC cada 5s (`OTEL_METRIC_EXPORT_INTERVAL=5000`) hacia `otel-collector:4317`. El código de aplicación (`ObservabilidadBusquedas` + `ObservabilidadConfig`) depende exclusivamente de `opentelemetry-api` y obtiene la instancia vía `GlobalOpenTelemetry.get()`, con constructores sobrecargados (`OpenTelemetry.noop()`) en `ActividadesServiceImplem` y `ActividadesRepositoryImpl` para que los tests sigan funcionando sin agente ni collector; los tests específicos (`ObservabilidadBusquedasTest`) usan `OpenTelemetrySdk` + `InMemorySpanExporter` + `InMemoryMetricReader`.
2. **Instrumentación manual del dominio y etapa DB**: `ObservabilidadBusquedas` crea el span `actividad.buscar` (`SpanKind.INTERNAL`), el contador monotónico `actividad.busquedas.completadas` (incrementado únicamente cuando la búsqueda termina sin excepciones), el span hijo `actividad.buscar.db` y el histograma `actividad.busqueda.db.duration` (unidad `s`, con bucket boundaries explícitos desde `1 ms` hasta `10 s`). Todos los atributos se limitan a enumeraciones y booleanos de baja cardinalidad (`tipo`, `estado`, presencia de filtro de texto/fechas/cupo, paginación y `resultado=exito|error`), omitiendo texto libre, IDs y credenciales.
3. **Frontend acotado con propagación W3C `traceparent`**: `frontend/src/telemetry.ts` inicializa `@opentelemetry/sdk-trace-web` (`service.name=tacs-frontend`, `ZoneContextManager`, `BatchSpanProcessor` hacia `/otel/v1/traces` proxied por Nginx/Vite hacia `otel-collector:4318`) envolviendo la búsqueda en `actividad.buscar.frontend` y configurando `FetchInstrumentation` con `ignoreUrls: [/^(?!.*\/api\/actividades\?).*$/]` para no generar trazas ni ruido CORS fuera del flujo elegido. Se habilitó la validación de rango de fechas en backend (`GET /api/actividades` con `400 ProblemDetail`) propagando errores desde `ActivitySearch.tsx` para trazabilidad end-to-end de fallos controlados.
4. **Pipeline desacoplado y límites de recursos en Compose**: El tráfico OTLP converge en `otel-collector` (`memory_limiter` + `batch`), que exporta trazas a `jaeger` (`MEMORY_MAX_TRACES=1500` en RAM para evitar OOM bajo ráfagas de carga) y métricas a `0.0.0.0:8889` (`resource_to_telemetry_conversion.enabled: true`) para scrapeo de `prometheus` cada `5s`. `grafana` se aprovisiona automáticamente vía YAML/JSON (`uid: tp5-busqueda-actividades`) y cada servicio declara límites explícitos de `cpus` y `mem_limit` en `docker-compose.yaml` (incluyendo un parámetro opcional `OBSERVABILIDAD_BUSQUEDA_DEMORA_MS` deshabilitado por defecto en `0` para reproducir demoras controladas de DB).

**Consecuencias**: La aplicación emite trazas distribuidas correlacionadas navegador -> API -> MongoDB y métricas Prometheus con latencias y errores observables en tiempo real sin modificar el código ante cambios de backend de telemetría, y permitió detectar con evidencia cuantitativa el cuello de botella N+1 por `@DBRef` en el mapeo de actividades bajo alta concurrencia.


## ADR 14: Despliegue en la Nube (Render Free + Netlify) con Aislamiento Privado del Proveedor Legacy

**Contexto**: Al desplegar la plataforma en Render, publicar `clima-legacy` como un `Web Service` separado viola la restricción de no exponer el binario a Internet, mientras que un `Background Worker` no habilita puertos TCP/HTTP entrantes para recibir consultas `/rpc`. Por otro lado, los `Private Services` (`type: pserv`) de Render no disponen de tier gratuito (arrancan en `starter`, USD \$7/mes por servicio). Adicionalmente, el contenedor local del backend (`backend/Dockerfile`) incluye `-javaagent:/app/opentelemetry-javaagent.jar` (sin Collector desplegado en la nube), lo que en instancias gratuitas de 512 MB / 0.1 CPU puede provocar OOM Kill o timeouts de arranque si no se optimiza la memoria ni se configura el health check.

**Decisión**:
1. **Co-locación en loopback (`127.0.0.1:9977`) en [`Dockerfile.render`](../Dockerfile.render) y [`render.yaml`](../render.yaml)**:
   - Se elimina cualquier `Web Service` público dedicado a `clima-legacy` y se mantiene un único `Web Service` Docker (`plan: free`, `https://tacs-tp-2026-2c.onrender.com`) que empaqueta el JAR de Spring Boot junto con el binario `tacs-linux-amd64` y el supervisor [`scripts/render-entrypoint.sh`](../scripts/render-entrypoint.sh).
   - Al arrancar, el supervisor carga la sesión real `token.json` desde Render Secret File (`/etc/secrets/token.json`) o `LEGACY_CLIMA_TOKEN_JSON` (nunca versionado en Git), levanta `/app/tacs-linux-amd64` en segundo plano con reinicio automático en `1s` ante `os.Exit(1)` escuchando exclusivamente en **`127.0.0.1:9977`** (sin `socat`), y luego ejecuta Spring Boot en `$PORT` apuntando a `LEGACY_CLIMA_BASE_URL=http://127.0.0.1:9977`. Render sólo enruta tráfico público al puerto `$PORT` del backend, por lo que `clima-legacy` es inalcanzable desde Internet.
   - El frontend SPA se sirve de forma estática por CDN HTTPS en Netlify (`https://sol-not-found.netlify.app`), restringiendo `CORS_ALLOWED_ORIGINS` a ese origen exacto.
   - En desarrollo local (`docker-compose.yaml`), `backend` y `clima-legacy` continúan corriendo en contenedores separados (`backend/Dockerfile` y `legacy-clima/Dockerfile`), y si el proyecto migrara a un entorno pago en Render, [`LegacyClimaConfig`](../backend/src/main/java/com/tacs/backend/config/LegacyClimaConfig.java) y [`legacy-clima/entrypoint.sh`](../legacy-clima/entrypoint.sh) ya soportan la topología alternativa con `Private Service` (`type: pserv`).
2. **Estabilidad y disponibilidad en 512 MB RAM (tier `free`)**:
   - [`Dockerfile.render`](../Dockerfile.render) omite `-javaagent:/app/opentelemetry-javaagent.jar` (la app utiliza `opentelemetry-api` en modo no-op cuando no hay Collector), se configura `OTEL_SDK_DISABLED=true`, `JAVA_TOOL_OPTIONS=-XX:MaxRAMPercentage=60.0` (dejando margen para el binario Go de ~25 MB y el SO), `TZ=America/Argentina/Buenos_Aires` y `healthCheckPath: /api/health` (`permitAll()` en `SecurityConfig`). Todo el despliegue y diagnóstico operativo queda documentado en [`docs/despliegue-nube.md`](despliegue-nube.md).

**Consecuencias**: El despliegue en la nube opera a costo \$0 cumpliendo estrictamente el aislamiento privado del binario legacy, mantiene `token.json` fuera de Git, se recupera automáticamente ante los crashes periódicos de `tacs-linux-amd64`, evita OOM Kills en 512 MB y responde consistentemente a las sondas `/api/health` (asumiendo el cold start de ~30–60 s propio del plan gratuito tras 15 min de inactividad).

