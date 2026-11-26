/*
 * Renderização do painel: identificação do ensaio, resumo, cards,
 * gráfico de duas séries, tabela de medições e relógio.
 */
(function (PHortA) {
  'use strict';

  var config = PHortA.config;
  var historicoAtual = [];
  var sensoresAtuais = [];

  var CORES_SERIE = {
    v1: 'var(--verde-600)',
    resistente: 'var(--serie-resistente)',
    'serie-c': 'var(--serie-c)',
    'serie-d': 'var(--serie-d)'
  };

  function ehNumero(valor) {
    return typeof valor === 'number' && isFinite(valor);
  }

  function corSerie(sensor) {
    return CORES_SERIE[sensor && sensor.estilo] || 'var(--verde-600)';
  }

  function classificarLeitura(valor) {
    var faixas = config.classificacao.faixas;
    var i;

    for (i = 0; i < faixas.length; i += 1) {
      var faixa = faixas[i];
      var dentroDeBaixo = faixa.desde === undefined || valor >= faixa.desde;
      var dentroDeCima = faixa.ate === undefined || valor <= faixa.ate;

      if (dentroDeBaixo && dentroDeCima) {
        return faixa;
      }
    }

    return null;
  }

  function interpretacao(valor) {
    var faixa = classificarLeitura(valor);

    if (faixa) {
      return { rotulo: faixa.rotulo, classe: faixa.classe || 'status-neutro' };
    }

    return { rotulo: 'Não calibrado', classe: 'status-neutro' };
  }

  function renderizarLegenda(sensores) {
    var container = document.getElementById('legenda-historico');

    if (!container) {
      return;
    }

    container.innerHTML = '';

    sensores.forEach(function (sensor) {
      var item = document.createElement('span');
      var linha = document.createElement('span');
      var marcador = document.createElement('span');
      var cor = corSerie(sensor);

      item.className = 'legenda__item';
      linha.className = 'legenda__linha' +
        (sensor.forma === 'quadrado' ? ' legenda__linha--tracejada' : '');
      linha.style.borderTopColor = cor;
      linha.setAttribute('aria-hidden', 'true');
      marcador.className = 'legenda__marcador ' +
        (sensor.forma === 'quadrado' ? 'legenda__marcador--quadrado' : 'legenda__marcador--circulo');
      marcador.style.borderColor = cor;

      if (sensor.forma === 'quadrado') {
        marcador.style.backgroundColor = cor;
      }

      item.appendChild(linha);
      item.appendChild(marcador);
      item.appendChild(document.createTextNode(sensor.nome));
      container.appendChild(item);
    });
  }

  function renderizarIdentificacao(ensaio) {
    var detalhes = [];
    var elementoDetalhes = document.getElementById('detalhes-ensaio');

    document.getElementById('nome-ensaio').textContent = ensaio.nome;
    document.getElementById('periodo-ensaio').textContent =
      'Dados registrados entre ' + ensaio.periodo.inicio + ' e ' + ensaio.periodo.fim;
    document.getElementById('periodo-grafico').textContent =
      'Valores brutos entre ' + ensaio.periodo.inicio + ' e ' + ensaio.periodo.fim;
    document.getElementById('nota-sensores').textContent = ensaio.sensores.map(function (sensor) {
      return sensor.nome;
    }).join(' e ');
    document.getElementById('subtitulo-comparacao').textContent =
      'Ensaio ' + ensaio.nome + ' · valores brutos, sem conversão para porcentagem';
    document.getElementById('legenda-tabela-medicoes').textContent =
      'Medições do ensaio ' + ensaio.nome + ' por sensor';
    document.getElementById('rodape-ensaio').textContent =
      'Ensaio ' + ensaio.nome + ' · Leituras brutas';
    document.getElementById('grafico-historico').setAttribute('aria-label',
      'Gráfico de linhas com os valores brutos registrados pelos sensores ' +
      ensaio.sensores.map(function (sensor) { return sensor.nome; }).join(' e ') +
      ' entre ' + ensaio.periodo.inicio + ' e ' + ensaio.periodo.fim);

    if (ensaio.descricao) {
      detalhes.push(ensaio.descricao);
    }

    if (ensaio.substrato) {
      detalhes.push('Substrato/condição: ' + ensaio.substrato);
    }

    if (ensaio.dataInicio) {
      detalhes.push('Início: ' + ensaio.dataInicio);
    }

    if (ensaio.observacoes) {
      detalhes.push('Observações: ' + ensaio.observacoes);
    }

    if (elementoDetalhes) {
      elementoDetalhes.textContent = detalhes.join(' · ');
      elementoDetalhes.hidden = detalhes.length === 0;
    }

    renderizarLegenda(ensaio.sensores);
  }

  function renderizarResumo(ensaio) {
    var totalLeituras = 0;

    ensaio.medicoes.forEach(function (medicao) {
      ensaio.sensores.forEach(function (sensor) {
        if (ehNumero(medicao.valores[sensor.id])) {
          totalLeituras += 1;
        }
      });
    });

    document.getElementById('total-sensores').textContent =
      String(ensaio.sensores.length).padStart(2, '0');
    document.getElementById('total-medicoes').textContent = String(totalLeituras);
    document.getElementById('total-medicoes-detalhe').textContent =
      ensaio.medicoes.length + ' datas · ' + ensaio.sensores.length + ' sensores';
    document.getElementById('direcao-leitura').textContent =
      'Menor = ' + ensaio.interpretacao.menor;
    document.getElementById('direcao-leitura-detalhe').textContent =
      'Maior = ' + ensaio.interpretacao.maior;
  }

  function renderizarCards(leituras) {
    var grade = document.getElementById('grade-sensores');
    grade.innerHTML = '';

    leituras.forEach(function (leitura) {
      var interpretacaoAtual = interpretacao(leitura.valor);
      var card = document.createElement('article');
      card.className = 'card-sensor ' + interpretacaoAtual.classe;
      card.innerHTML =
        '<div class="card-sensor__cabecalho">' +
          '<h3 class="card-sensor__nome">' + leitura.nome + '</h3>' +
          '<span class="badge ' + interpretacaoAtual.classe + '">' +
            interpretacaoAtual.rotulo + '</span>' +
        '</div>' +
        '<p class="card-sensor__valor">' + leitura.valor + '</p>' +
        '<p class="card-sensor__rotulo">Valor bruto registrado</p>' +
        '<p class="card-sensor__atualizacao">Última leitura: ' + leitura.data +
          ' ' + leitura.horario + '</p>' +
        '<p class="card-sensor__nota">' + leitura.totalMedicoes +
          ' medições no ensaio</p>';

      grade.appendChild(card);
    });
  }

  function renderizarGrafico(historico, sensores) {
    historicoAtual = historico;
    sensoresAtuais = sensores;
    desenharGrafico();
  }

  function desenharGrafico() {
    var container = document.getElementById('grafico-historico');

    if (!container || historicoAtual.length < 2 || sensoresAtuais.length === 0) {
      return;
    }

    var largura = Math.max(container.clientWidth, 320);
    var altura = container.clientHeight || 260;
    var margem = { top: 18, direita: 16, baixo: 46, esquerda: 52 };
    var areaLargura = largura - margem.esquerda - margem.direita;
    var areaAltura = altura - margem.top - margem.baixo;
    var ultimoIndice = historicoAtual.length - 1;

    var valores = [];
    historicoAtual.forEach(function (ponto) {
      sensoresAtuais.forEach(function (sensor) {
        var valor = ponto.valores && ponto.valores[sensor.id];

        if (ehNumero(valor)) {
          valores.push(valor);
        }
      });
    });

    if (valores.length === 0) {
      return;
    }

    var minEscala = Math.floor(Math.min.apply(null, valores) / 100) * 100;
    var maxEscala = Math.ceil(Math.max.apply(null, valores) / 100) * 100;
    var amplitude = maxEscala - minEscala || 1;
    var passoY = Math.max(100, Math.ceil(amplitude / 5 / 100) * 100);

    function posicaoX(indice) {
      return margem.esquerda + (areaLargura * indice) / ultimoIndice;
    }

    function posicaoY(valor) {
      return margem.top + areaAltura - (areaAltura * (valor - minEscala)) / amplitude;
    }

    var partes = [];
    partes.push('<svg viewBox="0 0 ' + largura + ' ' + altura + '" aria-hidden="true">');

    for (var tick = minEscala; tick <= maxEscala; tick += passoY) {
      var yTick = posicaoY(tick);
      partes.push('<line class="grafico__grade" x1="' + margem.esquerda + '" y1="' + yTick +
        '" x2="' + (largura - margem.direita) + '" y2="' + yTick + '"/>');
      partes.push('<text class="grafico__eixo" x="' + (margem.esquerda - 10) + '" y="' +
        (yTick + 4) + '" text-anchor="end">' + tick + '</text>');
    }

    sensoresAtuais.forEach(function (sensor) {
      var coordenadas = [];

      historicoAtual.forEach(function (ponto, indice) {
        var valor = ponto.valores && ponto.valores[sensor.id];

        if (ehNumero(valor)) {
          coordenadas.push(posicaoX(indice).toFixed(1) + ',' +
            posicaoY(valor).toFixed(1));
        }
      });

      if (coordenadas.length === 0) {
        return;
      }

      var classeLinha = 'grafico__linha' +
        (sensor.forma === 'quadrado' ? ' grafico__linha--tracejada' : '');

      partes.push('<g class="grafico__serie grafico__serie--' + sensor.estilo + '">');
      partes.push('<path class="' + classeLinha + '" d="M' + coordenadas.join(' L') + '"/>');

      historicoAtual.forEach(function (ponto, indice) {
        var valor = ponto.valores && ponto.valores[sensor.id];
        var titulo;
        var x;
        var y;

        if (!ehNumero(valor)) {
          return;
        }

        titulo = sensor.nome + ': ' + valor + ' em ' + ponto.data +
          ' às ' + ponto.horario;
        x = posicaoX(indice);
        y = posicaoY(valor);

        if (sensor.forma === 'quadrado') {
          partes.push('<rect class="grafico__ponto grafico__ponto--quadrado" x="' +
            (x - 4.5).toFixed(1) + '" y="' + (y - 4.5).toFixed(1) +
            '" width="9" height="9"><title>' + titulo + '</title></rect>');
        } else {
          partes.push('<circle class="grafico__ponto" cx="' + x.toFixed(1) +
            '" cy="' + y.toFixed(1) + '" r="3.5"><title>' + titulo + '</title></circle>');
        }
      });

      partes.push('</g>');
    });

    var passoX = largura < 560 ? 2 : 1;

    historicoAtual.forEach(function (ponto, indice) {
      if (indice % passoX !== 0 && indice !== ultimoIndice) {
        return;
      }

      var ancora = indice === 0 ? 'start' : (indice === ultimoIndice ? 'end' : 'middle');
      var x = posicaoX(indice);

      partes.push('<text class="grafico__eixo grafico__eixo--data" x="' + x.toFixed(1) +
        '" y="' + (altura - 24) + '" text-anchor="' + ancora + '">' + ponto.data + '</text>');
      partes.push('<text class="grafico__eixo grafico__eixo--hora" x="' + x.toFixed(1) +
        '" y="' + (altura - 9) + '" text-anchor="' + ancora + '">' + ponto.horario + '</text>');
    });

    partes.push('</svg>');
    container.innerHTML = partes.join('');
  }

  function renderizarTabela(historico, sensores) {
    var corpo = document.getElementById('corpo-tabela');
    corpo.innerHTML = '';

    historico.forEach(function (medicao) {
      sensores.forEach(function (sensor) {
        var valor = medicao.valores && medicao.valores[sensor.id];
        var interpretacaoAtual;
        var linha;

        if (!ehNumero(valor)) {
          return;
        }

        interpretacaoAtual = interpretacao(valor);
        linha = document.createElement('tr');

        linha.innerHTML =
          '<td data-label="Sensor"><span class="tabela__sensor">' +
            sensor.nomeCompleto + '</span></td>' +
          '<td data-label="Valor bruto"><span class="tabela__valor">' +
            valor + '</span></td>' +
          '<td data-label="Data">' + medicao.data + '</td>' +
          '<td data-label="Horário">' + medicao.horario + '</td>' +
          '<td data-label="Interpretação"><span class="badge ' +
            interpretacaoAtual.classe + '">' + interpretacaoAtual.rotulo +
            '</span></td>';

        corpo.appendChild(linha);
      });
    });
  }

  function atualizarRelogio() {
    if (PHortA.relogio && typeof PHortA.relogio.atualizar === 'function') {
      PHortA.relogio.atualizar();
    }
  }

  PHortA.dashboard = {
    renderizar: function (ensaio, leituras, historico) {
      renderizarIdentificacao(ensaio);
      renderizarResumo(ensaio);
      renderizarCards(leituras);
      renderizarGrafico(historico, ensaio.sensores);
      renderizarTabela(historico, ensaio.sensores);
      atualizarRelogio();
    },
    redesenharGrafico: desenharGrafico,
    atualizarRelogio: atualizarRelogio
  };
})(window.PHortA);
