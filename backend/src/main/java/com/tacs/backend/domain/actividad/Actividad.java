package com.tacs.backend.domain.actividad;

import com.tacs.backend.domain.clima.Clima;
import com.tacs.backend.domain.clima.ReglasClima;
import com.tacs.backend.domain.usuario.Usuario;

import com.tacs.backend.exceptions.AccesoDenegadoException;
import com.tacs.backend.exceptions.CapacidadMaximaException;
import com.tacs.backend.exceptions.EstadoInvalidoException;
import com.tacs.backend.exceptions.NoParticipanteException;
import com.tacs.backend.exceptions.YaEsParticipanteException;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

@Getter
@Setter
@NoArgsConstructor
public class Actividad
{
  private String id;

  private Long version;

  @Override
  public boolean equals(Object o)
  {
    if (this == o) return true;
    if (o == null || getClass() != o.getClass()) return false;
    Actividad actividad = (Actividad) o;
    return id != null && id.equals(actividad.id);
  }

  @Override
  public int hashCode()
  {
    return getClass().hashCode();
  }

  private String titulo;
  private String descripcion;


  private TipoActividad tipo;


  private Ubicacion ubicacion;

  private LocalDateTime fechaCreacion;
  private LocalDateTime fechaRealizacion;
  private int duracionEstimada;
  private int minimoParticipantes;
  private int maximoParticipantes;
  private boolean recordatorioEnviado;


  private Usuario organizador;


  private List<Usuario> participantes = new ArrayList<>();

  private int horasAnticipacion = 24;


  private RangoReprogramacion rangoReprogramacion;


  private List<CambioFecha> cambiosFecha = new ArrayList<>();


  private TipoEstadoActividad estado;


  private ReglasClima reglasClima;

  public Actividad(String titulo, String descripcion, TipoActividad tipoActividad, Ubicacion ubicacion,
                   LocalDateTime fechaRealizacion, int duracionEstimada,
                   LocalDateTime fechaCreacion, int minimoParticipantes, int maximoParticipantes, Usuario organizador)
  {
    this.titulo = titulo;
    this.descripcion = descripcion;
    this.tipo = tipoActividad;
    this.ubicacion = ubicacion;
    this.duracionEstimada = duracionEstimada;
    this.fechaCreacion = fechaCreacion;
    this.fechaRealizacion = fechaRealizacion;
    this.minimoParticipantes = minimoParticipantes;
    this.maximoParticipantes = maximoParticipantes;
    this.organizador = organizador;
    this.agregarParticipante(organizador);
  }

  /**
   * Marca que el recordatorio de inicio ya fue enviado para esta actividad.
   */
  public void marcarRecordatorioEnviado()
  {
    this.recordatorioEnviado = true;
  }

  /**
   * Evalua si un pronostico climatico dado cumple con las reglas configuradas
   * para que la actividad pueda realizarse normalmente.
   *
   * @param clima El pronostico a evaluar.
   * @return true si el clima es favorable o no hay reglas; false en caso contrario.
   */
  public boolean cumpleCondiciones(Clima clima)
  {
    if (this.reglasClima == null)
      return true;
    return this.reglasClima.esFavorable(clima);
  }

  /**
   * Devuelve la fecha y hora estimada de finalizacion de la actividad.
   */
  public LocalDateTime getFechaFin()
  {
    return this.fechaRealizacion != null ? this.fechaRealizacion.plusHours(this.duracionEstimada) : null;
  }

  /**
   * Valida que la actividad admita abrir una votacion (no este CANCELADA ni FINALIZADA).
   *
   * @throws EstadoInvalidoException Si la actividad esta CANCELADA o FINALIZADA.
   */
  public void validarPermiteAbrirVotacion()
  {
    if (this.estado == TipoEstadoActividad.CANCELADA || this.estado == TipoEstadoActividad.FINALIZADA)
      throw new EstadoInvalidoException("No se puede abrir una votacion sobre una actividad " + this.estado);
  }

  /**
   * Valida que la actividad pueda transicionar al estado destino indicado.
   *
   * @param nuevoEstado Estado destino deseado.
   * @throws EstadoInvalidoException Si la transicion desde el estado actual no es valida.
   */
  public void validarCambioEstado(TipoEstadoActividad nuevoEstado)
  {
    if (this.estado != null)
      Estados.getEstado(this.estado).validarCambioEstado(nuevoEstado);
  }

  /**
   * Agrega un nuevo participante a la actividad, validando la capacidad maxima,
   * que la actividad no este cancelada ni finalizada,
   * y que el usuario no este previamente inscripto.
   *
   * @param usuario El usuario a inscribir.
   * @throws EstadoInvalidoException Si la actividad esta cancelada o finalizada.
   * @throws CapacidadMaximaException Si la actividad ya alcanzo el maximo de participantes.
   * @throws YaEsParticipanteException Si el usuario ya esta inscripto (incluye al organizador).
   */
  public void agregarParticipante(Usuario usuario)
  {
    if (this.estado == TipoEstadoActividad.CANCELADA || this.estado == TipoEstadoActividad.FINALIZADA)
      throw new EstadoInvalidoException("No se pueden sumar participantes a una actividad " + this.estado);

    if (this.participantes.contains(usuario))
      throw new YaEsParticipanteException("Ya sos participante de esta actividad");

    if (this.participantes.size() >= this.maximoParticipantes)
      throw new CapacidadMaximaException("La actividad ha alcanzado la capacidad maxima de participantes");

    this.participantes.add(usuario);

    if (this.estado == TipoEstadoActividad.PROPUESTA && this.participantes.size() >= this.minimoParticipantes)
      this.estado = TipoEstadoActividad.CONFIRMADA;
  }

  /**
   * Da de baja a un participante de la actividad. El organizador no puede ser removido
   * y no se permiten bajas sobre actividades canceladas o finalizadas.
   *
   * @param usuario El usuario que desea bajarse.
   * @throws EstadoInvalidoException Si la actividad esta cancelada o finalizada.
   * @throws AccesoDenegadoException Si el usuario a remover es el organizador.
   * @throws NoParticipanteException Si el usuario no esta inscripto en la actividad.
   */
  public void removerParticipante(Usuario usuario)
  {
    if (this.estado == TipoEstadoActividad.CANCELADA || this.estado == TipoEstadoActividad.FINALIZADA)
      throw new EstadoInvalidoException("No se pueden bajar participantes de una actividad " + this.estado);

    if (this.organizador != null && this.organizador.equals(usuario))
      throw new AccesoDenegadoException("El organizador no puede bajarse de la actividad");

    if (!this.participantes.contains(usuario))
      throw new NoParticipanteException("No sos participante de esta actividad");

    this.participantes.remove(usuario);

    if (this.estado == TipoEstadoActividad.CONFIRMADA && this.participantes.size() < this.minimoParticipantes)
      this.estado = TipoEstadoActividad.PROPUESTA;
  }

  /**
   * Reprograma la actividad a una nueva fecha, guardando un registro del cambio
   * y actualizando el estado a REPROGRAMADA.
   *
   * @param date La nueva fecha de realizacion.
   */
  public void reprogramar(LocalDateTime date)
  {
    CambioFecha cambio = new CambioFecha(LocalDateTime.now(), this.fechaRealizacion, date);
    this.cambiosFecha.add(cambio);
    this.fechaRealizacion = date;

    if (this.estado != null)
      this.cambiarEstado(TipoEstadoActividad.REPROGRAMADA);

    this.recordatorioEnviado = false;
  }

  /**
   * Cambia el estado actual de la actividad validando las transiciones permitidas.
   *
   * @param nuevoEstado El estado al cual se desea pasar.
   * @throws EstadoInvalidoException Si la transicion desde el estado actual no es valida.
   */
  public void cambiarEstado(TipoEstadoActividad nuevoEstado)
  {
    if (this.estado == null)
      this.estado = nuevoEstado;
    else
      Estados.getEstado(this.estado).cambiarEstado(this, nuevoEstado);
  }

  public void actualizarReglasClima(Double maxProbabilidadLluvia, Double minTemperatura, Double maxTemperatura, Double maxViento)
  {
    if (this.reglasClima == null)
      this.reglasClima = new ReglasClima();

    this.reglasClima.actualizar(maxProbabilidadLluvia, minTemperatura, maxTemperatura, maxViento);
  }

  public void reemplazarReglasClima(Double maxProbabilidadLluvia, Double minTemperatura, Double maxTemperatura, Double maxViento)
  {
    if (this.reglasClima == null)
      this.reglasClima = new ReglasClima();

    this.reglasClima.sobrescribir(maxProbabilidadLluvia, minTemperatura, maxTemperatura, maxViento);
  }

  public void actualizarHorasAnticipacion(Integer horas)
  {
    if (horas != null)
      this.horasAnticipacion = horas;
  }

  public void actualizarRangoReprogramacion(Integer dias, Integer horaInicio, Integer horaFinal)
  {
    if (this.rangoReprogramacion == null)
      this.rangoReprogramacion = new RangoReprogramacion();

    this.rangoReprogramacion.actualizar(dias, horaInicio, horaFinal);
  }
}
