package com.tacs.backend.config;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.mock.http.client.MockClientHttpResponse;
import org.springframework.web.client.RestClient;

import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.atomic.AtomicReference;

import static org.assertj.core.api.Assertions.assertThat;

class LegacyClimaConfigTest
{
  private final LegacyClimaConfig config = new LegacyClimaConfig();

  @Test
  @DisplayName("normalizarBaseUrl: conserva URLs que ya tienen esquema http")
  void normalizarBaseUrl_urlConEsquemaHttp_laConservaIntacta()
  {
    String resultado = LegacyClimaConfig.normalizarBaseUrl("http://clima-legacy:9978");

    assertThat(resultado).isEqualTo("http://clima-legacy:9978");
  }

  @Test
  @DisplayName("normalizarBaseUrl: conserva URLs que ya tienen esquema https")
  void normalizarBaseUrl_urlConEsquemaHttps_laConservaIntacta()
  {
    String resultado = LegacyClimaConfig.normalizarBaseUrl("https://clima-legacy.internal:9978");

    assertThat(resultado).isEqualTo("https://clima-legacy.internal:9978");
  }

  @Test
  @DisplayName("normalizarBaseUrl: antepone http:// cuando recibe host:port sin esquema (fromService.hostport en Render)")
  void normalizarBaseUrl_hostPortSinEsquema_anteponeHttp()
  {
    String resultado = LegacyClimaConfig.normalizarBaseUrl("tacs-clima-legacy:9978");

    assertThat(resultado).isEqualTo("http://tacs-clima-legacy:9978");
  }

  @Test
  @DisplayName("normalizarBaseUrl: recorta espacios alrededor antes de normalizar")
  void normalizarBaseUrl_conEspaciosAlrededor_recortaYNormaliza()
  {
    assertThat(LegacyClimaConfig.normalizarBaseUrl("  tacs-clima-legacy:9978  "))
        .isEqualTo("http://tacs-clima-legacy:9978");
    assertThat(LegacyClimaConfig.normalizarBaseUrl("  http://clima-legacy:9978  "))
        .isEqualTo("http://clima-legacy:9978");
  }

  @Test
  @DisplayName("normalizarBaseUrl: ante valores nulos o vacios recurre a la URL local por defecto")
  void normalizarBaseUrl_nuloOEnBlanco_devuelveUrlPorDefecto()
  {
    assertThat(LegacyClimaConfig.normalizarBaseUrl(null)).isEqualTo("http://localhost:9977");
    assertThat(LegacyClimaConfig.normalizarBaseUrl("")).isEqualTo("http://localhost:9977");
    assertThat(LegacyClimaConfig.normalizarBaseUrl("   ")).isEqualTo("http://localhost:9977");
  }

  @Test
  @DisplayName("legacyClimaRestClient: construye RestClient funcional al recibir host:port sin esquema")
  void legacyClimaRestClient_hostPortSinEsquema_construyeClienteConBaseUrlHttp()
  {
    AtomicReference<URI> uriInvocada = new AtomicReference<>();
    RestClient.Builder builder = RestClient.builder()
        .requestInterceptor((request, body, execution) ->
        {
          uriInvocada.set(request.getURI());
          return new MockClientHttpResponse(
              "ok".getBytes(StandardCharsets.UTF_8),
              HttpStatus.OK);
        });

    RestClient cliente = config.legacyClimaRestClient(builder, "tacs-clima-legacy:9978", 250L, 350L);

    String respuesta = cliente.get()
        .uri("/healthz")
        .retrieve()
        .body(String.class);

    assertThat(cliente).isNotNull();
    assertThat(respuesta).isEqualTo("ok");
    assertThat(uriInvocada.get()).hasToString("http://tacs-clima-legacy:9978/healthz");
  }
}
