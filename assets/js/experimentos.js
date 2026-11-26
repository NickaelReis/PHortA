/*
 * Página de gestão de experimentos.
 * Apresenta os ensaios conhecidos (registrados no painel ou importados),
 * permite excluir com segurança apenas os ensaios salvos pelo usuário e
 * oferece o atalho para o formulário de importação. Reutiliza sensorService e
 * o armazenamento já existentes — nenhum dado é duplicado.
 */
(function (PHortA) {
  'use strict';

  var ultimaExclusao = null;
  var botaoDesfazer = null;

  function porId(id) {
    return document.getElementById(id);
  }

  function ehNumero(valor) {
    return typeof valor === 'number' && isFinite(valor);
  }

  function textoOu(valor, fallback) {
    return valor ? String(valor) : fallback;
  }

  function contarMedicoes(ensaio) {
    return (ensaio.medicoes || []).length;
  }

  function contarLeituras(ensaio) {
    var total = 0;

    (ensaio.medicoes || []).forEach(function (medicao) {
      (ensaio.sensores || []).forEach(function (sensor) {
        if (medicao.valores && ehNumero(medicao.valores[sensor.id])) {
          total += 1;
        }
      });
    });

    return total;
  }

  function descricaoDe(ensaio) {
    var partes = [];

    if (ensaio.descricao) {
      partes.push(ensaio.descricao);
    }

    if (ensaio.substrato) {
      partes.push('Condição: ' + ensaio.substrato);
    }

    if (ensaio.observacoes) {
      partes.push(ensaio.observacoes);
    }

    return partes.length > 0 ? partes.join(' · ') : 'Sem descrição registrada.';
  }

  function ehImportado(id) {
    return PHortA.importStorage.carregar().some(function (ensaio) {
      return ensaio.id === id;
    });
  }

  function linhaDetalhes(rotulo, valor) {
    var bloco = document.createElement('div');
    var termo = document.createElement('dt');
    var definicao = document.createElement('dd');

    termo.textContent = rotulo;
    definicao.textContent = valor;
    bloco.appendChild(termo);
    bloco.appendChild(definicao);
    return bloco;
  }

  function criarBotaoExcluir(ensaio) {
    var botao = document.createElement('button');
    var icone = document.createElement('span');
    var texto = document.createElement('span');
    var nome = textoOu(ensaio.nome, 'este experimento');

    botao.type = 'button';
    botao.className = 'botao-excluir';
    botao.setAttribute('aria-label', 'Excluir experimento ' + nome);

    icone.setAttribute('aria-hidden', 'true');
    icone.className = 'botao-excluir__icone';
    icone.textContent = '×';

    texto.textContent = 'Excluir';
    botao.appendChild(icone);
    botao.appendChild(texto);

    botao.addEventListener('click', function () {
      excluirExperimento(ensaio.id);
    });

    return botao;
  }

  function criarCartao(ensaio, ativo) {
    var artigo = document.createElement('article');
    var topo = document.createElement('div');
    var titulo = document.createElement('h3');
    var etiquetas = document.createElement('div');
    var origem = document.createElement('span');
    var detalhes = document.createElement('dl');
    var acoes = document.createElement('div');
    var acao = document.createElement('a');
    var importado = ehImportado(ensaio.id);

    artigo.className = 'card-experimento';
    topo.className = 'card-experimento__topo';
    titulo.textContent = textoOu(ensaio.nome, 'Experimento sem nome');

    etiquetas.className = 'card-experimento__etiquetas';
    origem.className = 'badge-experimento';
    origem.textContent = importado ? 'Importado' : 'Ensaio do painel';
    etiquetas.appendChild(origem);

    if (ativo) {
      var emExibicao = document.createElement('span');
      emExibicao.className = 'badge-experimento badge-experimento--ativo';
      emExibicao.textContent = 'Em exibição';
      etiquetas.appendChild(emExibicao);
      artigo.setAttribute('aria-current', 'true');
    }

    topo.appendChild(titulo);
    topo.appendChild(etiquetas);

    var descricao = document.createElement('p');
    descricao.className = 'card-experimento__descricao';
    descricao.textContent = descricaoDe(ensaio);

    detalhes.className = 'card-experimento__detalhes';
    detalhes.appendChild(linhaDetalhes('Registros',
      contarMedicoes(ensaio) + ' medições · ' + contarLeituras(ensaio) + ' leituras'));
    detalhes.appendChild(linhaDetalhes('Sensores',
      (ensaio.sensores || []).length > 0
        ? ensaio.sensores.map(function (sensor) { return sensor.nome; }).join(', ')
        : '—'));
    detalhes.appendChild(linhaDetalhes('Intervalo',
      ensaio.periodo && ensaio.periodo.inicio && ensaio.periodo.fim
        ? ensaio.periodo.inicio + ' a ' + ensaio.periodo.fim
        : '—'));

    acoes.className = 'card-experimento__acoes';

    acao.className = 'link-importacao card-experimento__acao';
    acao.href = 'index.html';
    acao.textContent = ativo ? 'Ver no painel (em exibição)' : 'Ver no painel';
    acao.addEventListener('click', function () {
      PHortA.sensorService.definirAtivo(ensaio.id);
    });
    acoes.appendChild(acao);

    if (importado) {
      acoes.appendChild(criarBotaoExcluir(ensaio));
    } else {
      var protegido = document.createElement('span');
      protegido.className = 'card-experimento__nota';
      protegido.textContent = 'Ensaio original preservado';
      acoes.appendChild(protegido);
    }

    artigo.appendChild(topo);
    artigo.appendChild(descricao);
    artigo.appendChild(detalhes);
    artigo.appendChild(acoes);
    return artigo;
  }

  function renderizar() {
    var lista = porId('lista-experimentos');
    var vazio = porId('experimentos-vazio');

    if (!lista) {
      return;
    }

    var ensaios = PHortA.sensorService.listarEnsaios();
    var ativo = PHortA.sensorService.obterEnsaio();

    lista.innerHTML = '';
    ensaios.forEach(function (ensaio) {
      lista.appendChild(criarCartao(ensaio, !!ativo && ensaio.id === ativo.id));
    });

    if (vazio) {
      vazio.hidden = ensaios.length > 0;
    }
  }

  function mensagem(texto, tipo, comDesfazer) {
    var alvo = porId('experimentos-feedback');

    if (!alvo) {
      return;
    }

    botaoDesfazer = null;
    alvo.innerHTML = '';
    alvo.className = 'experimentos-feedback' + (tipo === 'erro' ? ' experimentos-feedback--erro' : '');
    alvo.textContent = texto;
    alvo.hidden = !texto;

    if (texto && comDesfazer && ultimaExclusao) {
      botaoDesfazer = document.createElement('button');
      botaoDesfazer.type = 'button';
      botaoDesfazer.className = 'botao-secundario';
      botaoDesfazer.textContent = 'Desfazer exclusão';
      botaoDesfazer.addEventListener('click', desfazerExclusao);
      alvo.appendChild(botaoDesfazer);
    }
  }

  function confirmarExclusao(ensaio) {
    var nome = textoOu(ensaio.nome, 'este experimento');
    var detalhes = contarMedicoes(ensaio) + ' medição(ões) e ' +
      contarLeituras(ensaio) + ' leitura(s) associadas';

    if (typeof window.confirm !== 'function') {
      return false;
    }

    return window.confirm(
      'Excluir o experimento "' + nome + '"?\n\n' +
      'Ele possui ' + detalhes + '. As medições vinculadas a ele também serão ' +
      'removidas deste navegador. Nenhum outro experimento será afetado.\n\n' +
      'Você poderá desfazer esta exclusão enquanto esta página estiver aberta.'
    );
  }

  function atualizarPaginas() {
    if (PHortA.app && typeof PHortA.app.atualizar === 'function') {
      PHortA.app.atualizar();
    }
  }

  function excluirExperimento(id) {
    var ensaio = PHortA.sensorService.obterEnsaioPorId(id);
    var removido;
    var nome;

    if (!ensaio || !ehImportado(id)) {
      mensagem('Este experimento faz parte dos dados originais do painel e não pode ser excluído.', 'erro');
      return false;
    }

    if (!confirmarExclusao(ensaio)) {
      return false;
    }

    removido = PHortA.sensorService.excluir(id);

    if (!removido) {
      mensagem('Não foi possível excluir o experimento. Os demais dados foram mantidos.', 'erro');
      return false;
    }

    nome = textoOu(removido.ensaio.nome, 'experimento');
    ultimaExclusao = removido;
    atualizarPaginas();
    mensagem('Experimento "' + nome + '" excluído. As medições vinculadas também foram removidas.', 'sucesso', true);

    var alvo = porId('experimentos-feedback');
    if (alvo && typeof alvo.focus === 'function') {
      alvo.focus();
    }

    return true;
  }

  function desfazerExclusao() {
    if (!ultimaExclusao) {
      return false;
    }

    if (!PHortA.importStorage.adicionar(ultimaExclusao.ensaio)) {
      mensagem('Não foi possível desfazer a exclusão. Tente novamente.', 'erro');
      return false;
    }

    if (ultimaExclusao.ativoAnterior) {
      PHortA.sensorService.definirAtivo(ultimaExclusao.ativoAnterior);
    }

    var nome = textoOu(ultimaExclusao.ensaio.nome, 'experimento');
    ultimaExclusao = null;
    atualizarPaginas();
    mensagem('Exclusão desfeita. O experimento "' + nome + '" voltou à lista.', 'sucesso');
    return true;
  }

  function reduzMovimento() {
    var raiz = document.documentElement;
    var preferencia = window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    return !!(raiz && raiz.getAttribute('data-animacoes') === 'reduzidas') || !!preferencia;
  }

  function irParaImportacao(evento) {
    var alvo = porId('importacao');
    var suave;
    var topo;

    if (evento && typeof evento.preventDefault === 'function') {
      evento.preventDefault();
    }

    if (!alvo) {
      return;
    }

    suave = !reduzMovimento();

    if (typeof alvo.scrollIntoView === 'function') {
      alvo.scrollIntoView({ behavior: suave ? 'smooth' : 'auto', block: 'start' });
    } else if (typeof window.scrollTo === 'function') {
      topo = alvo.getBoundingClientRect
        ? alvo.getBoundingClientRect().top + (window.pageYOffset || 0)
        : 0;

      if (suave) {
        window.scrollTo({ top: topo, behavior: 'smooth' });
      } else {
        window.scrollTo(0, topo);
      }
    }

    try {
      alvo.focus({ preventScroll: true });
    } catch (erro) {
      alvo.focus();
    }
  }

  function configurarEventos() {
    ['importar-csv', 'importar-csv-vazio'].forEach(function (id) {
      var botao = porId(id);

      if (botao) {
        botao.addEventListener('click', irParaImportacao);
      }
    });
  }

  function iniciar() {
    renderizar();
    configurarEventos();
  }

  PHortA.experimentos = {
    iniciar: iniciar,
    renderizar: renderizar,
    irParaImportacao: irParaImportacao,
    excluir: excluirExperimento,
    desfazer: desfazerExclusao
  };
})(window.PHortA);
