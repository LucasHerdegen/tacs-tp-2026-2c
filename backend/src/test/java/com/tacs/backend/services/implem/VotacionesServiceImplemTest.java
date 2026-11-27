package com.tacs.backend.services.implem;

import com.tacs.backend.domain.actividad.Actividad;
import com.tacs.backend.domain.actividad.RangoReprogramacion;
import com.tacs.backend.domain.actividad.TipoActividad;
import com.tacs.backend.domain.actividad.TipoEstadoActividad;
import com.tacs.backend.domain.actividad.Ubicacion;
import com.tacs.backend.domain.clima.Clima;
import com.tacs.backend.domain.clima.ReglasClima;
import com.tacs.backend.domain.usuario.TipoRol;
import com.tacs.backend.domain.usuario.Usuario;
import com.tacs.backend.domain.votacion.Alternativa;
import com.tacs.backend.domain.votacion.Votacion;
import com.tacs.backend.domain.votacion.Voto;
import com.tacs.backend.dtos.votacion.AlternativaPostDto;
import com.tacs.backend.dtos.votacion.VotacionDto;
import com.tacs.backend.dtos.votacion.VotacionPostDto;
import com.tacs.backend.exceptions.AccesoDenegadoException;
import com.tacs.backend.exceptions.AlternativaNotFoundException;
import com.tacs.backend.exceptions.EstadoInvalidoException;
import com.tacs.backend.exceptions.NoParticipanteException;
import com.tacs.backend.exceptions.ProveedorClimaIndisponibleException;
import com.tacs.backend.exceptions.QuorumInvalidoException;
import com.tacs.backend.exceptions.RangoReprogramacionInvalidoException;
import com.tacs.backend.exceptions.UsuarioNotFoundException;
import com.tacs.backend.exceptions.VotacionCerradaException;
import com.tacs.backend.exceptions.VotacionNotFoundException;
import com.tacs.backend.mappers.ActividadesMapper;
import com.tacs.backend.mappers.ClimaMapper;
import com.tacs.backend.mappers.VotacionMapper;
import com.tacs.backend.repositories.ActividadesRepository;
import com.tacs.backend.repositories.UsuarioRepository;
import com.tacs.backend.repositories.VotacionesRepository;
import com.tacs.backend.services.ActividadesService;
import com.tacs.backend.services.NotificacionInboxService;
import com.tacs.backend.services.ProveedorClima;
import com.tacs.backend.services.ServicioNotificaciones;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InOrder;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.dao.OptimisticLockingFailureException;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyBoolean;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class VotacionesServiceImplemTest
{
  private static final Ubicacion UBICACION = new Ubicacion("Palermo", -34.58, -58.43);

  @Mock
  private VotacionesRepository votacionesRepository;

  @Mock
  private ActividadesRepository actividadesRepository;

  @Mock
  private UsuarioRepository usuarioRepository;

  @Mock
  private VotacionMapper votacionMapper;

  @Mock
  private ProveedorClima proveedorClima;

  @Mock
  private ServicioNotificaciones servicioNotificaciones;

  @Mock
  private NotificacionInboxService notificacionInboxService;

  private VotacionesServiceImplem service;

  private void inicializarService()
  {
    OptimisticLockingRetry retry = new OptimisticLockingRetry();
    ActividadesService actividadesService = new ActividadesServiceImplem(
        actividadesRepository, usuarioRepository, mock(ActividadesMapper.class),
        proveedorClima, mock(ClimaMapper.class), servicioNotificaciones,
        notificacionInboxService, votacionesRepository, retry);
    service = new VotacionesServiceImplem(votacionesRepository, actividadesRepository, usuarioRepository,
        votacionMapper, proveedorClima, servicioNotificaciones, notificacionInboxService,
        retry, actividadesService);
  }

  @Test
  void resolverConQuorumAlcanzadoReprogramaLaActividadALaFechaGanadoraEnElOrdenCorrecto()
  {
    Actividad actividad = crearActividad(TipoEstadoActividad.PROPUESTA);
    LocalDateTime fechaGanadora = LocalDateTime.now().plusDays(3);
    Alternativa ganadora = crearAlternativa("1", 1, fechaGanadora);

    Votacion votacion = crearVotacion(actividad, 2, List.of(ganadora));
    votarDosVeces(votacion, ganadora);

    when(votacionesRepository.findById("10")).thenReturn(Optional.of(votacion));
    when(votacionesRepository.cerrarSiAbierta(votacion)).thenReturn(Optional.of(votacion));
    when(votacionMapper.votacionToVotacionDto(votacion, "1")).thenReturn(mock(VotacionDto.class));

    inicializarService();
    service.resolverVotacion("10", "1");

    assertThat(actividad.getFechaRealizacion()).isEqualTo(fechaGanadora);
    assertThat(actividad.getEstado()).isEqualTo(TipoEstadoActividad.REPROGRAMADA);
    assertThat(votacion.isAbierta()).isFalse();
    assertThat(votacion.getAlternativaGanadora()).isEqualTo(ganadora);

    InOrder orden = inOrder(votacionesRepository, actividadesRepository, servicioNotificaciones, notificacionInboxService);
    orden.verify(votacionesRepository).cerrarSiAbierta(votacion);
    orden.verify(actividadesRepository).save(actividad);
    orden.verify(servicioNotificaciones).notificarATodos(any(), any());
    orden.verify(notificacionInboxService).crearParaTodos(any(), any(), any(), any(), any());
  }

  @Test
  void resolverSinQuorumCancelaLaActividadYNoDejaGanadoraEnElOrdenCorrecto()
  {
    Actividad actividad = crearActividad(TipoEstadoActividad.PROPUESTA);
    Alternativa alternativa = crearAlternativa("1", 1, LocalDateTime.now().plusDays(3));

    Votacion votacion = crearVotacion(actividad, 5, List.of(alternativa)); // quorum 5, un solo voto
    votarDosVeces(votacion, alternativa); // 2 votos < 5 requeridos

    when(votacionesRepository.findById("10")).thenReturn(Optional.of(votacion));
    when(votacionesRepository.cerrarSiAbierta(votacion)).thenReturn(Optional.of(votacion));
    when(votacionMapper.votacionToVotacionDto(votacion, "1")).thenReturn(mock(VotacionDto.class));

    inicializarService();
    service.resolverVotacion("10", "1");

    assertThat(actividad.getEstado()).isEqualTo(TipoEstadoActividad.CANCELADA);
    assertThat(votacion.isAbierta()).isFalse();
    assertThat(votacion.getAlternativaGanadora()).isNull();

    InOrder orden = inOrder(votacionesRepository, actividadesRepository, servicioNotificaciones, notificacionInboxService);
    orden.verify(votacionesRepository).cerrarSiAbierta(votacion);
    orden.verify(actividadesRepository).save(actividad);
    orden.verify(servicioNotificaciones).notificarATodos(any(), any());
    orden.verify(notificacionInboxService).crearParaTodos(any(), any(), any(), any(), any());
  }

  @Test
  void resolverCuandoElCierreCondicionalFallaPorConcurrenciaNoReprogramaNiNotifica()
  {
    LocalDateTime fechaOriginal = LocalDateTime.now().plusDays(1);
    Actividad actividad = crearActividad(TipoEstadoActividad.PROPUESTA, fechaOriginal);
    Alternativa ganadora = crearAlternativa("1", 1, LocalDateTime.now().plusDays(3));

    Votacion votacion = crearVotacion(actividad, 2, List.of(ganadora));
    votarDosVeces(votacion, ganadora);

    when(votacionesRepository.findById("10")).thenReturn(Optional.of(votacion));
    when(votacionesRepository.cerrarSiAbierta(votacion)).thenReturn(Optional.empty());

    inicializarService();

    assertThatThrownBy(() -> service.resolverVotacion("10", "1"))
        .isInstanceOf(VotacionCerradaException.class);

    assertThat(actividad.getFechaRealizacion()).isEqualTo(fechaOriginal);
    assertThat(actividad.getEstado()).isEqualTo(TipoEstadoActividad.PROPUESTA);
    verify(actividadesRepository, never()).save(any());
    verifyNoInteractions(servicioNotificaciones, notificacionInboxService);
  }

  @Test
  void resolverConQuorumReintentaGuardarActividadAnteConflictoOptimistaYNotificaATodos()
  {
    LocalDateTime fechaOriginal = LocalDateTime.now().plusDays(1);
    LocalDateTime fechaGanadora = LocalDateTime.now().plusDays(3);
    Actividad actividadInicial = crearActividad(TipoEstadoActividad.PROPUESTA, fechaOriginal);
    Actividad actividadRecargada = crearActividad(TipoEstadoActividad.CONFIRMADA, fechaOriginal);
    Usuario nuevoParticipante = crearUsuarioConId("3");
    actividadRecargada.agregarParticipante(nuevoParticipante);

    Alternativa ganadora = crearAlternativa("1", 1, fechaGanadora);
    Votacion votacion = crearVotacion(actividadInicial, 2, List.of(ganadora));
    votarDosVeces(votacion, ganadora);

    when(votacionesRepository.findById("10")).thenReturn(Optional.of(votacion));
    when(votacionesRepository.cerrarSiAbierta(votacion)).thenReturn(Optional.of(votacion));
    when(actividadesRepository.findById("act-1")).thenReturn(Optional.of(actividadRecargada));
    when(actividadesRepository.save(any(Actividad.class)))
        .thenThrow(new OptimisticLockingFailureException("Colision con alta concurrente"))
        .thenAnswer(inv -> inv.getArgument(0));
    when(votacionMapper.votacionToVotacionDto(votacion, "1")).thenReturn(mock(VotacionDto.class));

    inicializarService();
    service.resolverVotacion("10", "1");

    assertThat(actividadRecargada.getEstado()).isEqualTo(TipoEstadoActividad.REPROGRAMADA);
    assertThat(actividadRecargada.getFechaRealizacion()).isEqualTo(fechaGanadora);
    assertThat(actividadRecargada.getCambiosFecha()).hasSize(1);
    verify(actividadesRepository, times(2)).save(any(Actividad.class));
    verify(servicioNotificaciones, times(1)).notificarATodos(any(), eq(actividadRecargada.getParticipantes()));
    verify(notificacionInboxService, times(1))
        .crearParaTodos(any(), any(), eq("act-1"), eq("10"), eq(actividadRecargada.getParticipantes()));
  }

  @Test
  void resolverVotacionSobreActividadFinalizadaLanzaEstadoInvalidoYNoCierraVotacion()
  {
    Actividad actividad = crearActividad(TipoEstadoActividad.FINALIZADA);
    Alternativa ganadora = crearAlternativa("1", 1, LocalDateTime.now().plusDays(3));
    Votacion votacion = crearVotacion(actividad, 2, List.of(ganadora));
    votarDosVeces(votacion, ganadora);

    when(votacionesRepository.findById("10")).thenReturn(Optional.of(votacion));

    inicializarService();

    assertThatThrownBy(() -> service.resolverVotacion("10", "1"))
        .isInstanceOf(EstadoInvalidoException.class)
        .hasMessageContaining("FINALIZADA")
        .hasMessageNotContaining("abrir una votacion");

    verify(votacionesRepository, never()).cerrarSiAbierta(any());
    verify(actividadesRepository, never()).save(any());
  }

  @Test
  void resolverSinAlternativasCancelaLaActividad()
  {
    Actividad actividad = crearActividad(TipoEstadoActividad.PROPUESTA);
    Votacion votacion = crearVotacion(actividad, 1, List.of());

    when(votacionesRepository.findById("10")).thenReturn(Optional.of(votacion));
    when(votacionesRepository.cerrarSiAbierta(votacion)).thenReturn(Optional.of(votacion));
    when(votacionMapper.votacionToVotacionDto(votacion, "1")).thenReturn(mock(VotacionDto.class));

    inicializarService();
    service.resolverVotacion("10", "1");

    assertThat(actividad.getEstado()).isEqualTo(TipoEstadoActividad.CANCELADA);
    assertThat(votacion.getAlternativaGanadora()).isNull();
  }

  @Test
  void resolverSinQuorumYSinEstadoConfiguradoLanzaExcepcionClaraEnVezDeNullPointer()
  {
    Actividad actividad = crearActividad(null); // estado no configurado
    Alternativa alternativa = crearAlternativa("1", 1, LocalDateTime.now().plusDays(3));

    Votacion votacion = crearVotacion(actividad, 5, List.of(alternativa)); // quorum 5, un solo voto
    votacion.registrarVoto(votoDe("1", alternativa));

    when(votacionesRepository.findById("10")).thenReturn(Optional.of(votacion));

    inicializarService();

    assertThatThrownBy(() -> service.resolverVotacion("10", "1"))
        .isInstanceOf(IllegalStateException.class);

    verify(actividadesRepository, never()).save(any());
    verify(votacionesRepository, never()).cerrarSiAbierta(any());
  }

  @Test
  void resolverUnaVotacionYaCerradaLanzaExcepcionYNoTocaLaActividad()
  {
    Actividad actividad = crearActividad(null);
    Votacion votacion = crearVotacion(actividad, 1, List.of());
    votacion.setAbierta(false);

    when(votacionesRepository.findById("10")).thenReturn(Optional.of(votacion));

    inicializarService();

    assertThatThrownBy(() -> service.resolverVotacion("10", "1"))
        .isInstanceOf(VotacionCerradaException.class);

    verify(actividadesRepository, never()).save(any());
    verify(votacionesRepository, never()).cerrarSiAbierta(any());
  }

  @Test
  void abreVotacionAutomaticaSoloConLosDiasQueTienenAlgunaHoraFavorableDentroDelRango()
  {
    LocalDateTime fechaOriginal = LocalDateTime.now().plusDays(1);
    Actividad actividad = crearActividad(TipoEstadoActividad.PROPUESTA, fechaOriginal);
    actividad.setId("50");
    actividad.setMinimoParticipantes(4);
    actividad.setReglasClima(new ReglasClima(30.0, 10.0, 30.0, 20.0));
    actividad.setRangoReprogramacion(new RangoReprogramacion(3, 10, 14)); // 3 dias, franja 10-14hs (grilla: 10,12,14)

    Clima malo = new Clima(80, 20, 10);
    Clima bueno = new Clima(5, 22, 10);
    LocalDateTime fechaFavorable = fechaOriginal.plusDays(2).withHour(12).withMinute(0).withSecond(0).withNano(0);

    when(actividadesRepository.findById("50")).thenReturn(Optional.of(actividad));
    when(votacionesRepository.findByAbiertaTrueAndActividadId("50")).thenReturn(Optional.empty());
    when(proveedorClima.obtenerPronostico(eq(UBICACION), any())).thenReturn(malo); // el resto de dias y horas
    when(proveedorClima.obtenerPronostico(eq(UBICACION), eq(fechaFavorable))).thenReturn(bueno); // salvo esta
    when(votacionesRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));
    when(votacionMapper.votacionToVotacionDto(any())).thenReturn(mock(VotacionDto.class));

    inicializarService();
    Optional<VotacionDto> resultado = service.abrirVotacionAutomatica("50");

    assertThat(resultado).isPresent();

    ArgumentCaptor<Votacion> captor = ArgumentCaptor.forClass(Votacion.class);
    verify(votacionesRepository).save(captor.capture());
    Votacion votacionCreada = captor.getValue();

    assertThat(votacionCreada.getAlternativas()).hasSize(1);
    assertThat(votacionCreada.getAlternativas().getFirst().getFecha()).isEqualTo(fechaFavorable);
    assertThat(votacionCreada.getQuorumMinimo()).isEqualTo(4); // = minimoParticipantes de la actividad
    assertThat(votacionCreada.isAbierta()).isTrue();
  }

  @Test
  void ofreceUnaAlternativaPorCadaHoraFavorableDelMismoDiaEnVezDeQuedarseConLaDeMenorProbabilidadDeLluvia()
  {
    LocalDateTime fechaOriginal = LocalDateTime.now().plusDays(1);
    Actividad actividad = crearActividad(TipoEstadoActividad.PROPUESTA, fechaOriginal);
    actividad.setId("54");
    actividad.setReglasClima(new ReglasClima(30.0, 10.0, 30.0, 20.0)); // max 30% de lluvia permitido
    actividad.setRangoReprogramacion(new RangoReprogramacion(1, 10, 14)); // 1 dia, grilla: 10, 12, 14

    LocalDateTime dia1 = fechaOriginal.plusDays(1);
    LocalDateTime hora10 = dia1.withHour(10).withMinute(0).withSecond(0).withNano(0);
    LocalDateTime hora12 = dia1.withHour(12).withMinute(0).withSecond(0).withNano(0);
    LocalDateTime hora14 = dia1.withHour(14).withMinute(0).withSecond(0).withNano(0);

    when(actividadesRepository.findById("54")).thenReturn(Optional.of(actividad));
    when(votacionesRepository.findByAbiertaTrueAndActividadId("54")).thenReturn(Optional.empty());
    when(proveedorClima.obtenerPronostico(UBICACION, hora10)).thenReturn(new Clima(20, 22, 10)); // cumple, 20%
    when(proveedorClima.obtenerPronostico(UBICACION, hora12)).thenReturn(new Clima(80, 22, 10)); // no cumple
    when(proveedorClima.obtenerPronostico(UBICACION, hora14)).thenReturn(new Clima(5, 22, 10));  // cumple, 5%
    when(votacionesRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));
    when(votacionMapper.votacionToVotacionDto(any())).thenReturn(mock(VotacionDto.class));

    inicializarService();
    service.abrirVotacionAutomatica("54");

    ArgumentCaptor<Votacion> captor = ArgumentCaptor.forClass(Votacion.class);
    verify(votacionesRepository).save(captor.capture());
    List<Alternativa> alternativas = captor.getValue().getAlternativas();

    // hora10 y hora14 cumplen, se ofrecen ambas; hora12 no cumple y queda afuera
    assertThat(alternativas).hasSize(2);
    assertThat(alternativas).extracting(Alternativa::getFecha).containsExactly(hora10, hora14);
    assertThat(alternativas).extracting(Alternativa::getNumeroAlternativa).containsExactly(1, 2);
  }

  @Test
  void cancelaLaActividadSiNingunaHoraDeNingunDiaDelRangoTieneClimaFavorable()
  {
    LocalDateTime fechaOriginal = LocalDateTime.now().plusDays(1);
    Actividad actividad = crearActividad(TipoEstadoActividad.PROPUESTA, fechaOriginal);
    actividad.setId("51");
    actividad.setReglasClima(new ReglasClima(30.0, 10.0, 30.0, 20.0));
    actividad.setRangoReprogramacion(new RangoReprogramacion(3, 10, 14));

    when(actividadesRepository.findById("51")).thenReturn(Optional.of(actividad));
    when(votacionesRepository.findByAbiertaTrueAndActividadId("51")).thenReturn(Optional.empty());
    when(proveedorClima.obtenerPronostico(any(), any())).thenReturn(new Clima(80, 20, 10)); // siempre desfavorable

    inicializarService();
    Optional<VotacionDto> resultado = service.abrirVotacionAutomatica("51");

    assertThat(resultado).isEmpty();
    assertThat(actividad.getEstado()).isEqualTo(TipoEstadoActividad.CANCELADA);
    verify(actividadesRepository).save(actividad);
    verify(votacionesRepository, never()).save(any());
  }

  @Test
  void noCancelaLaActividadSiTodosLosDiasCandidatosFallanPorIndisponibilidadDelProveedor()
  {
    LocalDateTime fechaOriginal = LocalDateTime.now().plusDays(1);
    Actividad actividad = crearActividad(TipoEstadoActividad.PROPUESTA, fechaOriginal);
    actividad.setId("53");
    actividad.setReglasClima(new ReglasClima(30.0, 10.0, 30.0, 20.0));
    actividad.setRangoReprogramacion(new RangoReprogramacion(3, 10, 14));

    when(actividadesRepository.findById("53")).thenReturn(Optional.of(actividad));
    when(votacionesRepository.findByAbiertaTrueAndActividadId("53")).thenReturn(Optional.empty());
    when(proveedorClima.obtenerPronostico(any(), any()))
        .thenThrow(new ProveedorClimaIndisponibleException("Proveedor de clima no disponible"));

    inicializarService();
    Optional<VotacionDto> resultado = service.abrirVotacionAutomatica("53");

    assertThat(resultado).isEmpty();

    // No tiene sentido cancelar una actividad si no devolvio alternativas favorables porque el proveedor estaba caido

    assertThat(actividad.getEstado()).isEqualTo(TipoEstadoActividad.PROPUESTA);
    verify(actividadesRepository, never()).save(any());
    verify(votacionesRepository, never()).save(any());
  }

  @Test
  void cancelaLaActividadSiNoTieneRangoReprogramacionConfiguradoSinConsultarElClima()
  {
    Actividad actividad = crearActividad(TipoEstadoActividad.PROPUESTA);
    actividad.setId("55");
    actividad.setReglasClima(new ReglasClima(30.0, 10.0, 30.0, 20.0));
    actividad.setRangoReprogramacion(null);

    when(actividadesRepository.findById("55")).thenReturn(Optional.of(actividad));
    when(votacionesRepository.findByAbiertaTrueAndActividadId("55")).thenReturn(Optional.empty());

    inicializarService();
    Optional<VotacionDto> resultado = service.abrirVotacionAutomatica("55");

    assertThat(resultado).isEmpty();
    assertThat(actividad.getEstado()).isEqualTo(TipoEstadoActividad.CANCELADA);
    verify(proveedorClima, never()).obtenerPronostico(any(), any());
  }

  @Test
  void siLaFechaOriginalYaPasoUsaUnMargenMinimoParaLaFechaLimiteEnVezDeUnaFechaPasada()
  {
    LocalDateTime fechaOriginal = LocalDateTime.now().minusHours(2); // ya paso
    Actividad actividad = crearActividad(TipoEstadoActividad.PROPUESTA, fechaOriginal);
    actividad.setId("52");
    actividad.setReglasClima(new ReglasClima(30.0, 10.0, 30.0, 20.0));
    actividad.setRangoReprogramacion(new RangoReprogramacion(3, 10, 14));

    when(actividadesRepository.findById("52")).thenReturn(Optional.of(actividad));
    when(votacionesRepository.findByAbiertaTrueAndActividadId("52")).thenReturn(Optional.empty());
    when(proveedorClima.obtenerPronostico(any(), any())).thenReturn(new Clima(5, 22, 10)); // todos favorables
    when(votacionesRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));
    when(votacionMapper.votacionToVotacionDto(any())).thenReturn(mock(VotacionDto.class));

    inicializarService();
    service.abrirVotacionAutomatica("52");

    ArgumentCaptor<Votacion> captor = ArgumentCaptor.forClass(Votacion.class);
    verify(votacionesRepository).save(captor.capture());
    LocalDateTime fechaLimite = captor.getValue().getFechaLimite();

    assertThat(fechaLimite).isAfter(LocalDateTime.now());
    assertThat(fechaLimite).isBefore(LocalDateTime.now().plusHours(2));
  }

  @Test
  void noAbreVotacionAutomaticaSiLaActividadYaTieneUnaAbierta()
  {
    Actividad actividad = crearActividad(TipoEstadoActividad.PROPUESTA);
    actividad.setId("53");
    actividad.setReglasClima(new ReglasClima(30.0, 10.0, 30.0, 20.0));

    when(actividadesRepository.findById("53")).thenReturn(Optional.of(actividad));
    when(votacionesRepository.findByAbiertaTrueAndActividadId("53")).thenReturn(Optional.of(new Votacion()));

    inicializarService();

    assertThatThrownBy(() -> service.abrirVotacionAutomatica("53"))
        .isInstanceOf(IllegalStateException.class);

    verify(proveedorClima, never()).obtenerPronostico(any(), any());
    verify(actividadesRepository, never()).save(any());
  }

  @Test
  void crearVotacionConQuorumMenorAlMinimoDeParticipantesLanzaExcepcion()
  {
    Actividad actividad = crearActividad(null); // minimoParticipantes = 2, ver helper
    actividad.setId("60");

    VotacionPostDto dto = new VotacionPostDto(1, LocalDateTime.now().plusDays(1),
        List.of(new AlternativaPostDto(LocalDateTime.now().plusDays(2))));

    when(actividadesRepository.findById("60")).thenReturn(Optional.of(actividad));

    inicializarService();

    assertThatThrownBy(() -> service.crearVotacion("60", dto, "1"))
        .isInstanceOf(QuorumInvalidoException.class);

    verify(votacionesRepository, never()).save(any());
  }

  @Test
  void crearVotacionConQuorumMayorAlMaximoDeParticipantesLanzaExcepcion()
  {
    Actividad actividad = crearActividad(null); // maximoParticipantes = 10
    actividad.setId("60");

    VotacionPostDto dto = new VotacionPostDto(11, LocalDateTime.now().plusDays(1),
        List.of(new AlternativaPostDto(LocalDateTime.now().plusDays(2))));

    when(actividadesRepository.findById("60")).thenReturn(Optional.of(actividad));

    inicializarService();

    assertThatThrownBy(() -> service.crearVotacion("60", dto, "1"))
        .isInstanceOf(QuorumInvalidoException.class);

    verify(votacionesRepository, never()).save(any());
  }

  @Test
  void crearVotacionConAlternativasDuplicadasLanzaExcepcion()
  {
    Actividad actividad = crearActividad(null);
    actividad.setId("60");
    LocalDateTime fechaRepetida = LocalDateTime.now().plusDays(2).withHour(14).withMinute(0).withSecond(0).withNano(0);

    VotacionPostDto dto = new VotacionPostDto(2, LocalDateTime.now(),
        List.of(new AlternativaPostDto(fechaRepetida), new AlternativaPostDto(fechaRepetida.plusSeconds(20))));

    when(actividadesRepository.findById("60")).thenReturn(Optional.of(actividad));

    inicializarService();

    assertThatThrownBy(() -> service.crearVotacion("60", dto, "1"))
        .isInstanceOf(IllegalArgumentException.class)
        .hasMessageContaining("duplicadas");

    verify(votacionesRepository, never()).save(any());
  }

  @Test
  @DisplayName("Permite abrir votación manual cuando la actividad no tiene rango de reprogramación configurado")
  void crearVotacion_sinRangoReprogramacion_permiteAbrirVotacionManual()
  {
    Actividad actividad = crearActividad(TipoEstadoActividad.PROPUESTA);
    actividad.setId("62");
    actividad.setRangoReprogramacion(null);

    LocalDateTime fechaAlternativa = LocalDateTime.now().plusDays(10).withHour(16).withMinute(0);
    VotacionPostDto dto = new VotacionPostDto(2, LocalDateTime.now().plusHours(12),
        List.of(new AlternativaPostDto(fechaAlternativa)));

    when(actividadesRepository.findById("62")).thenReturn(Optional.of(actividad));
    when(votacionesRepository.findByAbiertaTrueAndActividadId("62")).thenReturn(Optional.empty());
    when(proveedorClima.obtenerPronostico(UBICACION, fechaAlternativa)).thenReturn(new Clima(10, 22, 12));
    when(votacionesRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));
    when(votacionMapper.votacionToVotacionDto(any(), eq("1"))).thenReturn(mock(VotacionDto.class));

    inicializarService();
    service.crearVotacion("62", dto, "1");

    ArgumentCaptor<Votacion> captor = ArgumentCaptor.forClass(Votacion.class);
    verify(votacionesRepository).save(captor.capture());
    assertThat(captor.getValue().getAlternativas()).hasSize(1);
    assertThat(captor.getValue().getAlternativas().getFirst().getFecha()).isEqualTo(fechaAlternativa);
  }

  @Test
  @DisplayName("Rechaza con RangoReprogramacionInvalidoException si tiene rango configurado y la alternativa queda fuera")
  void crearVotacion_conAlternativaFueraDeRangoConfigurado_lanzaRangoReprogramacionInvalidoException()
  {
    LocalDateTime fechaOriginal = LocalDateTime.now().plusDays(1);
    Actividad actividad = crearActividad(TipoEstadoActividad.PROPUESTA, fechaOriginal);
    actividad.setId("63");
    actividad.setRangoReprogramacion(new RangoReprogramacion(2, 10, 18));

    LocalDateTime fechaFueraDeRango = fechaOriginal.plusDays(5).withHour(14).withMinute(0);
    VotacionPostDto dto = new VotacionPostDto(2, LocalDateTime.now().plusHours(12),
        List.of(new AlternativaPostDto(fechaFueraDeRango)));

    when(actividadesRepository.findById("63")).thenReturn(Optional.of(actividad));
    when(votacionesRepository.findByAbiertaTrueAndActividadId("63")).thenReturn(Optional.empty());

    inicializarService();

    assertThatThrownBy(() -> service.crearVotacion("63", dto, "1"))
        .isInstanceOf(RangoReprogramacionInvalidoException.class);

    verify(votacionesRepository, never()).save(any());
  }

  @Test
  void crearVotacionConQuorumIgualAlMinimoDeParticipantesEsValida()
  {
    Actividad actividad = crearActividad(null); // minimoParticipantes = 2
    actividad.setId("61");

    LocalDateTime fechaAlternativa = LocalDateTime.now().plusDays(2);
    VotacionPostDto dto = new VotacionPostDto(2, LocalDateTime.now(),
        List.of(new AlternativaPostDto(fechaAlternativa)));

    when(actividadesRepository.findById("61")).thenReturn(Optional.of(actividad));
    when(votacionesRepository.findByAbiertaTrueAndActividadId("61")).thenReturn(Optional.empty());
    when(proveedorClima.obtenerPronostico(UBICACION, fechaAlternativa)).thenReturn(new Clima(5, 22, 10));
    when(votacionesRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));
    when(votacionMapper.votacionToVotacionDto(any(), eq("1"))).thenReturn(mock(VotacionDto.class));

    inicializarService();
    service.crearVotacion("61", dto, "1"); // no debe lanzar QuorumInvalidoException

    ArgumentCaptor<Votacion> captor = ArgumentCaptor.forClass(Votacion.class);
    verify(votacionesRepository).save(captor.capture());
    assertThat(captor.getValue().getQuorumMinimo()).isEqualTo(2);
  }

  @Test
  void crearVotacionAsignaUnIdACadaAlternativaCreada()
  {
    Actividad actividad = crearActividad(null);
    actividad.setId("61");

    LocalDateTime fechaAlternativa = LocalDateTime.now().plusDays(2);
    VotacionPostDto dto = new VotacionPostDto(2, LocalDateTime.now(),
        List.of(new AlternativaPostDto(fechaAlternativa)));

    when(actividadesRepository.findById("61")).thenReturn(Optional.of(actividad));
    when(votacionesRepository.findByAbiertaTrueAndActividadId("61")).thenReturn(Optional.empty());
    when(proveedorClima.obtenerPronostico(UBICACION, fechaAlternativa)).thenReturn(new Clima(5, 22, 10));
    when(votacionesRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));
    when(votacionMapper.votacionToVotacionDto(any(), eq("1"))).thenReturn(mock(VotacionDto.class));

    inicializarService();
    service.crearVotacion("61", dto, "1");

    ArgumentCaptor<Votacion> captor = ArgumentCaptor.forClass(Votacion.class);
    verify(votacionesRepository).save(captor.capture());
    assertThat(captor.getValue().getAlternativas()).extracting("id").doesNotContainNull();
  }

  @Test
  void crearVotacionConFechaFueraDeLaCoberturaDelProveedorCreaLaAlternativaConClimaNull()
  {
    Actividad actividad = crearActividad(null);
    actividad.setId("61");

    LocalDateTime fechaAlternativa = LocalDateTime.now().plusDays(2);
    VotacionPostDto dto = new VotacionPostDto(2, LocalDateTime.now(),
        List.of(new AlternativaPostDto(fechaAlternativa)));

    when(actividadesRepository.findById("61")).thenReturn(Optional.of(actividad));
    when(votacionesRepository.findByAbiertaTrueAndActividadId("61")).thenReturn(Optional.empty());
    when(proveedorClima.obtenerPronostico(UBICACION, fechaAlternativa))
        .thenThrow(new ProveedorClimaIndisponibleException("Sin datos de forecast (fuera de la cobertura traida)"));
    when(votacionesRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));
    when(votacionMapper.votacionToVotacionDto(any(), eq("1"))).thenReturn(mock(VotacionDto.class));

    inicializarService();
    service.crearVotacion("61", dto, "1"); // no debe lanzar ProveedorClimaIndisponibleException

    ArgumentCaptor<Votacion> captor = ArgumentCaptor.forClass(Votacion.class);
    verify(votacionesRepository).save(captor.capture());
    assertThat(captor.getValue().getAlternativas()).singleElement()
        .extracting(Alternativa::getClima).isNull();
  }

  @Test
  void crearVotacionSobreActividadCanceladaLanzaEstadoInvalidoException()
  {
    Actividad actividad = crearActividad(null);
    actividad.setId("1");
    actividad.setEstado(TipoEstadoActividad.CANCELADA);

    VotacionPostDto dto = new VotacionPostDto(2, LocalDateTime.now(),
        List.of(new AlternativaPostDto(LocalDateTime.now().plusDays(2))));

    when(actividadesRepository.findById("1")).thenReturn(Optional.of(actividad));

    inicializarService();
    assertThatThrownBy(() -> service.crearVotacion("1", dto, "1"))
        .isInstanceOf(EstadoInvalidoException.class);
  }

  @Test
  void crearVotacionSobreActividadFinalizadaLanzaEstadoInvalidoException()
  {
    Actividad actividad = crearActividad(null);
    actividad.setId("1");
    actividad.setEstado(TipoEstadoActividad.FINALIZADA);

    VotacionPostDto dto = new VotacionPostDto(2, LocalDateTime.now(),
        List.of(new AlternativaPostDto(LocalDateTime.now().plusDays(2))));

    when(actividadesRepository.findById("1")).thenReturn(Optional.of(actividad));

    inicializarService();
    assertThatThrownBy(() -> service.crearVotacion("1", dto, "1"))
        .isInstanceOf(EstadoInvalidoException.class);
  }

  @Test
  void abrirVotacionAutomaticaSobreActividadCanceladaLanzaEstadoInvalidoException()
  {
    Actividad actividad = crearActividad(null);
    actividad.setId("1");
    actividad.setEstado(TipoEstadoActividad.CANCELADA);

    when(actividadesRepository.findById("1")).thenReturn(Optional.of(actividad));

    inicializarService();
    assertThatThrownBy(() -> service.abrirVotacionAutomatica("1"))
        .isInstanceOf(EstadoInvalidoException.class);
  }

  @Test
  void crearVotacionSobreActividadCanceladaPorNoOrganizadorLanzaAccesoDenegadoException()
  {
    Actividad actividad = crearActividad(null);
    actividad.setId("1");
    actividad.setEstado(TipoEstadoActividad.CANCELADA);

    VotacionPostDto dto = new VotacionPostDto(2, LocalDateTime.now().plusDays(1),
        List.of(new AlternativaPostDto(LocalDateTime.now().plusDays(2))));

    when(actividadesRepository.findById("1")).thenReturn(Optional.of(actividad));

    inicializarService();
    assertThatThrownBy(() -> service.crearVotacion("1", dto, "2"))
        .isInstanceOf(AccesoDenegadoException.class);

    verify(votacionesRepository, never()).save(any());
  }

  @Test
  void votarRegistraElVotoYDevuelveLaVotacionActualizada()
  {
    Actividad actividad = crearActividad(null);
    Usuario participante = crearUsuarioConId("1");

    Alternativa alternativa = crearAlternativa("1", 1, LocalDateTime.now().plusDays(2));
    Votacion votacion = crearVotacion(actividad, 2, List.of(alternativa));

    when(votacionesRepository.findById("10")).thenReturn(Optional.of(votacion));
    when(usuarioRepository.findById("1")).thenReturn(Optional.of(participante));
    when(votacionesRepository.save(votacion)).thenReturn(votacion);
    when(votacionMapper.votacionToVotacionDto(votacion, "1")).thenReturn(mock(VotacionDto.class));

    inicializarService();
    service.votar("10", "1", 1);

    assertThat(votacion.cantidadVotos(alternativa)).isEqualTo(1);
    verify(votacionesRepository).save(votacion);
  }

  @Test
  void votarConUsuarioInexistenteLanzaExcepcion()
  {
    Actividad actividad = crearActividad(null);
    actividad.agregarParticipante(crearUsuarioConId("99"));
    Alternativa alternativa = crearAlternativa("1", 1, LocalDateTime.now().plusDays(2));
    Votacion votacion = crearVotacion(actividad, 2, List.of(alternativa));

    when(votacionesRepository.findById("10")).thenReturn(Optional.of(votacion));
    when(usuarioRepository.findById("99")).thenReturn(Optional.empty());

    inicializarService();

    assertThatThrownBy(() -> service.votar("10", "99", 1))
        .isInstanceOf(UsuarioNotFoundException.class);

    verify(votacionesRepository, never()).save(any());
  }

  @Test
  void votarConUsuarioQueNoEsParticipanteDeLaActividadLanzaExcepcion()
  {
    Actividad actividad = crearActividad(null); // sin el usuario 5 en participantes

    Alternativa alternativa = crearAlternativa("1", 1, LocalDateTime.now().plusDays(2));
    Votacion votacion = crearVotacion(actividad, 2, List.of(alternativa));

    when(votacionesRepository.findById("10")).thenReturn(Optional.of(votacion));

    inicializarService();

    assertThatThrownBy(() -> service.votar("10", "5", 1))
        .isInstanceOf(NoParticipanteException.class);

    verify(usuarioRepository, never()).findById(any());
    verify(votacionesRepository, never()).save(any());
  }

  @Test
  void votarSobreVotacionCerradaPorUsuarioAjenoLanzaNoParticipanteException()
  {
    Actividad actividad = crearActividad(null);
    Votacion votacion = crearVotacion(actividad, 2, List.of());
    votacion.setAbierta(false);

    when(votacionesRepository.findById("10")).thenReturn(Optional.of(votacion));

    inicializarService();

    assertThatThrownBy(() -> service.votar("10", "5", 1))
        .isInstanceOf(NoParticipanteException.class);

    verify(usuarioRepository, never()).findById(any());
    verify(votacionesRepository, never()).save(any());
  }

  @Test
  void votarUnaAlternativaInexistenteLanzaExcepcion()
  {
    Actividad actividad = crearActividad(null);
    Usuario participante = crearUsuarioConId("1");

    Alternativa alternativa = crearAlternativa("1", 1, LocalDateTime.now().plusDays(2));
    Votacion votacion = crearVotacion(actividad, 2, List.of(alternativa)); // solo existe la alternativa numero 1

    when(votacionesRepository.findById("10")).thenReturn(Optional.of(votacion));
    when(usuarioRepository.findById("1")).thenReturn(Optional.of(participante));

    inicializarService();

    assertThatThrownBy(() -> service.votar("10", "1", 99))
        .isInstanceOf(AlternativaNotFoundException.class);

    verify(votacionesRepository, never()).save(any());
  }

  @Test
  void votarSobreUnaVotacionCerradaLanzaExcepcion()
  {
    Actividad actividad = crearActividad(null);
    Votacion votacion = crearVotacion(actividad, 2, List.of());
    votacion.setAbierta(false);

    when(votacionesRepository.findById("10")).thenReturn(Optional.of(votacion));

    inicializarService();

    assertThatThrownBy(() -> service.votar("10", "1", 1))
        .isInstanceOf(VotacionCerradaException.class);

    verify(usuarioRepository, never()).findById(any());
    verify(votacionesRepository, never()).save(any());
  }

  @Test
  void revotarPisaElVotoAnteriorEnVezDeAcumularlo()
  {
    Actividad actividad = crearActividad(null);
    Usuario participante = crearUsuarioConId("1");

    Alternativa sabado = crearAlternativa("1", 1, LocalDateTime.now().plusDays(2));
    Alternativa domingo = crearAlternativa("2", 2, LocalDateTime.now().plusDays(3));
    Votacion votacion = crearVotacion(actividad, 2, List.of(sabado, domingo));

    when(votacionesRepository.findById("10")).thenReturn(Optional.of(votacion));
    when(usuarioRepository.findById("1")).thenReturn(Optional.of(participante));
    when(votacionesRepository.save(votacion)).thenReturn(votacion);
    when(votacionMapper.votacionToVotacionDto(votacion, "1")).thenReturn(mock(VotacionDto.class));

    inicializarService();
    service.votar("10", "1", 1); // vota sabado
    service.votar("10", "1", 2); // cambia de opinion, vota domingo

    assertThat(votacion.cantidadVotos(sabado)).isEqualTo(0);
    assertThat(votacion.cantidadVotos(domingo)).isEqualTo(1);
  }

  @Test
  void agregarAlternativaSobreVotacionCerradaLanzaExcepcion()
  {
    Votacion votacion = crearVotacion(crearActividad(null), 2, List.of());
    votacion.setAbierta(false);

    when(votacionesRepository.findById("10")).thenReturn(Optional.of(votacion));

    inicializarService();

    assertThatThrownBy(() -> service.agregarAlternativa("10", new AlternativaPostDto(LocalDateTime.now().plusDays(1)), "1"))
        .isInstanceOf(VotacionCerradaException.class);

    verify(votacionesRepository, never()).save(any());
    verify(proveedorClima, never()).obtenerPronostico(any(), any());
  }

  @Test
  void eliminarAlternativaSobreVotacionCerradaLanzaExcepcion()
  {
    Alternativa alternativa = crearAlternativa("1", 1, LocalDateTime.now().plusDays(1));
    Votacion votacion = crearVotacion(crearActividad(null), 2, List.of(alternativa));
    votacion.setAbierta(false);

    when(votacionesRepository.findById("10")).thenReturn(Optional.of(votacion));

    inicializarService();

    assertThatThrownBy(() -> service.eliminarAlternativa("10", 1, "1"))
        .isInstanceOf(VotacionCerradaException.class);

    verify(votacionesRepository, never()).save(any());
  }

  @Test
  void eliminarAlternativaInexistenteLanzaExcepcion()
  {
    Alternativa alternativa = crearAlternativa("1", 1, LocalDateTime.now().plusDays(1));
    Votacion votacion = crearVotacion(crearActividad(null), 2, List.of(alternativa));

    when(votacionesRepository.findById("10")).thenReturn(Optional.of(votacion));

    inicializarService();

    assertThatThrownBy(() -> service.eliminarAlternativa("10", 99, "1"))
        .isInstanceOf(AlternativaNotFoundException.class);

    verify(votacionesRepository, never()).save(any());
  }

  @Test
  void eliminarAlternativaExistenteLaSacaDeLaVotacion()
  {
    Alternativa alternativa = crearAlternativa("1", 1, LocalDateTime.now().plusDays(1));
    Votacion votacion = crearVotacion(crearActividad(null), 2, List.of(alternativa));

    when(votacionesRepository.findById("10")).thenReturn(Optional.of(votacion));
    when(votacionesRepository.save(votacion)).thenReturn(votacion);

    inicializarService();
    service.eliminarAlternativa("10", 1, "1");

    assertThat(votacion.getAlternativas()).isEmpty();
  }

  @Test
  void agregarAlternativaConFechaDuplicadaLanzaExcepcion()
  {
    LocalDateTime fechaExistente = LocalDateTime.now().plusDays(1).withHour(16).withMinute(30);
    Alternativa alternativa = crearAlternativa("1", 1, fechaExistente);
    Votacion votacion = crearVotacion(crearActividad(null), 2, List.of(alternativa));

    when(votacionesRepository.findById("10")).thenReturn(Optional.of(votacion));

    inicializarService();

    assertThatThrownBy(() -> service.agregarAlternativa("10", new AlternativaPostDto(fechaExistente), "1"))
        .isInstanceOf(IllegalArgumentException.class)
        .hasMessageContaining("misma fecha y hora");

    verify(votacionesRepository, never()).save(any());
  }

  @Test
  void obtenerVotacionInexistenteLanzaExcepcion()
  {
    when(votacionesRepository.findById("404")).thenReturn(Optional.empty());

    inicializarService();

    assertThatThrownBy(() -> service.obtenerVotacion("404", "1"))
        .isInstanceOf(VotacionNotFoundException.class);
  }

  @Test
  void obtenerVotacionPorUsuarioAjenoLanzaNoParticipanteException()
  {
    Votacion votacion = crearVotacion(crearActividad(null), 2, List.of());

    when(votacionesRepository.findById("10")).thenReturn(Optional.of(votacion));

    inicializarService();

    assertThatThrownBy(() -> service.obtenerVotacion("10", "ajeno-99"))
        .isInstanceOf(NoParticipanteException.class);
  }

  @Test
  void obtenerVotacionDevuelveElDtoMapeadoDeLaVotacionEncontrada()
  {
    Votacion votacion = crearVotacion(crearActividad(null), 2, List.of());
    VotacionDto dtoEsperado = mock(VotacionDto.class);

    when(votacionesRepository.findById("10")).thenReturn(Optional.of(votacion));
    when(votacionMapper.votacionToVotacionDto(votacion, "1")).thenReturn(dtoEsperado);

    inicializarService();
    VotacionDto resultado = service.obtenerVotacion("10", "1");

    assertThat(resultado).isEqualTo(dtoEsperado);
  }

  @Test
  void eliminarVotacionInexistenteLanzaExcepcion()
  {
    when(votacionesRepository.findById("404")).thenReturn(Optional.empty());

    inicializarService();

    assertThatThrownBy(() -> service.eliminarVotacion("404", "1"))
        .isInstanceOf(VotacionNotFoundException.class);

    verify(votacionesRepository, never()).delete(any());
  }

  @Test
  void eliminarVotacionExistenteLaBorraDelRepositorio()
  {
    Votacion votacion = crearVotacion(crearActividad(null), 2, List.of());

    when(votacionesRepository.findById("10")).thenReturn(Optional.of(votacion));

    inicializarService();
    service.eliminarVotacion("10", "1");

    verify(votacionesRepository).delete(votacion);
  }

  @Test
  void votacionesConUsuarioInexistenteLanzaExcepcion()
  {
    when(usuarioRepository.existsById("404")).thenReturn(false);

    inicializarService();

    assertThatThrownBy(() -> service.votaciones("404", true))
        .isInstanceOf(UsuarioNotFoundException.class);

    verify(votacionesRepository, never()).findByAbiertaAndActividadOrganizadorId(anyBoolean(), any());
  }

  @Test
  void votacionesCombinaLasOrganizadasYLasParticipadas()
  {
    Votacion organizada = crearVotacion(crearActividad(null), 2, List.of());
    Votacion participada = crearVotacion(crearActividad(null), 3, List.of());

    when(usuarioRepository.existsById("1")).thenReturn(true);
    when(votacionesRepository.findByAbiertaYUsuarioInvolucrado(true, "1")).thenReturn(List.of(organizada, participada));
    when(votacionMapper.votacionToVotacionDto(organizada, "1")).thenReturn(mock(VotacionDto.class));
    when(votacionMapper.votacionToVotacionDto(participada, "1")).thenReturn(mock(VotacionDto.class));

    inicializarService();
    List<VotacionDto> resultado = service.votaciones("1", true);

    assertThat(resultado).hasSize(2);
  }

  @Test
  void votacionesDevuelveListaVaciaSiElUsuarioNoTieneNinguna()
  {
    when(usuarioRepository.existsById("1")).thenReturn(true);
    when(votacionesRepository.findByAbiertaYUsuarioInvolucrado(false, "1")).thenReturn(List.of());

    inicializarService();
    List<VotacionDto> resultado = service.votaciones("1", false);

    assertThat(resultado).isEmpty();
  }

  /* Auxiliares */
  private Actividad crearActividad(TipoEstadoActividad estado)
  {
    return crearActividad(estado, LocalDateTime.now().plusDays(1));
  }

  private Actividad crearActividad(TipoEstadoActividad estado, LocalDateTime fecha)
  {
    Actividad actividad = new Actividad(
        "Asado en el parque",
        "Actividad de prueba",
        TipoActividad.AIRE_LIBRE,
        UBICACION,
        fecha,
        2,
        LocalDateTime.now(),
        2,
        10,
        crearUsuarioConId("1"));
    actividad.setId("act-1");
    actividad.setEstado(estado);
    actividad.setRangoReprogramacion(new RangoReprogramacion(5, 0, 23));
    return actividad;
  }

  private Alternativa crearAlternativa(String id, int numero, LocalDateTime fecha)
  {
    Alternativa alternativa = new Alternativa();
    alternativa.setId(id);
    alternativa.setNumeroAlternativa(numero);
    alternativa.setFecha(fecha);
    return alternativa;
  }

  private Votacion crearVotacion(Actividad actividad, int quorumMinimo, List<Alternativa> alternativas)
  {
    Votacion votacion = new Votacion();
    votacion.setId("10");
    votacion.setActividad(actividad);
    votacion.setQuorumMinimo(quorumMinimo);
    votacion.setAbierta(true);
    alternativas.forEach(votacion::agregarAlternativa);
    return votacion;
  }

  private void votarDosVeces(Votacion votacion, Alternativa alternativa)
  {
    votacion.registrarVoto(votoDe("1", alternativa));
    votacion.registrarVoto(votoDe("2", alternativa));
  }

  private Voto votoDe(String usuarioId, Alternativa alternativa)
  {
    Usuario usuario = new Usuario("usuario" + usuarioId, "password", TipoRol.USER);
    usuario.setId(usuarioId);

    Voto voto = new Voto();
    voto.setUsuario(usuario);
    voto.setAlternativa(alternativa);
    return voto;
  }

  private Usuario crearUsuarioConId(String id)
  {
    Usuario usuario = new Usuario("usuario" + id, "password", TipoRol.USER);
    usuario.setId(id);
    return usuario;
  }
}
