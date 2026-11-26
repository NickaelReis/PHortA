/*
 * Interface de importação local de CSV.
 * O fluxo é simples: escolher arquivo, conferir o que o PHortA encontrou e
 * confirmar. A leitura/validação fica em csv-import.js e a persistência em
 * import-storage.js — nenhum dado é duplicado ou enviado a servidores.
 */
(function (PHortA) {
  'use strict';

  var CAMPOS_MAPEAMENTO = [
    { chave: 'data', id: 'mapa-data' },
    { chave: 'horario', id: 'mapa-horario' },
    { chave: 'sensor', id: 'mapa-sensor' },
    { chave: 'valor', id: 'mapa-valor' },
    { chave: 'experimento', id: 'mapa-experimento' }
  ];

  var resultadoAtual = null;
  var destinoAtualId = null;
  var duplicidadesDestino = 0;
  var concluido = false;
  var textoAtual = '';
  var nomeArquivoAtual = '';
  var codificacaoAtual = 'UTF-8';
  var mapeamentoManual = null;

  function porId(id) {
    return document.getElementById(id);
  }

  function mostrar(id, visivel) {
    var elemento = porId(id);

    if (elemento) {
      elemento.hidden = !visivel;
    }
  }

  function servico() {
    return PHortA.sensorService;
  }

  function csv() {
    return PHortA.importacaoCsv;
  }

  function armazenamento() {
    return PHortA.importStorage;
  }

  function limitePreview() {
    return (PHortA.config.importacao && PHortA.config.importacao.limitePreview) || 100;
  }

  function limiteBytes() {
    return (PHortA.config.importacao && PHortA.config.importacao.limiteBytes) ||
      5 * 1024 * 1024;
  }

  function contagem(numero, singular, plural) {
    return numero + ' ' + (numero === 1 ? singular : plural);
  }

  function mensagem(texto, tipo) {
    var alvo = porId(tipo === 'erro' ? 'importacao-erros' : 'importacao-feedback');

    if (!alvo) {
      return;
    }

    alvo.textContent = texto;
    alvo.hidden = !texto;
  }

  function itemLista(texto, classe) {
    var item = document.createElement('li');

    item.textContent = texto;

    if (classe) {
      item.className = classe;
    }

    return item;
  }

  function campoLista(rotulo, valor) {
    var bloco = document.createElement('div');
    var termo = document.createElement('dt');
    var definicao = document.createElement('dd');

    termo.textContent = rotulo;
    definicao.textContent = valor;
    bloco.appendChild(termo);
    bloco.appendChild(definicao);
    return bloco;
  }

  function destinoSelecionado() {
    var existente = porId('destino-existente').checked;
    var id = porId('importacao-existente').value;

    if (existente) {
      return {
        existente: servico().obterEnsaioPorId(id),
        nome: existente ? (servico().obterEnsaioPorId(id) || {}).nome || '' : ''
      };
    }

    return {
      existente: null,
      nome: porId('importacao-novo-nome').value.trim()
    };
  }

  function validosFinais() {
    if (!resultadoAtual) {
      return 0;
    }

    return Math.max(0, resultadoAtual.validos - duplicidadesDestino);
  }

  function renderizarContadores() {
    var container = porId('importacao-contadores');

    container.innerHTML = '';
    container.appendChild(campoLista('Linhas lidas', contagem(resultadoAtual.totalLinhas, 'linha', 'linhas')));
    container.appendChild(campoLista('Registros válidos', contagem(resultadoAtual.validos, 'registro', 'registros')));
    container.appendChild(campoLista('Para revisar', contagem(resultadoAtual.invalidos, 'registro', 'registros')));
    container.appendChild(campoLista('Duplicidades no arquivo', contagem(resultadoAtual.duplicados, 'registro', 'registros')));
    container.appendChild(campoLista('Duplicidades no destino', contagem(duplicidadesDestino, 'registro', 'registros')));
  }

  function renderizarAvisos() {
    var lista = porId('importacao-avisos');

    lista.innerHTML = '';
    resultadoAtual.avisos.forEach(function (texto) {
      lista.appendChild(itemLista(texto, 'importacao__aviso'));
    });

    if (lista.childNodes.length === 0) {
      lista.appendChild(itemLista('Nada a destacar sobre a organização do arquivo.', 'importacao__aviso'));
    }
  }

  function celula(texto, rotulo) {
    var td = document.createElement('td');

    td.setAttribute('data-label', rotulo);
    td.textContent = texto === undefined || texto === null || texto === '' ? '—' : String(texto);
    return td;
  }

  function situacao(registro) {
    var td = document.createElement('td');
    var badge = document.createElement('span');
    var classe = 'situacao-valido';
    var rotulo = 'Válido';

    if (registro.estado === 'invalido') {
      classe = 'situacao-invalido';
      rotulo = 'Precisa de revisão';
    } else if (registro.estado === 'duplicado') {
      classe = 'situacao-duplicado';
      rotulo = 'Duplicado';
    }

    td.setAttribute('data-label', 'Situação');
    badge.className = 'badge-importacao ' + classe;
    badge.textContent = rotulo;
    td.appendChild(badge);
    return td;
  }

  function renderizarPreview() {
    var corpo = porId('corpo-tabela-importacao');
    var regs = resultadoAtual.registros;
    var limite = Math.min(regs.length, limitePreview());
    var i;

    corpo.innerHTML = '';

    for (i = 0; i < limite; i += 1) {
      var registro = regs[i];
      var linha = document.createElement('tr');
      var motivos = registro.motivos.length > 0 ? registro.motivos.join(' ') : '—';

      linha.appendChild(celula(registro.linha, 'Linha'));
      linha.appendChild(celula(registro.data, 'Data'));
      linha.appendChild(celula(registro.horario, 'Horário'));
      linha.appendChild(celula(registro.experimento, 'Experimento'));
      linha.appendChild(celula(registro.sensor, 'Sensor'));
      linha.appendChild(celula(registro.valorOriginal, 'Valor bruto'));
      linha.appendChild(situacao(registro));
      linha.appendChild(celula(motivos, 'Motivo'));
      corpo.appendChild(linha);
    }

    porId('importacao-preview-nota').textContent = regs.length > limite
      ? 'Mostrando as primeiras ' + limite + ' linhas de ' + regs.length +
        '. As demais também entram na importação.'
      : 'Todas as linhas lidas estão mostradas acima.';
  }

  function listaSimples(titulo, itens, classe) {
    var bloco = document.createElement('div');
    var paragrafo = document.createElement('p');
    var lista = document.createElement('ul');

    paragrafo.className = 'importacao__visao-titulo';
    paragrafo.textContent = titulo;
    lista.className = 'importacao__visao-lista';

    itens.forEach(function (texto) {
      lista.appendChild(itemLista(texto, classe));
    });

    bloco.appendChild(paragrafo);
    bloco.appendChild(lista);
    return bloco;
  }

  function renderizarVisao() {
    var container = porId('importacao-visao');
    var problemas = resultadoAtual.errosCriticos.slice();
    var vistos = {};
    var exemplos;

    if (!container) {
      return;
    }

    container.innerHTML = '';

    var resumo = document.createElement('p');
    resumo.className = 'importacao__visao-resumo';
    resumo.textContent = 'Encontramos ' +
      contagem(resultadoAtual.validos, 'registro válido', 'registros válidos') +
      (resultadoAtual.invalidos > 0
        ? ' e ' + contagem(resultadoAtual.invalidos,
          'registro que precisa ser revisado', 'registros que precisam ser revisados') + '.'
        : '.');
    container.appendChild(resumo);

    var dados = document.createElement('dl');
    dados.className = 'importacao__contadores importacao__visao-dados';
    dados.appendChild(campoLista('Arquivo', resultadoAtual.nomeArquivo));
    dados.appendChild(campoLista('Experimento sugerido',
      resultadoAtual.sugestaoExperimento || 'Não informado no arquivo'));
    dados.appendChild(campoLista('Sensores',
      resultadoAtual.sensores.length > 0 ? resultadoAtual.sensores.join(', ') : 'Não identificados'));
    dados.appendChild(campoLista('Período', resultadoAtual.intervalo
      ? resultadoAtual.intervalo.inicio + ' a ' + resultadoAtual.intervalo.fim : 'Não identificado'));
    dados.appendChild(campoLista('Duplicidades ignoradas',
      contagem(resultadoAtual.duplicados, 'registro', 'registros')));
    container.appendChild(dados);

    exemplos = resultadoAtual.registros.filter(function (registro) {
      return registro.estado === 'valido';
    }).slice(0, 3);

    if (exemplos.length > 0) {
      container.appendChild(listaSimples('Exemplos do que encontramos:', exemplos.map(function (registro) {
        var partes = [registro.data, registro.horario, registro.sensor,
          registro.valorOriginal].filter(function (valor) { return !!valor; });

        if (registro.experimento) {
          partes.push(registro.experimento);
        }

        return partes.join(' · ');
      }), 'importacao__exemplo'));
    }

    resultadoAtual.registros.forEach(function (registro) {
      registro.motivos.forEach(function (motivo) {
        if (!vistos[motivo]) {
          vistos[motivo] = true;
          problemas.push(motivo);
        }
      });
    });

    if (problemas.length === 0) {
      problemas.push('Nenhum problema encontrado nos registros.');
    }

    container.appendChild(listaSimples('Problemas encontrados:', problemas, 'importacao__problema'));

    if (resultadoAtual.avisos.length > 0) {
      container.appendChild(listaSimples('Observações:', resultadoAtual.avisos, 'importacao__aviso-item'));
    }
  }

  function renderizarResumo() {
    var destino = destinoSelecionado();
    var container = porId('importacao-resumo');
    var duplicidades = resultadoAtual.duplicados + duplicidadesDestino;
    var ignorados = resultadoAtual.invalidos + duplicidades;
    var conflitos;

    container.innerHTML = '';
    container.appendChild(campoLista('Arquivo', resultadoAtual.nomeArquivo));
    container.appendChild(campoLista('Destino', destino.nome || 'Não escolhido'));
    container.appendChild(campoLista('Medições que serão importadas',
      contagem(validosFinais(), 'medição', 'medições')));
    container.appendChild(campoLista('Sensores',
      resultadoAtual.sensores.length > 0 ? resultadoAtual.sensores.join(', ') : '—'));
    container.appendChild(campoLista('Período', resultadoAtual.intervalo
      ? resultadoAtual.intervalo.inicio + ' a ' + resultadoAtual.intervalo.fim : '—'));
    container.appendChild(campoLista('Registros ignorados',
      contagem(ignorados, 'registro', 'registros')));

    conflitos = resultadoAtual.registros.filter(function (registro) {
      return registro.conflitoExistente;
    }).length;

    if (conflitos > 0) {
      container.appendChild(campoLista('Valores diferentes do existente',
        contagem(conflitos, 'registro', 'registros') + ' (o valor do arquivo será usado)'));
    }
  }

  function atualizarBotao() {
    var botao = porId('importacao-executar');
    var confirmar = porId('importacao-confirmar');
    var destino = destinoSelecionado();
    var total = validosFinais();
    var bloqueado = !resultadoAtual || concluido ||
      resultadoAtual.errosCriticos.length > 0 || total === 0 ||
      !destino.nome || !armazenamento().disponivel() ||
      (destino.existente === null && porId('destino-existente').checked);

    botao.textContent = concluido ? 'Importação concluída'
      : total > 0 ? 'Importar ' + contagem(total, 'medição', 'medições')
        : 'Importar medições';
    botao.disabled = bloqueado || !confirmar.checked;
  }

  function atualizarDuplicidades() {
    var destino = destinoSelecionado();

    duplicidadesDestino = csv().analisarDuplicidadesExistentes(resultadoAtual, destino.existente);
    renderizarContadores();
    renderizarPreview();
    renderizarVisao();
    renderizarResumo();
    atualizarBotao();
  }

  function alternarCamposDestino() {
    var novo = porId('destino-novo').checked;

    porId('importacao-existente').disabled = novo;
    porId('importacao-novo-nome').disabled = !novo;
  }

  function aplicarSugestao() {
    var sugestao = resultadoAtual.sugestaoExperimento;
    var ensaios = servico().listarEnsaios();
    var encontrado = null;
    var i;

    for (i = 0; i < ensaios.length && !encontrado; i += 1) {
      if (csv().chaveTexto(ensaios[i].nome) === csv().chaveTexto(sugestao)) {
        encontrado = ensaios[i];
      }
    }

    if (encontrado) {
      porId('destino-existente').checked = true;
      porId('importacao-existente').value = encontrado.id;
    } else if (sugestao) {
      porId('destino-novo').checked = true;
      porId('importacao-novo-nome').value = sugestao;
    } else {
      porId('destino-existente').checked = true;
      porId('importacao-existente').value = servico().obterEnsaio().id;
    }

    alternarCamposDestino();
    destinoAtualId = porId('importacao-existente').value;
    atualizarDuplicidades();
  }

  function popularDestinos() {
    var select = porId('importacao-existente');

    select.innerHTML = '';
    servico().listarEnsaios().forEach(function (ensaio) {
      var opcao = document.createElement('option');

      opcao.value = ensaio.id;
      opcao.textContent = ensaio.nome;
      select.appendChild(opcao);
    });
  }

  function redefinirEstado() {
    resultadoAtual = null;
    destinoAtualId = null;
    duplicidadesDestino = 0;
    concluido = false;
    textoAtual = '';
    nomeArquivoAtual = '';
    codificacaoAtual = 'UTF-8';
    mapeamentoManual = null;

    mensagem('', 'erro');
    mensagem('', 'sucesso');
    porId('importacao-erros').innerHTML = '';
    porId('importacao-confirmar').checked = false;
    porId('importacao-confirmar').disabled = false;
    porId('importacao-executar').disabled = true;
    porId('importacao-executar').textContent = 'Importar medições';
    porId('importacao-ver').hidden = true;
    mostrar('importacao-analise', false);
    mostrar('importacao-visao', false);
    mostrar('importacao-destino', false);
    mostrar('importacao-confirmacao', false);
    mostrar('importacao-colunas', false);
    mostrar('importacao-planilha', false);
  }

  function prepararMapeamento(resultado) {
    var inspecao = resultado.inspecao || {
      delimitador: ',', temCabecalho: true, colunas: [], sugestoes: {}
    };

    porId('mapeamento-explicacao').textContent =
      'Não conseguimos reconhecer algumas colunas. ' +
      resultado.errosCriticos.join(' ') +
      ' Veja os exemplos ao lado de cada coluna e escolha abaixo.';
    porId('mapa-sem-cabecalho').checked = !inspecao.temCabecalho;

    CAMPOS_MAPEAMENTO.forEach(function (campo) {
      var select = porId(campo.id);
      var sugestao = inspecao.sugestoes[campo.chave];
      var opcaoVazia = document.createElement('option');

      select.innerHTML = '';
      opcaoVazia.value = '';
      opcaoVazia.textContent = 'Não informada';
      select.appendChild(opcaoVazia);

      inspecao.colunas.forEach(function (coluna) {
        var opcao = document.createElement('option');
        var exemplos = coluna.exemplos && coluna.exemplos.length > 0
          ? ' — ex.: ' + coluna.exemplos.join(', ')
          : '';

        opcao.value = String(coluna.indice);
        opcao.textContent = coluna.nome + exemplos;
        select.appendChild(opcao);
      });

      select.value = sugestao === undefined || sugestao === null ? '' : String(sugestao);
    });

    mostrar('importacao-colunas', true);
  }

  function aplicarMapeamentoManual() {
    var mapa = {};
    var selecionado;

    CAMPOS_MAPEAMENTO.forEach(function (campo) {
      selecionado = porId(campo.id).value;

      if (selecionado !== '' && selecionado !== undefined && selecionado !== null) {
        mapa[campo.chave] = Number(selecionado);
      }
    });

    mapeamentoManual = {
      mapa: mapa,
      semCabecalho: porId('mapa-sem-cabecalho').checked
    };

    analisarTexto();
  }

  function exibirResultado(resultado) {
    var listaErros = porId('importacao-erros');

    resultadoAtual = resultado;
    duplicidadesDestino = 0;
    concluido = false;

    mensagem('', 'erro');
    mensagem('', 'sucesso');
    listaErros.innerHTML = '';
    resultado.errosCriticos.forEach(function (texto) {
      listaErros.appendChild(itemLista(texto, 'importacao__erro'));
    });

    if (resultado.precisaMapeamento) {
      prepararMapeamento(resultado);
      mostrar('importacao-analise', false);
      mostrar('importacao-visao', false);
      mostrar('importacao-destino', false);
      mostrar('importacao-confirmacao', false);
      mensagem('Precisamos de uma ajuda sua para organizar as colunas do arquivo.', 'sucesso');
      porId('importacao-executar').textContent = 'Importar medições';
      porId('importacao-executar').disabled = true;
      porId('importacao-colunas').focus();
      return;
    }

    mostrar('importacao-colunas', false);
    mostrar('importacao-analise', true);
    mostrar('importacao-visao', true);

    if (resultado.errosCriticos.length > 0) {
      mensagem('Não foi possível preparar a importação. Veja o que aconteceu abaixo.', 'erro');
      mostrar('importacao-destino', false);
      mostrar('importacao-confirmacao', false);
      renderizarContadores();
      renderizarAvisos();
      renderizarPreview();
      renderizarVisao();
      renderizarResumo();
      atualizarBotao();
      porId('importacao-analise').focus();
      return;
    }

    mensagem('Organizamos seu arquivo. Confira antes de importar.', 'sucesso');
    mostrar('importacao-destino', true);
    mostrar('importacao-confirmacao', true);
    renderizarContadores();
    renderizarAvisos();
    renderizarPreview();
    renderizarVisao();
    popularDestinos();
    aplicarSugestao();
    porId('importacao-analise').focus();
  }

  function analisarTexto() {
    var opcoes = { codificacao: codificacaoAtual };

    if (mapeamentoManual) {
      opcoes.mapeamento = mapeamentoManual.mapa;
      opcoes.semCabecalho = mapeamentoManual.semCabecalho;
    }

    exibirResultado(csv().analisar(textoAtual, nomeArquivoAtual, opcoes));
  }

  function lerArquivo(arquivo, sucesso, falha) {
    var leitor = new FileReader();

    leitor.onerror = function () {
      falha('Não foi possível ler o arquivo selecionado.');
    };

    if (typeof TextDecoder === 'undefined') {
      leitor.onload = function () {
        sucesso(String(leitor.result), 'UTF-8');
      };
      leitor.readAsText(arquivo, 'UTF-8');
      return;
    }

    leitor.onload = function () {
      var decodificado = csv().decodificar(leitor.result);

      if (!decodificado) {
        falha('Não foi possível decodificar o arquivo. Tente salvar o CSV em UTF-8.');
        return;
      }

      sucesso(decodificado.texto, decodificado.codificacao);
    };

    leitor.readAsArrayBuffer(arquivo);
  }

  function processarArquivo(arquivo) {
    var nome;

    redefinirEstado();

    if (!arquivo) {
      return;
    }

    nome = arquivo.name || '';

    if (/\.(xlsx|xls)$/i.test(nome)) {
      mostrar('importacao-planilha', true);
      mensagem('Este é um arquivo de planilha. Salve uma cópia em CSV para continuar.', 'sucesso');
      porId('importacao-planilha').focus();
      return;
    }

    if (!/\.(csv|txt)$/i.test(nome) && arquivo.type !== 'text/csv' &&
      arquivo.type !== 'text/plain') {
      mensagem('Escolha um arquivo .csv ou .txt.', 'erro');
      return;
    }

    if (arquivo.size === 0) {
      mensagem('O arquivo selecionado está vazio.', 'erro');
      return;
    }

    if (arquivo.size > limiteBytes()) {
      mensagem('Arquivo muito grande. O limite nesta versão é de ' +
        Math.round(limiteBytes() / 1024 / 1024) + ' MB.', 'erro');
      return;
    }

    lerArquivo(arquivo, function (texto, codificacao) {
      textoAtual = texto;
      nomeArquivoAtual = nome;
      codificacaoAtual = codificacao;
      analisarTexto();
    }, function (textoErro) {
      mensagem(textoErro, 'erro');
    });
  }

  function atualizarPaginas() {
    if (PHortA.app && typeof PHortA.app.atualizar === 'function') {
      PHortA.app.atualizar();
    }
  }

  function abrirNoPainel() {
    if (!servico().definirAtivo(destinoAtualId)) {
      return;
    }

    atualizarPaginas();

    var chip = porId('nome-ensaio');

    if (chip) {
      chip.focus();
    } else if (PHortA.app && typeof PHortA.app.irParaPainel === 'function') {
      PHortA.app.irParaPainel();
    }
  }

  function executarImportacao() {
    var destino = destinoSelecionado();
    var ensaio;
    var salvou;

    if (!resultadoAtual || !destino.nome || concluido || validosFinais() === 0) {
      return;
    }

    ensaio = csv().paraEnsaio(resultadoAtual, {
      nome: destino.nome,
      existente: destino.existente,
      descricao: porId('descricao-experimento').value.trim(),
      substrato: porId('substrato-experimento').value.trim(),
      dataInicio: porId('data-inicio-experimento').value.trim(),
      observacoes: porId('observacoes-experimento').value.trim(),
      interpretacao: porId('direcao-experimento').value,
      idsExistentes: servico().listarEnsaios().map(function (item) {
        return item.id;
      })
    });

    if (!ensaio) {
      mensagem('Não foi possível montar o experimento. Verifique os dados e tente novamente.', 'erro');
      return;
    }

    salvou = armazenamento().adicionar(ensaio);

    if (!salvou) {
      mensagem('Falha ao salvar no navegador. Verifique se o armazenamento local está disponível e tente novamente.', 'erro');
      return;
    }

    concluido = true;
    destinoAtualId = ensaio.id;

    porId('importacao-confirmar').disabled = true;
    atualizarBotao();
    mensagem('', 'erro');
    mensagem('Importação concluída: ' + contagem(validosFinais(), 'medição', 'medições') +
      ' adicionada(s) ao experimento "' + ensaio.nome +
      '". Os dados ficam salvos apenas neste navegador.', 'sucesso');

    var ver = porId('importacao-ver');

    ver.hidden = false;
    ver.focus();

    atualizarPaginas();
  }

  function configurarEventos() {
    if (!porId('nome-ensaio')) {
      porId('importacao-ver').textContent = 'Ver no painel';
    }

    porId('arquivo-csv').addEventListener('change', function (evento) {
      processarArquivo(evento.target.files && evento.target.files[0]);
    });

    porId('mapa-aplicar').addEventListener('click', aplicarMapeamentoManual);

    porId('destino-existente').addEventListener('change', function () {
      alternarCamposDestino();
      atualizarDuplicidades();
    });

    porId('destino-novo').addEventListener('change', function () {
      alternarCamposDestino();
      atualizarDuplicidades();
    });

    porId('importacao-existente').addEventListener('change', function (evento) {
      destinoAtualId = evento.target.value;
      atualizarDuplicidades();
    });

    porId('importacao-novo-nome').addEventListener('input', function () {
      atualizarBotao();
    });

    porId('importacao-confirmar').addEventListener('change', atualizarBotao);
    porId('importacao-executar').addEventListener('click', executarImportacao);
    porId('importacao-ver').addEventListener('click', abrirNoPainel);
  }

  PHortA.importacao = {
    iniciar: configurarEventos,
    processarArquivo: processarArquivo,
    estado: function () {
      return {
        resultado: resultadoAtual,
        duplicidadesDestino: duplicidadesDestino,
        concluido: concluido,
        precisaMapeamento: !!(resultadoAtual && resultadoAtual.precisaMapeamento)
      };
    }
  };
})(window.PHortA);
