/*
 * Provedor dos dados experimentais do painel.
 * Reúne os ensaios registrados em ensaios.js com os importados no navegador
 * e mantém a mesma API usada pelo dashboard e pela comparação.
 * Não há comunicação com Firebase ou ESP8266 nesta versão.
 */
(function (PHortA) {
  'use strict';

  var config = PHortA.config;
  var armazenamento = PHortA.importStorage;
  var ativoSalvo = armazenamento.carregarAtivo();

  if (ativoSalvo) {
    config.ensaioAtivoId = ativoSalvo;
  }

  function listarEnsaios() {
    var lista = (PHortA.ensaios || []).slice();
    var importados = armazenamento.carregar();

    importados.forEach(function (importado) {
      var indice = -1;
      var i;

      for (i = 0; i < lista.length; i += 1) {
        if (lista[i].id === importado.id) {
          indice = i;
          break;
        }
      }

      if (indice >= 0) {
        lista[indice] = importado;
      } else {
        lista.push(importado);
      }
    });

    return lista;
  }

  function obterEnsaioPorId(id) {
    var ensaios = listarEnsaios();
    var i;

    for (i = 0; i < ensaios.length; i += 1) {
      if (ensaios[i].id === id) {
        return ensaios[i];
      }
    }

    return null;
  }

  function obterEnsaio() {
    return obterEnsaioPorId(config.ensaioAtivoId) ||
      (listarEnsaios().length > 0 ? listarEnsaios()[0] : null);
  }

  function definirAtivo(id) {
    if (!obterEnsaioPorId(id)) {
      return false;
    }

    config.ensaioAtivoId = id;
    armazenamento.salvarAtivo(id);
    return true;
  }

  /* Remove apenas ensaios salvos localmente. Os ensaios nativos de ensaios.js
   * permanecem intactos, preservando a base experimental original. */
  function excluir(id) {
    var importados = armazenamento.carregar();
    var encontrado = null;
    var ativoAnterior = config.ensaioAtivoId;
    var i;

    for (i = 0; i < importados.length && !encontrado; i += 1) {
      if (importados[i].id === id) {
        encontrado = importados[i];
      }
    }

    if (!encontrado || !armazenamento.remover(id)) {
      return false;
    }

    if (ativoAnterior === id) {
      var restantes = listarEnsaios();

      if (restantes.length > 0) {
        config.ensaioAtivoId = restantes[0].id;
        armazenamento.salvarAtivo(config.ensaioAtivoId);
      } else {
        config.ensaioAtivoId = '';
        armazenamento.limparAtivo();
      }
    }

    return {
      ensaio: encontrado,
      ativoAnterior: ativoAnterior
    };
  }

  function ehNumero(valor) {
    return typeof valor === 'number' && isFinite(valor);
  }

  function obterLeituras() {
    var ensaio = obterEnsaio();

    if (!ensaio || !Array.isArray(ensaio.medicoes) || !Array.isArray(ensaio.sensores)) {
      return [];
    }

    return ensaio.sensores.map(function (sensor) {
      var ultima = null;
      var total = 0;
      var i;

      for (i = 0; i < ensaio.medicoes.length; i += 1) {
        var medicao = ensaio.medicoes[i];

        if (ehNumero(medicao.valores && medicao.valores[sensor.id])) {
          total += 1;
          ultima = medicao;
        }
      }

      if (!ultima) {
        return null;
      }

      return {
        id: sensor.id,
        nome: sensor.nomeCompleto || sensor.nome,
        valor: ultima.valores[sensor.id],
        data: ultima.data,
        horario: ultima.horario,
        totalMedicoes: total
      };
    }).filter(function (leitura) {
      return leitura !== null;
    });
  }

  function obterHistorico() {
    var ensaio = obterEnsaio();
    return ensaio && Array.isArray(ensaio.medicoes) ? ensaio.medicoes : [];
  }

  PHortA.sensorService = {
    listarEnsaios: listarEnsaios,
    obterEnsaioPorId: obterEnsaioPorId,
    obterEnsaio: obterEnsaio,
    definirAtivo: definirAtivo,
    excluir: excluir,
    obterLeituras: obterLeituras,
    obterHistorico: obterHistorico
  };
})(window.PHortA);
