package com.tacs.backend.dtos.actividades;

import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
public class UbicacionDto
{
  private String ciudad;

  @DecimalMin(value = "-90.0", message = "La latitud debe estar entre -90 y 90")
  @DecimalMax(value = "90.0", message = "La latitud debe estar entre -90 y 90")
  private Double latitud;

  @DecimalMin(value = "-180.0", message = "La longitud debe estar entre -180 y 180")
  @DecimalMax(value = "180.0", message = "La longitud debe estar entre -180 y 180")
  private Double longitud;

  @JsonIgnore
  @AssertTrue(message = "Debe enviar la ciudad o las coordenadas (latitud y longitud)")
  public boolean isUbicacionValida()
  {
    boolean tieneCiudad = ciudad != null && !ciudad.trim().isEmpty();
    boolean tieneCoordenadas = latitud != null && longitud != null;
    return tieneCiudad || tieneCoordenadas;
  }

  @JsonIgnore
  @AssertTrue(message = "Debe enviar latitud y longitud juntas")
  public boolean isCoordenadasCompletas()
  {
    return (latitud == null && longitud == null) || (latitud != null && longitud != null);
  }
}
