/*
 * Armazenamento local dos ensaios vindos de importação CSV.
 *
 * Os dados ficam no localStorage do navegador, no mesmo formato usado pelos
 * ensaios registrados em ensaios.js. Assim, serviços, gráficos, tabelas e
 * indicadores continuam lendo a mesma estrutura. Esta camada é o ponto de
 * troca caso o projeto passe a usar IndexedDB ou Firebase no futuro.
 */
(function (PHortA) {
  'use strict';

  var CHAVE_IMPORTADOS = 'phorta:importacoes:v1';
  var CHAVE_ATIVO = 'phorta:ensaio-ativo';

  function armazenamento() {
    try {
      return window.localStorage;
    } catch (erro) {
      return null;
    }
  }

  function disponivel() {
    return armazenamento() !== null;
  }

  function carregar() {
    var local = armazenamento();
    var texto;
    var dados;

    if (!local) {
      return [];
    }

    try {
      texto = local.getItem(CHAVE_IMPORTADOS);

      if (!texto) {
        return [];
      }

      dados = JSON.parse(texto);

      if (!Array.isArray(dados)) {
        return [];
      }

      return dados.filter(function (ensaio) {
        return ensaio && typeof ensaio === 'object' &&
          typeof ensaio.id === 'string' && Array.isArray(ensaio.medicoes);
      });
    } catch (erro) {
      /* JSON corrompido ou armazenamento bloqueado não derruba o painel. */
      return [];
    }
  }

  function salvar(ensaios) {
    var local = armazenamento();

    if (!local || !Array.isArray(ensaios)) {
      return false;
    }

    try {
      local.setItem(CHAVE_IMPORTADOS, JSON.stringify(ensaios));
      return true;
    } catch (erro) {
      /* Cota excedida ou modo privado: nada é alterado no armazenamento. */
      return false;
    }
  }

  function adicionar(ensaio) {
    var ensaios = carregar();
    var indice = -1;
    var i;

    if (!ensaio || typeof ensaio.id !== 'string') {
      return false;
    }

    for (i = 0; i < ensaios.length; i += 1) {
      if (ensaios[i].id === ensaio.id) {
        indice = i;
        break;
      }
    }

    if (indice >= 0) {
      ensaios[indice] = ensaio;
    } else {
      ensaios.push(ensaio);
    }

    return salvar(ensaios);
  }

  function remover(id) {
    return salvar(carregar().filter(function (ensaio) {
      return ensaio.id !== id;
    }));
  }

  function carregarAtivo() {
    var local = armazenamento();

    if (!local) {
      return null;
    }

    try {
      return local.getItem(CHAVE_ATIVO);
    } catch (erro) {
      return null;
    }
  }

  function salvarAtivo(id) {
    var local = armazenamento();

    if (!local) {
      return false;
    }

    try {
      local.setItem(CHAVE_ATIVO, String(id));
      return true;
    } catch (erro) {
      return false;
    }
  }

  function limparAtivo() {
    var local = armazenamento();

    if (!local) {
      return false;
    }

    try {
      local.removeItem(CHAVE_ATIVO);
      return true;
    } catch (erro) {
      return false;
    }
  }

  PHortA.importStorage = {
    CHAVE_IMPORTADOS: CHAVE_IMPORTADOS,
    disponivel: disponivel,
    carregar: carregar,
    salvar: salvar,
    adicionar: adicionar,
    remover: remover,
    carregarAtivo: carregarAtivo,
    salvarAtivo: salvarAtivo,
    limparAtivo: limparAtivo
  };
})(window.PHortA);
