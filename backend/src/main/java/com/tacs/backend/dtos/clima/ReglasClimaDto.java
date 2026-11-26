package com.tacs.backend.dtos.clima;

import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;

public record ReglasClimaDto(
    @DecimalMin(value = "0.0", message = "La probabilidad máxima de lluvia debe estar entre 0 y 100")
    @DecimalMax(value = "100.0", message = "La probabilidad máxima de lluvia debe estar entre 0 y 100")
    Double maxProbabilidadLluvia,

    @DecimalMin(value = "-30.0", message = "La temperatura mínima debe estar entre -30°C y 60°C")
    @DecimalMax(value = "60.0", message = "La temperatura mínima debe estar entre -30°C y 60°C")
    Double minTemperatura,

    @DecimalMin(value = "-30.0", message = "La temperatura máxima debe estar entre -30°C y 60°C")
    @DecimalMax(value = "60.0", message = "La temperatura máxima debe estar entre -30°C y 60°C")
    Double maxTemperatura,

    @DecimalMin(value = "0.0", message = "El viento máximo debe estar entre 0 y 150 km/h")
    @DecimalMax(value = "150.0", message = "El viento máximo debe estar entre 0 y 150 km/h")
    Double maxViento
)
{
  @JsonIgnore
  @AssertTrue(message = "La temperatura máxima no puede ser menor a la temperatura mínima")
  public boolean isRangoTemperaturaValido()
  {
    return minTemperatura == null || maxTemperatura == null || minTemperatura <= maxTemperatura;
  }
}
