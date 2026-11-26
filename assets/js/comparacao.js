/*
 * Seção Comparação Experimental.
 * Reutiliza os ensaios existentes e calcula indicadores, diferença absoluta
 * e observações descritivas sem estabelecer conclusões experimentais.
 */
(function (PHortA) {
  'use strict';

  var ultimoEnsaio = null;
  var ultimoPar = [];
  var ultimasDiferencas = [];

  function ehNumero(valor) {
    return typeof valor === 'number' && isFinite(valor);
  }

  function formatarVariacao(valor) {
    return (valor > 0 ? '+' : '') + valor;
  }

  function formatarOcorrencias(itens) {
    var visiveis = itens.slice(0, 3).map(function (item) {
      return item.data + ' ' + item.horario;
    });

    if (itens.length > 3) {
      visiveis.push('e mais ' + (itens.length - 3) + ' data(s)');
    }

    return visiveis.join(', ');
  }

  /* Usa a ordem declarada no ensaio; se não houver, pega os dois primeiros sensores. */
  function obterParSensores(ensaio) {
    var configurados = ensaio.comparacao && ensaio.comparacao.sensores;
    var sensores = [];
    var i;
    var j;
    var encontrado;

    if (Array.isArray(configurados) && configurados.length >= 2) {
      for (i = 0; i < 2; i += 1) {
        encontrado = null;

        for (j = 0; j < ensaio.sensores.length; j += 1) {
          if (ensaio.sensores[j].id === configurados[i]) {
            encontrado = ensaio.sensores[j];
            break;
          }
        }

        if (encontrado) {
          sensores.push(encontrado);
        }
      }

      if (sensores.length === 2) {
        return sensores;
      }
    }

    return ensaio.sensores.slice(0, 2);
  }

  function calcularIndicadores(ensaio) {
    return ensaio.sensores.map(function (sensor) {
      var valores = [];

      ensaio.medicoes.forEach(function (medicao) {
        var valor = medicao.valores[sensor.id];
        if (ehNumero(valor)) {
          valores.push(valor);
        }
      });

      if (valores.length === 0) {
        return null;
      }

      var primeira = valores[0];
      var ultima = valores[valores.length - 1];
      var menor = Math.min.apply(null, valores);
      var maior = Math.max.apply(null, valores);

      return {
        id: sensor.id,
        nome: sensor.nomeCompleto,
        valores: valores,
        primeira: primeira,
        ultima: ultima,
        menor: menor,
        maior: maior,
        variacao: ultima - primeira,
        amplitude: maior - menor
      };
    }).filter(function (indicador) {
      return indicador !== null;
    });
  }

  function calcularDiferencas(ensaio, par) {
    if (par.length < 2) {
      return [];
    }

    return ensaio.medicoes.map(function (medicao) {
      var valorA = medicao.valores[par[0].id];
      var valorB = medicao.valores[par[1].id];

      if (!ehNumero(valorA) || !ehNumero(valorB)) {
        return null;
      }

      return {
        data: medicao.data,
        horario: medicao.horario,
        valorA: valorA,
        valorB: valorB,
        sinal: valorB - valorA,
        diferenca: Math.abs(valorB - valorA)
      };
    }).filter(function (diferenca) {
      return diferenca !== null;
    });
  }

  function cresceSempre(valores) {
    var i;

    for (i = 1; i < valores.length; i += 1) {
      if (valores[i] < valores[i - 1]) {
        return false;
      }
    }

    return true;
  }

  function gerarObservacoes(indicadores, diferencas, par) {
    var observacoes = [];
    var maior;
    var menor;
    var inversoes = [];
    var rotulo;

    if (par.length < 2 || diferencas.length === 0) {
      return observacoes;
    }

    observacoes.push('Diferença calculada como |' + par[1].nome + ' − ' + par[0].nome +
      '| em cada data: trata-se de diferença numérica entre leituras, não de erro de medição.');

    indicadores.forEach(function (indicador) {
      observacoes.push(indicador.nome + ' — primeira ' + indicador.primeira +
        ', última ' + indicador.ultima + ', menor ' + indicador.menor +
        ', maior ' + indicador.maior + ', variação total ' +
        formatarVariacao(indicador.variacao) + ' e amplitude ' + indicador.amplitude + '.');
    });

    rotulo = indicadores.length === 2 ? 'As duas séries' : 'As séries';

    if (indicadores.length > 0 && indicadores.every(function (indicador) {
      return cresceSempre(indicador.valores);
    })) {
      observacoes.push(rotulo + ' registraram valores crescentes em todas as datas do ensaio.');
    } else {
      observacoes.push(rotulo + ' não foram crescentes em todas as datas; a evolução foi verificada medição por medição.');
    }

    maior = diferencas[0];
    menor = diferencas[0];

    diferencas.forEach(function (diferenca) {
      if (diferenca.diferenca > maior.diferenca) {
        maior = diferenca;
      }

      if (diferenca.diferenca < menor.diferenca) {
        menor = diferenca;
      }

      if (diferenca.sinal < 0) {
        inversoes.push(diferenca);
      }
    });

    observacoes.push('A maior diferença absoluta ocorreu em ' + maior.data + ' ' + maior.horario +
      ' (' + maior.diferenca + ') e a menor em ' + menor.data + ' ' + menor.horario +
      ' (' + menor.diferenca + ').');

    if (inversoes.length > 0) {
      observacoes.push('Em ' + formatarOcorrencias(inversoes) + ', ' + par[1].nome +
        ' ficou abaixo de ' + par[0].nome +
        '; a diferença absoluta foi mantida como valor positivo.');
    }

    return observacoes;
  }

  function renderizarIndicadores(indicadores) {
    var container = document.getElementById('indicadores-comparacao');
    container.innerHTML = '';

    indicadores.forEach(function (indicador) {
      var cartao = document.createElement('article');
      var campos = [
        ['Primeira leitura', indicador.primeira],
        ['Última leitura', indicador.ultima],
        ['Menor leitura', indicador.menor],
        ['Maior leitura', indicador.maior],
        ['Variação total', formatarVariacao(indicador.variacao)],
        ['Amplitude', indicador.amplitude]
      ];

      cartao.className = 'card-indicadores';
      cartao.innerHTML = '<h3>' + indicador.nome + '</h3>' +
        '<dl class="indicadores-lista">' +
        campos.map(function (campo) {
          return '<div><dt>' + campo[0] + '</dt><dd>' + campo[1] + '</dd></div>';
        }).join('') +
        '</dl>';

      container.appendChild(cartao);
    });
  }

  function renderizarTabela(diferencas, par) {
    var corpo = document.getElementById('corpo-tabela-comparacao');
    corpo.innerHTML = '';

    diferencas.forEach(function (diferenca) {
      var linha = document.createElement('tr');

      linha.innerHTML =
        '<td data-label="Data">' + diferenca.data + '</td>' +
        '<td data-label="Horário">' + diferenca.horario + '</td>' +
        '<td data-label="' + par[0].nome + '"><span class="tabela__valor">' +
          diferenca.valorA + '</span></td>' +
        '<td data-label="' + par[1].nome + '"><span class="tabela__valor">' +
          diferenca.valorB + '</span></td>' +
        '<td data-label="Diferença absoluta"><span class="tabela__diferenca">' +
          diferenca.diferenca + '</span></td>';

      corpo.appendChild(linha);
    });
  }

  function renderizarAnalise(observacoes) {
    var lista = document.getElementById('analise-lista');
    lista.innerHTML = '';

    observacoes.forEach(function (texto) {
      var item = document.createElement('li');
      item.textContent = texto;
      lista.appendChild(item);
    });
  }

  function desenharGraficoDiferenca(diferencas, par) {
    var container = document.getElementById('grafico-diferenca');

    if (!container || diferencas.length < 2) {
      return;
    }

    var largura = Math.max(container.clientWidth, 320);
    var altura = container.clientHeight || 260;
    var margem = { top: 18, direita: 16, baixo: 46, esquerda: 52 };
    var areaLargura = largura - margem.esquerda - margem.direita;
    var areaAltura = altura - margem.top - margem.baixo;
    var ultimoIndice = diferencas.length - 1;
    var maxValor = Math.max.apply(null, diferencas.map(function (diferenca) {
      return diferenca.diferenca;
    }));
    var maxEscala = Math.max(100, Math.ceil(maxValor / 100) * 100);
    var passoY = Math.max(50, Math.ceil(maxEscala / 5 / 50) * 50);
    var partes = [];
    var tick;
    var passoX;

    function posicaoX(indice) {
      return margem.esquerda + (areaLargura * indice) / ultimoIndice;
    }

    function posicaoY(valor) {
      return margem.top + areaAltura - (areaAltura * valor) / maxEscala;
    }

    partes.push('<svg viewBox="0 0 ' + largura + ' ' + altura + '" aria-hidden="true">');

    for (tick = 0; tick <= maxEscala; tick += passoY) {
      var yTick = posicaoY(tick);

      partes.push('<line class="grafico__grade" x1="' + margem.esquerda + '" y1="' + yTick +
        '" x2="' + (largura - margem.direita) + '" y2="' + yTick + '"/>');
      partes.push('<text class="grafico__eixo" x="' + (margem.esquerda - 10) + '" y="' +
        (yTick + 4) + '" text-anchor="end">' + tick + '</text>');
    }

    var coordenadas = diferencas.map(function (diferenca, indice) {
      return posicaoX(indice).toFixed(1) + ',' +
        posicaoY(diferenca.diferenca).toFixed(1);
    });

    partes.push('<g class="grafico__serie grafico__serie--diferenca">');
    partes.push('<path class="grafico__linha grafico__linha--pontilhada" d="M' +
      coordenadas.join(' L') + '"/>');

    diferencas.forEach(function (diferenca, indice) {
      var titulo = 'Diferença absoluta: ' + diferenca.diferenca + ' em ' +
        diferenca.data + ' às ' + diferenca.horario;
      var x = posicaoX(indice);
      var y = posicaoY(diferenca.diferenca);

      partes.push('<circle class="grafico__ponto grafico__ponto--diferenca" cx="' +
        x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="4"><title>' +
        titulo + '</title></circle>');
    });

    partes.push('</g>');

    passoX = largura < 560 ? 2 : 1;

    diferencas.forEach(function (diferenca, indice) {
      if (indice % passoX !== 0 && indice !== ultimoIndice) {
        return;
      }

      var ancora = indice === 0 ? 'start' : (indice === ultimoIndice ? 'end' : 'middle');
      var x = posicaoX(indice);

      partes.push('<text class="grafico__eixo grafico__eixo--data" x="' + x.toFixed(1) +
        '" y="' + (altura - 24) + '" text-anchor="' + ancora + '">' +
        diferenca.data + '</text>');
      partes.push('<text class="grafico__eixo grafico__eixo--hora" x="' + x.toFixed(1) +
        '" y="' + (altura - 9) + '" text-anchor="' + ancora + '">' +
        diferenca.horario + '</text>');
    });

    partes.push('</svg>');
    container.innerHTML = partes.join('');
  }

  function renderizar(ensaio) {
    var par = obterParSensores(ensaio);
    var indicadores = calcularIndicadores(ensaio);
    var diferencas = calcularDiferencas(ensaio, par);

    ultimoEnsaio = ensaio;
    ultimoPar = par;
    ultimasDiferencas = diferencas;

    if (par.length === 2) {
      document.getElementById('descricao-diferenca').textContent =
        '|' + par[1].nome + ' − ' + par[0].nome +
        '| em cada data — diferença numérica entre leituras, não erro de medição.';
      document.getElementById('cabecalho-sensor-a').textContent = par[0].nome;
      document.getElementById('cabecalho-sensor-b').textContent = par[1].nome;
      document.getElementById('legenda-tabela-comparacao').textContent =
        'Comparação por data entre ' + par[0].nome + ' e ' + par[1].nome +
        ': valores brutos e diferença absoluta';
      document.getElementById('grafico-diferenca').setAttribute('aria-label',
        'Gráfico da diferença absoluta entre ' + par[1].nome + ' e ' + par[0].nome +
        ' em cada data do ensaio ' + ensaio.nome);
    } else {
      document.getElementById('descricao-diferenca').textContent =
        'É necessário ter pelo menos dois sensores no ensaio para calcular a diferença.';
      document.getElementById('cabecalho-sensor-a').textContent = '—';
      document.getElementById('cabecalho-sensor-b').textContent = '—';
      document.getElementById('legenda-tabela-comparacao').textContent =
        'Comparação indisponível: o ensaio possui menos de dois sensores.';
      document.getElementById('grafico-diferenca').setAttribute('aria-label',
        'Gráfico de diferença indisponível: menos de dois sensores no ensaio.');
    }

    renderizarIndicadores(indicadores);
    renderizarTabela(diferencas, par);
    renderizarAnalise(gerarObservacoes(indicadores, diferencas, par));
    desenharGraficoDiferenca(diferencas, par);
  }

  function redesenharGrafico() {
    if (ultimoEnsaio) {
      desenharGraficoDiferenca(ultimasDiferencas, ultimoPar);
    }
  }

  PHortA.comparacao = {
    renderizar: renderizar,
    redesenharGrafico: redesenharGrafico,
    calcularIndicadores: calcularIndicadores,
    calcularDiferencas: calcularDiferencas,
    gerarObservacoes: gerarObservacoes
  };
})(window.PHortA);
