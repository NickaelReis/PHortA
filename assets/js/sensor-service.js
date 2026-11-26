/*
 * Provedor de dados simulados dos sensores.
 * Substituir por uma integração real em versões futuras.
 */
(function (PHortA) {
  'use strict';

  var config = PHortA.config;

  function obterLeituras() {
    return config.sensores.map(function (sensor) {
      return {
        id: sensor.id,
        nome: sensor.nome,
        umidade: sensor.umidadeInicial,
        atualizadoEm: new Date(Date.now() - sensor.minutosAtras * 60000)
      };
    });
  }

  function obterHistorico() {
    var agora = Date.now();

    return config.historico.valoresSimulados.map(function (valor, indice) {
      var pontosRestantes = config.historico.pontos - 1 - indice;
      var minutosAtras = pontosRestantes * config.historico.intervaloMinutos;

      return {
        valor: valor,
        momento: new Date(agora - minutosAtras * 60000)
      };
    });
  }

  PHortA.sensorService = {
    obterLeituras: obterLeituras,
    obterHistorico: obterHistorico
  };
})(window.PHortA);
