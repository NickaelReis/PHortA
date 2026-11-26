/*
 * Renderização do painel: resumo, cards, gráfico, tabela e relógio.
 */
(function (PHortA) {
  'use strict';

  var config = PHortA.config;
  var historicoAtual = [];

  var STATUS = {
    seco: {
      rotulo: 'Seco',
      descricao: 'Solo seco',
      detalhe: 'Abaixo da faixa ideal',
      classe: 'status-seco'
    },
    ideal: {
      rotulo: 'Ideal',
      descricao: 'Solo ideal',
      detalhe: 'Dentro da faixa ideal',
      classe: 'status-ideal'
    },
    encharcado: {
      rotulo: 'Encharcado',
      descricao: 'Solo encharcado',
      detalhe: 'Acima da faixa ideal',
      classe: 'status-encharcado'
    }
  };

  function classificarUmidade(umidade) {
    var limites = config.limitesUmidade;

    if (umidade <= limites.secoAte) {
      return STATUS.seco;
    }

    if (umidade <= limites.idealAte) {
      return STATUS.ideal;
    }

    return STATUS.encharcado;
  }

  function formatarNumero(valor, casas) {
    return valor.toLocaleString('pt-BR', {
      minimumFractionDigits: casas,
      maximumFractionDigits: casas
    });
  }

  function formatarData(data) {
    return data.toLocaleDateString('pt-BR');
  }

  function formatarDataExtensa(data) {
    return data.toLocaleDateString('pt-BR', {
      day: '2-digit',
      month: 'long',
      year: 'numeric'
    });
  }

  function formatarHora(data, comSegundos) {
    var opcoes = { hour: '2-digit', minute: '2-digit' };

    if (comSegundos) {
      opcoes.second = '2-digit';
    }

    return data.toLocaleTimeString('pt-BR', opcoes);
  }

  function renderizarResumo(leituras) {
    var total = leituras.length;
    var soma = leituras.reduce(function (acumulado, leitura) {
      return acumulado + leitura.umidade;
    }, 0);
    var media = total > 0 ? soma / total : 0;
    var status = classificarUmidade(media);

    document.getElementById('total-sensores').textContent = String(total).padStart(2, '0');
    document.getElementById('media-geral').textContent = formatarNumero(media, 1) + '%';

    var situacao = document.getElementById('situacao-geral');
    situacao.textContent = status.rotulo;
    situacao.className = 'card-resumo__valor card-resumo__valor--texto card-resumo__valor--situacao ' + status.classe;

    document.getElementById('situacao-geral-detalhe').textContent = status.detalhe;
  }

  function renderizarCards(leituras) {
    var grade = document.getElementById('grade-sensores');
    grade.innerHTML = '';

    leituras.forEach(function (leitura) {
      var status = classificarUmidade(leitura.umidade);
      var card = document.createElement('article');
      card.className = 'card-sensor ' + status.classe;
      card.innerHTML =
        '<div class="card-sensor__cabecalho">' +
          '<h3 class="card-sensor__nome">' + leitura.nome + '</h3>' +
          '<span class="badge ' + status.classe + '">' + status.rotulo + '</span>' +
        '</div>' +
        '<p class="card-sensor__valor">' + formatarNumero(leitura.umidade, 0) +
          '<span class="card-sensor__unidade">%</span></p>' +
        '<p class="card-sensor__rotulo">Umidade do solo</p>' +
        '<div class="barra"><div class="barra__preenchimento" style="width: ' +
          leitura.umidade + '%"></div></div>' +
        '<p class="card-sensor__estado">' + status.descricao + '</p>' +
        '<p class="card-sensor__atualizacao">Atualizado às ' +
          formatarHora(leitura.atualizadoEm, false) + '</p>';

      grade.appendChild(card);
    });
  }

  function renderizarGrafico(historico) {
    historicoAtual = historico;
    desenharGrafico();
  }

  function desenharGrafico() {
    var container = document.getElementById('grafico-historico');

    if (!container || historicoAtual.length < 2) {
      return;
    }

    var largura = Math.max(container.clientWidth, 320);
    var altura = container.clientHeight || 260;
    var margem = { top: 16, direita: 12, baixo: 30, esquerda: 42 };
    var areaLargura = largura - margem.esquerda - margem.direita;
    var areaAltura = altura - margem.top - margem.baixo;
    var base = margem.top + areaAltura;
    var ultimoIndice = historicoAtual.length - 1;

    function posicaoX(indice) {
      return margem.esquerda + (areaLargura * indice) / ultimoIndice;
    }

    function posicaoY(valor) {
      return margem.top + areaAltura - (areaAltura * valor) / 100;
    }

    var partes = [];
    partes.push('<svg viewBox="0 0 ' + largura + ' ' + altura + '" aria-hidden="true">');
    partes.push(
      '<defs><linearGradient class="grafico__area" id="gradiente-umidade" x1="0" y1="0" x2="0" y2="1">' +
        '<stop offset="0%"/>' +
        '<stop offset="100%"/>' +
      '</linearGradient></defs>'
    );

    [0, 25, 50, 75, 100].forEach(function (valor) {
      var y = posicaoY(valor);
      partes.push('<line class="grafico__grade" x1="' + margem.esquerda + '" y1="' + y +
        '" x2="' + (largura - margem.direita) + '" y2="' + y + '"/>');
      partes.push('<text class="grafico__eixo" x="' + (margem.esquerda - 10) + '" y="' +
        (y + 4) + '" text-anchor="end">' + valor + '%</text>');
    });

    var coordenadas = historicoAtual.map(function (item, indice) {
      return posicaoX(indice).toFixed(1) + ',' + posicaoY(item.valor).toFixed(1);
    });
    var trajeto = 'M' + coordenadas.join(' L');
    var area = 'M' + posicaoX(0) + ',' + base + ' L' + coordenadas.join(' L') +
      ' L' + posicaoX(ultimoIndice) + ',' + base + ' Z';

    partes.push('<path d="' + area + '" fill="url(#gradiente-umidade)"/>');
    partes.push('<path class="grafico__linha" d="' + trajeto + '"/>');

    historicoAtual.forEach(function (item, indice) {
      var atual = indice === ultimoIndice;
      partes.push(
        '<circle class="grafico__ponto' + (atual ? ' grafico__ponto--atual' : '') +
        '" cx="' + posicaoX(indice) + '" cy="' + posicaoY(item.valor) +
        '" r="' + (atual ? 5 : 3.5) + '">' +
        '<title>' + formatarNumero(item.valor, 0) + '% em ' + formatarData(item.momento) +
        ' às ' + formatarHora(item.momento, false) + '</title></circle>'
      );
    });

    var passo = largura < 480 ? 3 : 2;

    historicoAtual.forEach(function (item, indice) {
      if (indice % passo !== 0 && indice !== ultimoIndice) {
        return;
      }

      var ancora = indice === 0 ? 'start' : (indice === ultimoIndice ? 'end' : 'middle');
      partes.push('<text class="grafico__eixo" x="' + posicaoX(indice) + '" y="' +
        (altura - 8) + '" text-anchor="' + ancora + '">' +
        formatarHora(item.momento, false) + '</text>');
    });

    partes.push('</svg>');
    container.innerHTML = partes.join('');
  }

  function renderizarTabela(leituras) {
    var corpo = document.getElementById('corpo-tabela');
    corpo.innerHTML = '';

    leituras.forEach(function (leitura) {
      var status = classificarUmidade(leitura.umidade);
      var linha = document.createElement('tr');
      linha.innerHTML =
        '<td data-label="Sensor"><span class="tabela__sensor">' + leitura.nome + '</span></td>' +
        '<td data-label="Umidade"><span class="tabela__umidade">' +
          formatarNumero(leitura.umidade, 0) + '%</span></td>' +
        '<td data-label="Data">' + formatarData(leitura.atualizadoEm) + '</td>' +
        '<td data-label="Horário">' + formatarHora(leitura.atualizadoEm, false) + '</td>' +
        '<td data-label="Status"><span class="badge ' + status.classe + '">' +
          status.rotulo + '</span></td>';

      corpo.appendChild(linha);
    });
  }

  function atualizarRelogio() {
    var agora = new Date();
    document.getElementById('data-atual').textContent = formatarDataExtensa(agora);
    document.getElementById('hora-atual').textContent = formatarHora(agora, true);
  }

  PHortA.dashboard = {
    renderizar: function (leituras, historico) {
      renderizarResumo(leituras);
      renderizarCards(leituras);
      renderizarGrafico(historico);
      renderizarTabela(leituras);
      atualizarRelogio();
    },
    redesenharGrafico: desenharGrafico,
    atualizarRelogio: atualizarRelogio
  };
})(window.PHortA);
