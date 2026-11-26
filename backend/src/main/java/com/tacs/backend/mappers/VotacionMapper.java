package com.tacs.backend.mappers;

import com.tacs.backend.domain.actividad.Actividad;
import com.tacs.backend.domain.clima.Clima;
import com.tacs.backend.domain.clima.ReglasClima;
import com.tacs.backend.domain.votacion.Alternativa;
import com.tacs.backend.domain.votacion.Votacion;
import com.tacs.backend.domain.votacion.Voto;
import com.tacs.backend.dtos.clima.ClimaDto;
import com.tacs.backend.dtos.votacion.AlternativaDto;
import com.tacs.backend.dtos.votacion.VotacionDto;
import org.springframework.stereotype.Component;

import java.util.stream.Collectors;

@Component
public class VotacionMapper
{
  private final ActividadesMapper actividadesMapper;

  public VotacionMapper(ActividadesMapper actividadesMapper)
  {
    this.actividadesMapper = actividadesMapper;
  }

  public VotacionDto votacionToVotacionDto(Votacion votacion)
  {
    return votacionToVotacionDto(votacion, null);
  }

  public VotacionDto votacionToVotacionDto(Votacion votacion, String usuarioId)
  {
    Alternativa ganadora = votacion.getAlternativaGanadora();
    Integer alternativaVotada = obtenerAlternativaVotadaPorUsuario(votacion, usuarioId);

    return new VotacionDto(
        votacion.getId(),
        votacion.getFechaApertura(),
        votacion.getFechaLimite(),
        votacion.getFechaCierre(),
        actividadesMapper.actividadToActividadResumenDto(votacion.getActividad()),
        votacion.getAlternativas().stream()
            .map(alternativa -> alternativaToAlternativaDto(alternativa, votacion))
            .collect(Collectors.toList()),
        votacion.getQuorumMinimo(),
        votacion.isAbierta(),
        ganadora == null ? null : alternativaToAlternativaDto(ganadora, votacion),
        alternativaVotada
    );
  }

  private Integer obtenerAlternativaVotadaPorUsuario(Votacion votacion, String usuarioId)
  {
    if (usuarioId == null || votacion.getVotos() == null)
      return null;

    return votacion.getVotos().stream()
        .filter(voto -> voto.getUsuario() != null
            && usuarioId.equals(voto.getUsuario().getId())
            && voto.getAlternativa() != null)
        .map(Voto::getAlternativa)
        .map(Alternativa::getNumeroAlternativa)
        .findFirst()
        .orElse(null);
  }

  // Ahora recibe la Votacion para poder contar los votos de esta alternativa puntual
  public AlternativaDto alternativaToAlternativaDto(Alternativa alternativa, Votacion votacion)
  {
    return new AlternativaDto(
        alternativa.getId(),
        alternativa.getFecha(),
        climaToClimaDto(alternativa.getClima()),
        alternativa.getNumeroAlternativa(),
        votacion.cantidadVotos(alternativa),
        cumpleReglasClima(votacion.getActividad(), alternativa)
    );
  }

  public ClimaDto climaToClimaDto(Clima clima)
  {
    if (clima == null) return null;
    return new ClimaDto(clima.getProbabilidadLluvia(), clima.getTemperatura(), clima.getViento());
  }

  /**
   * null si la actividad no tiene ReglasClima definidas (no aplica); true/false
   * segun si el pronostico de la alternativa las cumple, en caso contrario.
   * No bloquea la creacion de alternativas manuales con mal pronostico, solo
   * informa: ver discusion en la sesion sobre por que no se valida esto.
   */
  private Boolean cumpleReglasClima(Actividad actividad, Alternativa alternativa)
  {
    ReglasClima reglas = actividad.getReglasClima();
    if (reglas == null || alternativa.getClima() == null) return null;
    return reglas.esFavorable(alternativa.getClima());
  }
}
