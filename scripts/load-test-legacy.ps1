param(
  [string]$BaseUrl = "http://localhost:8080",
  [int]$TotalRequests = 30,
  [int]$Concurrency = 5,
  [string]$AdminUser = "admin",
  [string]$AdminPass = $env:ADMIN_PASSWORD,
  [ValidateSet("All", "LegacyActivo", "LegacyCaido")][string]$Scenario = "All",
  [switch]$SkipDockerControl,
  [switch]$ReuseLocations
)

if ($TotalRequests -lt 1) { throw "TotalRequests debe ser mayor o igual a 1." }
if ($Concurrency -lt 1) { throw "Concurrency debe ser mayor o igual a 1." }

$ErrorActionPreference = "Stop"
$BaseUrl = $BaseUrl.TrimEnd('/')
Add-Type -AssemblyName System.Net.Http

function Invoke-JsonRequest([string]$Method, [string]$Url, $BodyObj, [string]$Token = $null) {
  $Headers = @{}
  if ($Token) { $Headers["Authorization"] = "Bearer $Token" }
  $Json = $BodyObj | ConvertTo-Json -Depth 6 -Compress
  $BodyBytes = [System.Text.Encoding]::UTF8.GetBytes($Json)
  try {
    return Invoke-RestMethod -Uri $Url -Method $Method -Headers $Headers -ContentType "application/json; charset=utf-8" -Body $BodyBytes
  } catch {
    $Detail = $null
    if ($_.ErrorDetails -and $_.ErrorDetails.Message) {
      $Detail = $_.ErrorDetails.Message
    } elseif ($_.Exception.Response) {
      try {
        $Reader = New-Object System.IO.StreamReader($_.Exception.Response.GetResponseStream())
        $Detail = $Reader.ReadToEnd()
        $Reader.Close()
      } catch { }
    }
    if ($Detail) {
      throw "$Method $Url fallo: $($_.Exception.Message) -> $Detail"
    }
    throw "$Method $Url fallo: $($_.Exception.Message)"
  }
}

function Get-Percentil($ListaOrdenada, [double]$Percentil) {
  if (-not $ListaOrdenada -or $ListaOrdenada.Count -eq 0) { return 0.0 }
  $Indice = [Math]::Ceiling($Percentil * $ListaOrdenada.Count) - 1
  if ($Indice -lt 0) { $Indice = 0 }
  if ($Indice -ge $ListaOrdenada.Count) { $Indice = $ListaOrdenada.Count - 1 }
  return [Math]::Round([double]$ListaOrdenada[$Indice], 2)
}

function Get-AdminStatsSnapshot([string]$UrlBase, [string]$BearerAdmin) {
  if ([string]::IsNullOrWhiteSpace($BearerAdmin)) { return $null }
  try {
    return Invoke-RestMethod -Uri "$UrlBase/api/admin/estadisticas" -Method GET -Headers @{ Authorization = "Bearer $BearerAdmin" }
  } catch {
    Write-Host "Aviso: No se pudo consultar /api/admin/estadisticas ($($_.Exception.Message))" -ForegroundColor Yellow
    return $null
  }
}

function Show-StatsDelta($StatsAntes, $StatsDespues) {
  if (-not $StatsDespues -or -not $StatsDespues.proveedoresClima) { return }

  $Filas = New-Object System.Collections.Generic.List[object]
  foreach ($Despues in $StatsDespues.proveedoresClima) {
    $Antes = $null
    if ($StatsAntes -and $StatsAntes.proveedoresClima) {
      $Antes = $StatsAntes.proveedoresClima | Where-Object { $_.proveedor -eq $Despues.proveedor } | Select-Object -First 1
    }

    $AntesLlamadas = if ($Antes) { [int64]$Antes.llamadasTotales } else { 0 }
    $AntesExitosas = if ($Antes) { [int64]$Antes.llamadasExitosas } else { 0 }
    $AntesErrores = if ($Antes) { [int64]$Antes.erroresTotales } else { 0 }
    $AntesInvalidas = if ($Antes) { [int64]$Antes.respuestasInvalidas } else { 0 }
    $AntesTimeouts = if ($Antes) { [int64]$Antes.timeouts } else { 0 }
    $AntesRateLimit = if ($Antes) { [int64]$Antes.rechazosRateLimit } else { 0 }
    $AntesFallbacks = if ($Antes) { [int64]$Antes.fallbacksActivados } else { 0 }
    $AntesHits = if ($Antes) { [int64]$Antes.cacheHits } else { 0 }
    $AntesMisses = if ($Antes) { [int64]$Antes.cacheMisses } else { 0 }

    $Filas.Add([PSCustomObject]@{
      Proveedor            = $Despues.proveedor
      EstadoActual         = $Despues.estadoActual
      EstadoCircuitBreaker = $Despues.estadoCircuitBreaker
      DeltaLlamadas        = ([int64]$Despues.llamadasTotales - $AntesLlamadas)
      DeltaExitosas        = ([int64]$Despues.llamadasExitosas - $AntesExitosas)
      DeltaErrores         = ([int64]$Despues.erroresTotales - $AntesErrores)
      DeltaInvalidas       = ([int64]$Despues.respuestasInvalidas - $AntesInvalidas)
      DeltaTimeouts        = ([int64]$Despues.timeouts - $AntesTimeouts)
      DeltaRateLimit       = ([int64]$Despues.rechazosRateLimit - $AntesRateLimit)
      DeltaFallbacks       = ([int64]$Despues.fallbacksActivados - $AntesFallbacks)
      DeltaCacheHits       = ([int64]$Despues.cacheHits - $AntesHits)
      DeltaCacheMisses     = ([int64]$Despues.cacheMisses - $AntesMisses)
    })
  }

  Write-Host "--- Delta de Proveedores en /api/admin/estadisticas ---" -ForegroundColor Yellow
  $Filas | Format-Table -AutoSize | Out-Host
}

$NumUsuarios = [Math]::Min($Concurrency, $TotalRequests)
$ModoUbicaciones = if ($ReuseLocations) { "Reutilizadas (con cache)" } else { "Unicas (sin cache)" }

Write-Host "=== Preparando $NumUsuarios usuarios virtuales para prueba de carga (Proveedor Legacy, modo: $ModoUbicaciones) ===" -ForegroundColor Cyan

$UsuariosVirtuales = New-Object System.Collections.Generic.List[object]
$Password = "LoadTest123!"
for ($u = 1; $u -le $NumUsuarios; $u++) {
  $Username = "loadtest_u${u}_" + [Guid]::NewGuid().ToString("N").Substring(0, 6)
  $null = Invoke-JsonRequest "POST" "$BaseUrl/api/auth/register" @{ username = $Username; password = $Password }
  $LoginResp = Invoke-JsonRequest "POST" "$BaseUrl/api/auth/login" @{ username = $Username; password = $Password }
  $Token = $LoginResp.token
  $null = Invoke-JsonRequest "PATCH" "$BaseUrl/api/usuarios/me/proveedor-clima" @{ proveedorClima = "LEGACY" } $Token
  $UsuariosVirtuales.Add([PSCustomObject]@{
    Indice   = $u
    Username = $Username
    Token    = $Token
  })
}
Write-Host "$NumUsuarios usuarios configurados con proveedorClima = LEGACY" -ForegroundColor Green

$AdminToken = $null
if (-not [string]::IsNullOrWhiteSpace($AdminPass)) {
  try {
    $AdminLogin = Invoke-JsonRequest "POST" "$BaseUrl/api/auth/login" @{ username = $AdminUser; password = $AdminPass }
    $AdminToken = $AdminLogin.token
  } catch {
    Write-Host "Aviso: No se pudo autenticar admin para leer /api/admin/estadisticas ($($_.Exception.Message))" -ForegroundColor Yellow
  }
} else {
  Write-Host "Aviso: AdminPass/ADMIN_PASSWORD no definido; se omiten los deltas de /api/admin/estadisticas." -ForegroundColor Yellow
}

function Invoke-EscenarioCarga([string]$NombreEscenario, [int]$ScenarioOffset) {
  Write-Host "`n=== Preparando $NombreEscenario ($TotalRequests requests, concurrencia=$Concurrency, $ModoUbicaciones) ===" -ForegroundColor Cyan

  $RunSaltLat = Get-Random -Minimum 0 -Maximum 50
  $RunSaltLon = Get-Random -Minimum 0 -Maximum 50

  $BaseCount = [int][Math]::Floor($TotalRequests / $NumUsuarios)
  $Resto = $TotalRequests % $NumUsuarios
  $GlobalIdx = 0
  $ActividadesUnicas = 0

  $PlanWorkers = New-Object System.Collections.Generic.List[object]
  for ($w = 0; $w -lt $NumUsuarios; $w++) {
    $Usuario = $UsuariosVirtuales[$w]
    $CountW = $BaseCount + $(if ($w -lt $Resto) { 1 } else { 0 })
    $Rutas = New-Object System.Collections.Generic.List[string]

    if ($ReuseLocations) {
      $Idx = $w
      $LatCentesimas = -3150 - ($ScenarioOffset * 200) - $RunSaltLat - (($Idx % 50) * 2)
      $LonCentesimas = -5900 - $RunSaltLon - ([int][Math]::Floor($Idx / 50) * 2)
      $Lat = [Math]::Round($LatCentesimas / 100.0, 2)
      $Lon = [Math]::Round($LonCentesimas / 100.0, 2)
      $FechaFutura = (Get-Date).AddHours(6 + ($Idx % 36)).ToString("yyyy-MM-ddTHH:mm:ss")

      $Act = Invoke-JsonRequest "POST" "$BaseUrl/api/actividades" @{
        titulo           = "LoadTest E$($ScenarioOffset + 1) U$($Usuario.Indice)"
        descripcion      = "Actividad reutilizada para prueba de carga de clima legacy"
        tipoActividad    = "AIRE_LIBRE"
        ubicacion        = @{
          ciudad   = "Zona E$($ScenarioOffset + 1)-$Idx"
          latitud  = $Lat
          longitud = $Lon
        }
        fecha            = $FechaFutura
        duracionEstimada = 2
        cantidadMinima   = 2
        cantidadMaxima   = 10
      } $Usuario.Token
      $ActividadesUnicas++
      $Ruta = "/api/actividades/$($Act.id)/clima"
      for ($r = 0; $r -lt $CountW; $r++) {
        $Rutas.Add($Ruta)
      }
    } else {
      for ($r = 0; $r -lt $CountW; $r++) {
        $Idx = $GlobalIdx
        $GlobalIdx++
        $LatCentesimas = -3150 - ($ScenarioOffset * 200) - $RunSaltLat - (($Idx % 50) * 2)
        $LonCentesimas = -5900 - $RunSaltLon - ([int][Math]::Floor($Idx / 50) * 2)
        $Lat = [Math]::Round($LatCentesimas / 100.0, 2)
        $Lon = [Math]::Round($LonCentesimas / 100.0, 2)
        $FechaFutura = (Get-Date).AddHours(6 + ($Idx % 36)).ToString("yyyy-MM-ddTHH:mm:ss")

        $Act = Invoke-JsonRequest "POST" "$BaseUrl/api/actividades" @{
          titulo           = "LoadTest E$($ScenarioOffset + 1) #$Idx"
          descripcion      = "Actividad unica para prueba de carga de clima legacy"
          tipoActividad    = "AIRE_LIBRE"
          ubicacion        = @{
            ciudad   = "Zona E$($ScenarioOffset + 1)-$Idx"
            latitud  = $Lat
            longitud = $Lon
          }
          fecha            = $FechaFutura
          duracionEstimada = 2
          cantidadMinima   = 2
          cantidadMaxima   = 10
        } $Usuario.Token
        $ActividadesUnicas++
        $Rutas.Add("/api/actividades/$($Act.id)/clima")
      }
    }

    $PlanWorkers.Add([PSCustomObject]@{
      Token = $Usuario.Token
      Rutas = $Rutas.ToArray()
    })
  }

  $StatsAntes = Get-AdminStatsSnapshot $BaseUrl $AdminToken

  Write-Host "Lanzando $TotalRequests requests en paralelo con $NumUsuarios workers..." -ForegroundColor Cyan

  $Pool = [RunspaceFactory]::CreateRunspacePool(1, $NumUsuarios)
  $Pool.Open()
  $StartSignal = New-Object System.Threading.ManualResetEventSlim($false)
  $ReadySignal = New-Object System.Threading.CountdownEvent($NumUsuarios)

  $ScriptWorker = {
    param($UrlBase, $BearerToken, $Rutas, $ReadyGate, $StartGate)

    $Handler = New-Object System.Net.Http.HttpClientHandler
    $Client = New-Object System.Net.Http.HttpClient($Handler)
    $Client.Timeout = [TimeSpan]::FromSeconds(15)
    $Client.DefaultRequestHeaders.Authorization = New-Object System.Net.Http.Headers.AuthenticationHeaderValue("Bearer", $BearerToken)

    $Resultados = New-Object System.Collections.Generic.List[object]
    $null = $ReadyGate.Signal()
    $null = $StartGate.Wait()

    try {
      foreach ($Ruta in $Rutas) {
        $Sw = [System.Diagnostics.Stopwatch]::StartNew()
        $StatusCode = 0
        $BodyText = ""
        try {
          $Resp = $Client.GetAsync("$UrlBase$Ruta").GetAwaiter().GetResult()
          $StatusCode = [int]$Resp.StatusCode
          $BodyText = $Resp.Content.ReadAsStringAsync().GetAwaiter().GetResult()
        } catch {
          $StatusCode = 0
        } finally {
          $Sw.Stop()
        }

        $Resultados.Add([PSCustomObject]@{
          StatusCode = $StatusCode
          LatenciaMs = $Sw.Elapsed.TotalMilliseconds
          Body       = $BodyText
        })
      }
    } finally {
      $Client.Dispose()
    }

    return $Resultados
  }

  $Tareas = New-Object System.Collections.Generic.List[object]
  $Muestras = New-Object System.Collections.Generic.List[object]
  $SwTotal = $null

  try {
    foreach ($WorkerPlan in $PlanWorkers) {
      $Ps = [PowerShell]::Create()
      $Ps.RunspacePool = $Pool
      $null = $Ps.AddScript($ScriptWorker).AddArgument($BaseUrl).AddArgument($WorkerPlan.Token).AddArgument($WorkerPlan.Rutas).AddArgument($ReadySignal).AddArgument($StartSignal)
      $Handle = $Ps.BeginInvoke()
      $Tareas.Add([PSCustomObject]@{ PowerShell = $Ps; Handle = $Handle })
    }

    $null = $ReadySignal.Wait(30000)
    $SwTotal = [System.Diagnostics.Stopwatch]::StartNew()
    $StartSignal.Set()

    foreach ($t in $Tareas) {
      $Salida = $t.PowerShell.EndInvoke($t.Handle)
      foreach ($item in $Salida) { $Muestras.Add($item) }
      $t.PowerShell.Dispose()
    }
    $SwTotal.Stop()
  } finally {
    $StartSignal.Set()
    $StartSignal.Dispose()
    $ReadySignal.Dispose()
    $Pool.Close()
    $Pool.Dispose()
  }

  $StatsDespues = Get-AdminStatsSnapshot $BaseUrl $AdminToken

  $Respuestas200 = 0
  $Respuestas429 = 0
  $Errores5xx = 0
  $ErroresOtros = 0
  $ResueltosPorLegacy = 0
  $ResueltosPorFallback = 0
  $RespuestasDegradadas = 0

  foreach ($m in $Muestras) {
    $Code = [int]$m.StatusCode
    if ($Code -eq 200) {
      $Respuestas200++
      if (-not [string]::IsNullOrWhiteSpace($m.Body)) {
        try {
          $Dto = $m.Body | ConvertFrom-Json
          if ($Dto.fallbackActivo) {
            $ResueltosPorFallback++
          } elseif ($Dto.proveedorUtilizado -eq "LEGACY") {
            $ResueltosPorLegacy++
          }
          if ($Dto.degradado) {
            $RespuestasDegradadas++
          }
        } catch { }
      }
    } elseif ($Code -eq 429) {
      $Respuestas429++
    } elseif ($Code -ge 500) {
      $Errores5xx++
    } else {
      $ErroresOtros++
    }
  }

  $Ordenadas = @($Muestras | ForEach-Object { [double]$_.LatenciaMs } | Sort-Object)
  $Promedio = 0.0
  if ($Ordenadas.Count -gt 0) {
    $Promedio = [Math]::Round(($Ordenadas | Measure-Object -Average).Average, 2)
  }
  $DuracionRealSeg = if ($SwTotal) { [Math]::Max(0.001, $SwTotal.Elapsed.TotalSeconds) } else { 0.001 }

  $Resultado = [PSCustomObject]@{
    Escenario            = $NombreEscenario
    ModoUbicaciones      = $ModoUbicaciones
    RequestsTotales      = $Muestras.Count
    Concurrencia         = $Concurrency
    UsuariosVirtuales    = $NumUsuarios
    ActividadesUnicas    = $ActividadesUnicas
    DuracionTotalSeg     = [Math]::Round($DuracionRealSeg, 2)
    ThroughputReqPorSeg  = [Math]::Round($Muestras.Count / $DuracionRealSeg, 2)
    Respuestas200        = $Respuestas200
    Respuestas429        = $Respuestas429
    Errores5xx           = $Errores5xx
    ErroresOtros         = $ErroresOtros
    ResueltosPorLegacy   = $ResueltosPorLegacy
    ResueltosPorFallback = $ResueltosPorFallback
    RespuestasDegradadas = $RespuestasDegradadas
    LatenciaPromedioMs   = $Promedio
    LatenciaP50Ms        = Get-Percentil $Ordenadas 0.50
    LatenciaP95Ms        = Get-Percentil $Ordenadas 0.95
    LatenciaMaxMs        = if ($Ordenadas.Count -gt 0) { [Math]::Round([double]$Ordenadas[-1], 2) } else { 0.0 }
  }

  $Resultado | Format-List | Out-Host
  Show-StatsDelta $StatsAntes $StatsDespues
}

if ($Scenario -eq "All" -or $Scenario -eq "LegacyActivo") {
  Invoke-EscenarioCarga -NombreEscenario "Escenario 1: Servicio Legacy ENCENDIDO (con fallas inyectadas por el binario)" -ScenarioOffset 0
}

if ($Scenario -eq "All" -or $Scenario -eq "LegacyCaido") {
  if ($SkipDockerControl) {
    Invoke-EscenarioCarga -NombreEscenario "Escenario 2: Servicio Legacy CAIDO (sin control Docker)" -ScenarioOffset 1
  } else {
    Write-Host "`nDeteniendo contenedor clima-legacy para simular caida total..." -ForegroundColor Magenta
    docker compose stop clima-legacy | Out-Null
    Start-Sleep -Seconds 2
    try {
      Invoke-EscenarioCarga -NombreEscenario "Escenario 2: Servicio Legacy CAIDO (Circuit Breaker + Fallback a WeatherAPI)" -ScenarioOffset 1
    } finally {
      Write-Host "`nRestaurando contenedor clima-legacy..." -ForegroundColor Cyan
      docker compose start clima-legacy | Out-Null
    }
  }
}
