package com.tacs.backend.controllers;

import com.tacs.backend.config.SecurityConfig;
import com.tacs.backend.config.TimeConfig;
import com.tacs.backend.domain.actividad.TipoActividad;
import com.tacs.backend.domain.actividad.TipoEstadoActividad;
import com.tacs.backend.domain.clima.TipoProveedorClima;
import com.tacs.backend.domain.usuario.TipoRol;
import com.tacs.backend.domain.usuario.Usuario;
import com.tacs.backend.dtos.actividades.ActividadDto;
import com.tacs.backend.dtos.actividades.UbicacionDto;
import com.tacs.backend.dtos.clima.PronosticoRespuestaDto;
import com.tacs.backend.dtos.usuario.UsuarioDto;
import com.tacs.backend.exceptions.EstadoInvalidoException;
import com.tacs.backend.exceptions.NoParticipanteException;
import com.tacs.backend.exceptions.RateLimitClimaExcedidoException;
import com.tacs.backend.repositories.UsuarioRepository;
import com.tacs.backend.services.ActividadesService;
import com.tacs.backend.services.JwtService;
import com.tacs.backend.services.implem.JwtServiceImplem;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.cache.CacheManager;
import org.springframework.context.annotation.Import;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.http.MediaType;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(controllers = ActividadesController.class)
@Import({SecurityConfig.class, JwtServiceImplem.class, TimeConfig.class})
@TestPropertySource(properties = {
    "security.jwt.secret=test-secret-key-with-at-least-32-bytes",
    "security.jwt.expiration-seconds=3600"
})
class ActividadesControllerTest
{
  @Autowired
  private MockMvc mockMvc;

  @Autowired
  private JwtService jwtService;

  @MockitoBean
  private UsuarioRepository usuarioRepository;

  @MockitoBean
  private ActividadesService actividadesService;

  @MockitoBean
  private CacheManager cacheManager;

  private Usuario yo;
  private String tokenYo;
  private ActividadDto mockActividadDto;

  @BeforeEach
  void setUp()
  {
    yo = new Usuario("yo", "password-hash", TipoRol.USER);
    yo.setId("user-id");

    when(usuarioRepository.findById("user-id")).thenReturn(Optional.of(yo));
    tokenYo = jwtService.generarToken(yo);

    UsuarioDto organizadorDto = new UsuarioDto("user-id", "yo", TipoRol.USER, null);
    mockActividadDto = new ActividadDto(
        "act-1",
        "Asado de fin de año",
        "Descripcion",
        TipoActividad.AIRE_LIBRE,
        null,
        LocalDateTime.now().plusDays(2),
        120,
        2,
        10,
        organizadorDto,
        List.of(organizadorDto),
        24,
        null,
        List.of(),
        TipoEstadoActividad.PROPUESTA,
        null
    );
  }

  @Test
  void getMisActividadesSinTokenDevuelveUnauthorized() throws Exception
  {
    mockMvc.perform(get("/api/actividades/me"))
        .andExpect(status().isUnauthorized());
  }

  @Test
  void getMisActividadesConOrganizadorTrueDevuelveOrganizadas() throws Exception
  {
    when(actividadesService.actividadesOrganizadas("user-id", null))
        .thenReturn(List.of(mockActividadDto));

    mockMvc.perform(get("/api/actividades/me?organizador=true")
            .header("Authorization", "Bearer " + tokenYo))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$[0].titulo").value("Asado de fin de año"));

    verify(actividadesService).actividadesOrganizadas("user-id", null);
  }

  @Test
  void getMisActividadesConOrganizadorFalseDevuelveParticipadas() throws Exception
  {
    when(actividadesService.actividadesParticipadas("user-id", null))
        .thenReturn(List.of(mockActividadDto));

    mockMvc.perform(get("/api/actividades/me?organizador=false")
            .header("Authorization", "Bearer " + tokenYo))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$[0].titulo").value("Asado de fin de año"));

    verify(actividadesService).actividadesParticipadas("user-id", null);
  }

  @Test
  void getMisActividadesSinFiltroOrganizadorDevuelveTodas() throws Exception
  {
    when(actividadesService.actividadesDelUsuario("user-id", null))
        .thenReturn(List.of(mockActividadDto));

    mockMvc.perform(get("/api/actividades/me")
            .header("Authorization", "Bearer " + tokenYo))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$[0].titulo").value("Asado de fin de año"));

    verify(actividadesService).actividadesDelUsuario("user-id", null);
  }

  @Test
  void getMisActividadesConFiltroEstado() throws Exception
  {
    when(actividadesService.actividadesOrganizadas("user-id", TipoEstadoActividad.PROPUESTA))
        .thenReturn(List.of(mockActividadDto));

    mockMvc.perform(get("/api/actividades/me?organizador=true&estado=PROPUESTA")
            .header("Authorization", "Bearer " + tokenYo))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$[0].titulo").value("Asado de fin de año"));

    verify(actividadesService).actividadesOrganizadas("user-id", TipoEstadoActividad.PROPUESTA);
  }

  @Test
  void getMisActividadesVaciaDevuelveListaVacia() throws Exception
  {
    when(actividadesService.actividadesDelUsuario("user-id", null))
        .thenReturn(List.of());

    mockMvc.perform(get("/api/actividades/me")
            .header("Authorization", "Bearer " + tokenYo))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$").isEmpty());
  }

  @Test
  void obtenerActividadPorIdSinTokenDevuelveUnauthorized() throws Exception
  {
    mockMvc.perform(get("/api/actividades/act-1"))
        .andExpect(status().isUnauthorized());
  }

  @Test
  void obtenerActividadPorIdConTokenDevuelveActividad() throws Exception
  {
    when(actividadesService.obtenerActividad("act-1")).thenReturn(mockActividadDto);

    mockMvc.perform(get("/api/actividades/act-1")
            .header("Authorization", "Bearer " + tokenYo))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.id").value("act-1"))
        .andExpect(jsonPath("$.titulo").value("Asado de fin de año"));
  }

  @Test
  @DisplayName("GET /api/actividades/{id} no filtra propiedades booleanas internas de validacion en ubicacion")
  void obtenerActividadPorId_ubicacionNoSerializaUbicacionValidaNiCoordenadasCompletas() throws Exception
  {
    UbicacionDto ubicacion = new UbicacionDto("Palermo", -34.588, -58.430);
    ActividadDto conUbicacion = new ActividadDto(
        mockActividadDto.id(),
        mockActividadDto.titulo(),
        mockActividadDto.descripcion(),
        mockActividadDto.tipoActividad(),
        ubicacion,
        mockActividadDto.fecha(),
        mockActividadDto.duracionEstimada(),
        mockActividadDto.minimoParticipantes(),
        mockActividadDto.maximoParticipantes(),
        mockActividadDto.organizador(),
        mockActividadDto.participantes(),
        mockActividadDto.horasAnticipacion(),
        mockActividadDto.rangoReprogramacion(),
        mockActividadDto.cambiosFecha(),
        mockActividadDto.estadoActividad(),
        mockActividadDto.reglasClima());
    when(actividadesService.obtenerActividad("act-1")).thenReturn(conUbicacion);

    mockMvc.perform(get("/api/actividades/act-1")
            .header("Authorization", "Bearer " + tokenYo))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.ubicacion.ciudad").value("Palermo"))
        .andExpect(jsonPath("$.ubicacion.ubicacionValida").doesNotExist())
        .andExpect(jsonPath("$.ubicacion.coordenadasCompletas").doesNotExist());
  }

  @Test
  void unirseActividadConTokenDevuelveNoContent() throws Exception
  {
    mockMvc.perform(post("/api/actividades/act-1/participantes")
            .header("Authorization", "Bearer " + tokenYo))
        .andExpect(status().isNoContent());

    verify(actividadesService).unirseActividad("act-1", "user-id");
  }

  @Test
  void bajarseActividadConTokenDevuelveNoContent() throws Exception
  {
    mockMvc.perform(delete("/api/actividades/act-1/participantes")
            .header("Authorization", "Bearer " + tokenYo))
        .andExpect(status().isNoContent());

    verify(actividadesService).bajarseActividad("act-1", "user-id");
  }

  @Test
  void bajarseActividadCanceladaDevuelveBadRequest() throws Exception
  {
    doThrow(new EstadoInvalidoException("No se pueden bajar participantes de una actividad CANCELADA"))
        .when(actividadesService).bajarseActividad("act-1", "user-id");

    mockMvc.perform(delete("/api/actividades/act-1/participantes")
            .header("Authorization", "Bearer " + tokenYo))
        .andExpect(status().isBadRequest())
        .andExpect(jsonPath("$.detail").value("No se pueden bajar participantes de una actividad CANCELADA"));
  }

  @Test
  void bajarseActividadSinSerParticipanteDevuelveForbidden() throws Exception
  {
    doThrow(new NoParticipanteException("No sos participante de esta actividad"))
        .when(actividadesService).bajarseActividad("act-1", "user-id");

    mockMvc.perform(delete("/api/actividades/act-1/participantes")
            .header("Authorization", "Bearer " + tokenYo))
        .andExpect(status().isForbidden())
        .andExpect(jsonPath("$.detail").value("No sos participante de esta actividad"));
  }

  @Test
  void obtenerClimaActividad_actividadCancelada_devuelveBadRequest() throws Exception
  {
    when(actividadesService.obtenerClimaActividad("act-1", "user-id"))
        .thenThrow(new EstadoInvalidoException("El pronóstico no está disponible para actividades canceladas"));

    mockMvc.perform(get("/api/actividades/act-1/clima")
            .header("Authorization", "Bearer " + tokenYo))
        .andExpect(status().isBadRequest())
        .andExpect(jsonPath("$.detail").value("El pronóstico no está disponible para actividades canceladas"));
  }

  @Test
  void crearActividadParaDentroDeUnaHoraDevuelveCreated() throws Exception
  {
    when(actividadesService.createActividad(any(), any())).thenReturn(mockActividadDto);

    String body = """
        {
          "titulo": "Asado de fin de año",
          "descripcion": "Despedida del año",
          "tipoActividad": "AIRE_LIBRE",
          "ubicacion": {
            "direccion": "Av. Corrientes 1234",
            "latitud": -34.6037,
            "longitud": -58.3816
          },
          "fecha": "%s",
          "duracionEstimada": 120,
          "cantidadMinima": 2,
          "cantidadMaxima": 10
        }
        """.formatted(LocalDateTime.now().plusHours(1).toString());

    mockMvc.perform(post("/api/actividades")
            .header("Authorization", "Bearer " + tokenYo)
            .contentType(MediaType.APPLICATION_JSON)
            .content(body))
        .andExpect(status().isCreated());
  }

  @Test
  void crearActividadConFechaPasadaDevuelveBadRequest() throws Exception
  {
    String body = """
        {
          "titulo": "Asado de fin de año",
          "descripcion": "Despedida del año",
          "tipoActividad": "AIRE_LIBRE",
          "ubicacion": {
            "ciudad": "CABA",
            "latitud": -34.6037,
            "longitud": -58.3816
          },
          "fecha": "%s",
          "duracionEstimada": 120,
          "cantidadMinima": 2,
          "cantidadMaxima": 10
        }
        """.formatted(LocalDateTime.now().minusDays(1).toString());

    mockMvc.perform(post("/api/actividades")
            .header("Authorization", "Bearer " + tokenYo)
            .contentType(MediaType.APPLICATION_JSON)
            .content(body))
        .andExpect(status().isBadRequest())
        .andExpect(jsonPath("$.errores.fecha").value("La fecha debe ser futura"))
        .andExpect(jsonPath("$.detail").value("La fecha debe ser futura"));
  }

  @Test
  void buscarActividadesConTokenValidoDevuelvePagina() throws Exception
  {
    Page<ActividadDto> pagina = new PageImpl<>(List.of(mockActividadDto), PageRequest.of(0, 20), 1);
    when(actividadesService.buscarActividades(
        any(), any(), any(), any(), any(), any(), any(Pageable.class)))
        .thenReturn(pagina);

    mockMvc.perform(get("/api/actividades?tipo=AIRE_LIBRE&busqueda=asado")
            .header("Authorization", "Bearer " + tokenYo)
            .header("traceparent", "00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.content[0].id").value("act-1"))
        .andExpect(jsonPath("$.totalElements").value(1));
  }

  @Test
  void buscarActividadesConRangoFechasInvalidoDevuelveBadRequest() throws Exception
  {
    when(actividadesService.buscarActividades(
        any(), any(), any(), any(), any(), any(), any(Pageable.class)))
        .thenThrow(new IllegalArgumentException("La fecha de inicio no puede ser posterior a la fecha de fin"));

    mockMvc.perform(get("/api/actividades?fechaInicio=2026-12-31&fechaFin=2026-01-01")
            .header("Authorization", "Bearer " + tokenYo))
        .andExpect(status().isBadRequest())
        .andExpect(jsonPath("$.detail").value("La fecha de inicio no puede ser posterior a la fecha de fin"));
  }

  @Test
  void buscarActividadesConSortInexistenteDevuelveBadRequest() throws Exception
  {
    when(actividadesService.buscarActividades(
        any(), any(), any(), any(), any(), any(), any(Pageable.class)))
        .thenThrow(new IllegalArgumentException("El campo de ordenamiento 'campoQueNoExiste' no existe"));

    mockMvc.perform(get("/api/actividades?sort=campoQueNoExiste,asc")
            .header("Authorization", "Bearer " + tokenYo))
        .andExpect(status().isBadRequest())
        .andExpect(jsonPath("$.detail").value("El campo de ordenamiento 'campoQueNoExiste' no existe"));

    ArgumentCaptor<Pageable> pageableCaptor = ArgumentCaptor.forClass(Pageable.class);
    verify(actividadesService).buscarActividades(any(), any(), any(), any(), any(), any(), pageableCaptor.capture());
    assertThat(pageableCaptor.getValue().getSort().getOrderFor("campoQueNoExiste"))
        .isEqualTo(Sort.Order.asc("campoQueNoExiste"));
  }

  @Test
  @DisplayName("GET /api/actividades/{id}/clima devuelve 200 OK con payload degradado explicito cuando los proveedores no estan disponibles")
  void obtenerClimaActividad_respuestaDegradada_devuelveOkConBanderaDegradado() throws Exception
  {
    PronosticoRespuestaDto degradada = new PronosticoRespuestaDto(
        null,
        null,
        TipoProveedorClima.LEGACY,
        null,
        true,
        true,
        "El servicio climático está recibiendo alta demanda en este momento (modo degradado).");
    when(actividadesService.obtenerClimaActividad("act-1", "user-id")).thenReturn(degradada);

    mockMvc.perform(get("/api/actividades/act-1/clima")
            .header("Authorization", "Bearer " + tokenYo))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.degradado").value(true))
        .andExpect(jsonPath("$.fallbackActivo").value(true))
        .andExpect(jsonPath("$.climaActual").doesNotExist())
        .andExpect(jsonPath("$.pronosticoFuturo").doesNotExist())
        .andExpect(jsonPath("$.mensajeEstado").value(
            "El servicio climático está recibiendo alta demanda en este momento (modo degradado)."));
  }

  @Test
  @DisplayName("GET /api/actividades/{id}/clima mapea RateLimitClimaExcedidoException a 429 Too Many Requests con Retry-After")
  void obtenerClimaActividad_rateLimitExcedido_devuelve429EnLugarDe503() throws Exception
  {
    when(actividadesService.obtenerClimaActividad("act-1", "user-id"))
        .thenThrow(new RateLimitClimaExcedidoException("Limite de solicitudes excedido hacia WeatherAPI", null));

    mockMvc.perform(get("/api/actividades/act-1/clima")
            .header("Authorization", "Bearer " + tokenYo))
        .andExpect(status().isTooManyRequests())
        .andExpect(header().string("Retry-After", "1"))
        .andExpect(jsonPath("$.detail").value("Limite de solicitudes excedido hacia WeatherAPI"));
  }

  @Test
  @DisplayName("POST /api/actividades con coordenadas fuera de rango devuelve 400 Bad Request")
  void crearActividad_coordenadasFueraDeRango_devuelveBadRequest() throws Exception
  {
    String body = """
        {
          "titulo": "Partido en Palermo",
          "descripcion": "Cancha 5",
          "tipoActividad": "AIRE_LIBRE",
          "ubicacion": {
            "ciudad": "Palermo",
            "latitud": 999,
            "longitud": 999
          },
          "fecha": "%s",
          "duracionEstimada": 2,
          "cantidadMinima": 2,
          "cantidadMaxima": 10
        }
        """.formatted(LocalDateTime.now().plusDays(1).toString());

    mockMvc.perform(post("/api/actividades")
            .header("Authorization", "Bearer " + tokenYo)
            .contentType(MediaType.APPLICATION_JSON)
            .content(body))
        .andExpect(status().isBadRequest())
        .andExpect(jsonPath("$.errores['ubicacion.latitud']").exists())
        .andExpect(jsonPath("$.errores['ubicacion.longitud']").exists());
  }

  @Test
  @DisplayName("POST /api/actividades con solo latitud sin longitud devuelve 400 Bad Request")
  void crearActividad_soloLatitudSinLongitud_devuelveBadRequest() throws Exception
  {
    String body = """
        {
          "titulo": "Partido en Palermo",
          "descripcion": "Cancha 5",
          "tipoActividad": "AIRE_LIBRE",
          "ubicacion": {
            "ciudad": "Palermo",
            "latitud": -34.6037
          },
          "fecha": "%s",
          "duracionEstimada": 2,
          "cantidadMinima": 2,
          "cantidadMaxima": 10
        }
        """.formatted(LocalDateTime.now().plusDays(1).toString());

    mockMvc.perform(post("/api/actividades")
            .header("Authorization", "Bearer " + tokenYo)
            .contentType(MediaType.APPLICATION_JSON)
            .content(body))
        .andExpect(status().isBadRequest())
        .andExpect(jsonPath("$.errores['ubicacion.coordenadasCompletas']")
            .value("Debe enviar latitud y longitud juntas"));
  }

  @Test
  @DisplayName("PATCH /api/actividades/{id}/configuracion-clima con dias de reprogramacion en 0 devuelve 400 Bad Request")
  void actualizarConfiguracionClima_diasReprogramacionCero_devuelveBadRequest() throws Exception
  {
    String body = """
        {
          "horasAnticipacion": 24,
          "rangoReprogramacion": {
            "dias": 0,
            "horaInicio": 10,
            "horaFinal": 18
          }
        }
        """;

    mockMvc.perform(patch("/api/actividades/act-1/configuracion-clima")
            .header("Authorization", "Bearer " + tokenYo)
            .contentType(MediaType.APPLICATION_JSON)
            .content(body))
        .andExpect(status().isBadRequest())
        .andExpect(jsonPath("$.errores['rangoReprogramacion.dias']")
            .value("Los días de reprogramación deben ser al menos 1"));
  }

  @Test
  @DisplayName("PATCH /api/actividades/{id}/configuracion-clima con reglas climaticas invalidas devuelve 400 Bad Request")
  void actualizarConfiguracionClima_reglasClimaInvalidas_devuelveBadRequest() throws Exception
  {
    String body = """
        {
          "reglasClima": {
            "maxProbabilidadLluvia": 150,
            "minTemperatura": 40,
            "maxTemperatura": 10,
            "maxViento": -5
          }
        }
        """;

    mockMvc.perform(patch("/api/actividades/act-1/configuracion-clima")
            .header("Authorization", "Bearer " + tokenYo)
            .contentType(MediaType.APPLICATION_JSON)
            .content(body))
        .andExpect(status().isBadRequest())
        .andExpect(jsonPath("$.errores['reglasClima.maxProbabilidadLluvia']").exists())
        .andExpect(jsonPath("$.errores['reglasClima.maxViento']").exists())
        .andExpect(jsonPath("$.errores['reglasClima.rangoTemperaturaValido']").exists());
  }
}
