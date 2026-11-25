package com.tacs.backend.config;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.web.client.RestClient;

import java.time.Duration;
import java.util.Locale;

/**
 * Configura el {@link RestClient} dedicado al proveedor de clima legacy
 * (Humedad, Datos y Pronosticos S.A.), aplicando timeouts agresivos de
 * conexion y lectura para cortar colgados indefinidos del binario.
 */
@Configuration
public class LegacyClimaConfig
{
  private static final String URL_BASE_POR_DEFECTO = "http://localhost:9977";

  @Bean("legacyClimaRestClient")
  public RestClient legacyClimaRestClient(
      RestClient.Builder builder,
      @Value("${legacy.clima.base-url:http://localhost:9977}") String baseUrl,
      @Value("${legacy.clima.connect-timeout-ms:250}") long connectTimeoutMs,
      @Value("${legacy.clima.read-timeout-ms:350}") long readTimeoutMs)
  {
    SimpleClientHttpRequestFactory requestFactory = new SimpleClientHttpRequestFactory();
    requestFactory.setConnectTimeout(Duration.ofMillis(connectTimeoutMs));
    requestFactory.setReadTimeout(Duration.ofMillis(readTimeoutMs));

    return builder.clone()
        .baseUrl(normalizarBaseUrl(baseUrl))
        .requestFactory(requestFactory)
        .build();
  }

  /**
   * Normaliza {@code legacy.clima.base-url} para admitir valores {@code host:port}
   * sin esquema HTTP (como los inyectados por Render Private Services via
   * {@code fromService.hostport}).
   */
  static String normalizarBaseUrl(String baseUrl)
  {
    if (baseUrl == null || baseUrl.isBlank())
      return URL_BASE_POR_DEFECTO;

    String limpia = baseUrl.trim();
    String minusculas = limpia.toLowerCase(Locale.ROOT);
    if (minusculas.startsWith("http://") || minusculas.startsWith("https://"))
      return limpia;

    return "http://" + limpia;
  }
}
